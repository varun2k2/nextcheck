// Run: npm i @electric-sql/pglite@0.2.17 && node supabase/rls.test.mjs supabase/schema.sql
// Runs supabase/schema.sql on an in-memory Postgres with stand-ins for Supabase auth + storage,
// then checks every access rule as different signed-in people.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const schema = readFileSync(process.argv[2], 'utf8');
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (cond, msg) => { cond ? pass++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + msg); };

await db.exec(`
  create role anon; create role authenticated;
  create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (id serial primary key, bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
`);
await db.exec(schema);
await db.exec(`
  grant usage on schema public, auth, storage to authenticated, anon; grant execute on function auth.uid() to anon;
  grant select, insert, update, delete on all tables in schema public to authenticated;
  grant execute on function auth.uid() to authenticated;
`);

const U = { m1: '00000000-0000-0000-0000-0000000000a1', m2: '00000000-0000-0000-0000-0000000000a2',
            d1: '00000000-0000-0000-0000-0000000000d1', d2: '00000000-0000-0000-0000-0000000000d2', d3: '00000000-0000-0000-0000-0000000000d3' };
for (const id of Object.values(U)) await db.query('insert into auth.users (id) values ($1)', [id]);

// run SQL as a signed-in person (RLS applies), or as admin
const as = async (who, sql, params = []) => {
  await db.exec(`reset role; select set_config('test.uid', '${who && who !== 'anon' ? U[who] : ''}', false);`);
  if (who) await db.exec(who === 'anon' ? 'set role anon' : 'set role authenticated');
  try { return { rows: (await db.query(sql, params)).rows }; }
  catch (e) { return { error: e.message, rows: [] }; }
  finally { await db.exec('reset role'); }
};
const count = async (who, table) => (await as(who, `select count(*)::int n from public.${table}`)).rows[0]?.n;

// --- care team ---
for (const [d, clinic, reg] of [['d1', "City Women's Hospital", 'DEMO-12345'], ['d2', 'Other Clinic', 'OTH-999'], ['d3', "City Women's Hospital", 'NEW-0001']]) {
  await as(d, `insert into profiles (id, role, display_name) values (auth.uid(), 'clinician', 'Dr ${d}')`);
  const r = await as(d, `select join_or_create_clinic($1, 'Doctor', $2) id`, [clinic, reg]);
  ok(!r.error && r.rows[0].id, `${d} joins or creates clinic "${clinic}"`);
}
ok((await as(null, 'select count(*)::int n from clinics')).rows[0].n === 2, 'same clinic name is joined, not duplicated (2 clinics)');
await as(null, `update clinicians set verified_at = now() where user_id in ('${U.d1}', '${U.d2}')`);   // d3 stays unverified

const qr = await as('d1', `insert into discharge_qrs (clinic_id, created_by, mother_first_name, baby_birth_date, gdm_treatment)
  values (my_clinic(), auth.uid(), 'Priya', current_date - 20, 'Diet') returning code`);
ok(!qr.error && /^NC-[0-9A-F]{10}$/.test(qr.rows[0]?.code), 'verified d1 makes a discharge QR ' + (qr.rows[0]?.code || qr.error));
const code = qr.rows[0].code;
ok((await as('d3', `insert into discharge_qrs (clinic_id, created_by, mother_first_name, baby_birth_date, gdm_treatment)
  values ((select clinic_id from clinicians where user_id = auth.uid()), auth.uid(), 'X', current_date, 'Diet')`)).error, 'unverified d3 cannot make a QR');

// --- mothers ---
ok((await as('anon', 'select * from read_qr($1)', [code])).rows[0]?.mother_first_name === 'Priya', 'visitor (QR scan before sign-up) reads QR prefill');
ok(!!(await as('anon', 'select use_qr($1, true)', [code])).error, 'visitor cannot use a QR');
const pre = await as('m1', 'select * from read_qr($1)', [code.toLowerCase()]);
ok(pre.rows[0]?.mother_first_name === 'Priya' && pre.rows[0]?.clinic_name === "City Women's Hospital", 'mother reads QR prefill');
for (const m of ['m1', 'm2']) {
  await as(m, `insert into profiles (id, role, display_name, mobile, adult_confirmed_at, consent_at) values (auth.uid(), 'mother', '${m}', '9876543210', now(), now())`);
  const p = await as(m, `insert into pregnancies (mother_id, baby_birth_date, gdm_treatment) values (auth.uid(), current_date - 60, 'Diet') returning id`);
  await as(m, `insert into tests (pregnancy_id, mother_id, due_date) values ($1, auth.uid(), current_date - 18)`, [p.rows[0].id]);
  const r = await as(m, `insert into results (pregnancy_id, mother_id, test_date, doctor_said, next_test_date, added_by) values ($1, auth.uid(), current_date - 1, 'Normal', current_date + 364, auth.uid())`, [p.rows[0].id]);
  ok(!r.error, `${m} adds own pregnancy, test and result`);
  await as(m, `insert into visit_questions (mother_id, text) values (auth.uid(), 'private question')`);
}
ok((await as('m1', 'select use_qr($1, true) ok', [code])).rows[0].ok === true, 'm1 uses QR and says Share');
ok((await as('m2', 'select use_qr($1, true) ok', [code])).rows[0].ok === false, 'used QR cannot be used again');
ok((await as('m1', 'select my_shared_clinic() n')).rows[0].n === "City Women's Hospital", 'm1 sees which clinic she shares with');

// --- who sees what ---
ok(await count('m2', 'results') === 1 && await count('m2', 'profiles') === 1, 'mother sees only her own rows');
ok(await count('d1', 'pregnancies') === 1 && await count('d1', 'results') === 1, 'verified clinic sees the sharing mother only');
ok(await count('d2', 'pregnancies') === 0 && await count('d2', 'results') === 0 && await count('d2', 'tests') === 0, 'other clinic sees nothing');
ok(await count('d3', 'pregnancies') === 0 && await count('d3', 'results') === 0, 'unverified clinician sees nothing');
ok(await count('d1', 'visit_questions') === 0 && await count('d1', 'prep') === 0, 'clinic never sees questions or prep');
ok(await count('m1', 'discharge_qrs') === 0 && await count('m1', 'clinics') === 0, 'mother cannot list QRs or clinics');

const preg1 = (await as('m1', 'select id from pregnancies')).rows[0].id;
const preg2 = (await as('m2', 'select id from pregnancies')).rows[0].id;
ok(!(await as('d1', `insert into results (pregnancy_id, mother_id, test_date, doctor_said, next_test_date, added_by) values ($1, '${U.m1}', current_date, 'Normal', current_date + 365, auth.uid())`, [preg1])).error, 'clinic adds a result for a sharing mother');
ok(!!(await as('d1', `insert into results (pregnancy_id, mother_id, test_date, doctor_said, next_test_date, added_by) values ($1, '${U.m2}', current_date, 'Normal', current_date + 365, auth.uid())`, [preg2])).error, 'clinic cannot add a result for a mother who does not share');
ok(!!(await as('d1', `update results set doctor_said = 'Diabetes' where mother_id = '${U.m1}' returning id`)).rows.length === false, 'clinic cannot change her results');
ok(!(await as('d1', `insert into care_notes (clinic_id, mother_id, author_id, text) values (my_clinic(), '${U.m1}', auth.uid(), 'call her')`)).error, 'clinic adds a care note');
ok(await count('m1', 'care_notes') === 0, 'mother never sees care notes');
ok(await count('d2', 'care_notes') === 0, 'other clinic never sees care notes');
ok(!!(await as('m2', `insert into results (pregnancy_id, mother_id, test_date, doctor_said, next_test_date) values ($1, '${U.m1}', current_date, 'Normal', current_date + 365)`, [preg1])).error, 'mother cannot write rows for another mother');

// stop sharing
await as('m1', 'update clinic_links set stopped_at = now()');
ok(await count('d1', 'results') === 0 && await count('d1', 'pregnancies') === 0 && await count('d1', 'care_notes') === 0, 'after Stop sharing the clinic sees nothing');
ok((await as('m1', 'select link_clinic($1) n', ['WRONG1'])).rows[0].n === null, 'wrong clinic code links nothing');
const ccode = (await as('d1', 'select code from clinics')).rows[0].code;
ok((await as('m2', 'select link_clinic($1) n', [ccode])).rows[0].n === "City Women's Hospital", 'self sign-up links with clinic code');
ok(await count('d1', 'pregnancies') === 1, 'clinic now sees the mother who linked by code');

// error logs
ok(!(await as('anon', `insert into error_logs (screen, message) values ('welcome', 'test error before sign-in')`)).error, 'error log: visitor not signed in can write an error');
ok(!(await as('m1', `insert into error_logs (source, screen, action, message) values ('database', 'result', 'save-result', 'insert failed')`)).error, 'error log: signed-in mother can write an error');
ok((await as(null, `select user_id from error_logs where screen = 'result'`)).rows[0]?.user_id === U.m1, 'error log: row carries her id automatically');
ok(!!(await as('m1', `insert into error_logs (user_id, message) values ('${U.m2}', 'pretend to be m2')`)).error, 'error log: cannot log under someone else');
ok((await as('m1', 'select * from error_logs')).error || (await as('m1', 'select * from error_logs')).rows.length === 0, 'error log: mother cannot read error logs');
ok((await as('d1', 'select * from error_logs')).error || (await as('d1', 'select * from error_logs')).rows.length === 0, 'error log: clinician cannot read error logs');
ok(!!(await as('anon', `insert into error_logs (message) values (repeat('x', 1001))`)).error, 'error log: over-long message refused');

// delete account
await as('m2', 'select delete_my_account()');
const left = (await as(null, `select (select count(*) from profiles where id = '${U.m2}') + (select count(*) from results where mother_id = '${U.m2}') + (select count(*) from clinic_links where mother_id = '${U.m2}') n`)).rows[0].n;
ok(Number(left) === 0, 'delete my account removes all her rows and links');
// India's "today": the app picks dates in India time, the database runs in UTC. From midnight to 5:30 am IST the two dates differ,
// and a baby born "today" used to be refused ("Could not save" on sign-up step 3).
{ const r = await as('m1', `select public.india_date('2026-12-18 20:37:00+00'::timestamptz) = date '2026-12-19' as ok`);
  ok(r.rows?.[0]?.ok === true, "india_date: 20:37 UTC on 18 Dec is already 19 Dec in India");
  const today = await as('m1', `insert into pregnancies (mother_id, baby_birth_date, gdm_treatment) values (auth.uid(), public.india_date(now()), 'Diet') returning id`);
  ok(!today.error, "a baby born today (India date) can be saved, even before 5:30 am IST");
  const tomorrow = await as('m1', `insert into pregnancies (mother_id, baby_birth_date, gdm_treatment) values (auth.uid(), public.india_date(now()) + 1, 'Diet')`);
  ok(!!tomorrow.error, "a birth date after India's today is still refused"); }
ok((await as('m1', 'select delete_my_account()')).error === undefined && true, 'delete function callable');

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
