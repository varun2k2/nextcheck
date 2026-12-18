-- NextCheck database, Version A (product spec v2.0, PRD v0.9)
-- Run once in Supabase: SQL Editor > New query > paste > Run. Safe to re-run.
-- Every table has row-level security (RLS): each person reaches only the rows the spec's R4 allows.
--   Mother: her own rows only.
--   Clinician: a mother's plan and results only while she shares with that clinic, and only once verified.
--   Care notes: that clinic only. Visit questions and test-day prep: the mother only.


-- ---------- India's calendar ----------
-- The app picks dates in India time, but the database runs in UTC. From midnight to 5:30 am IST the two "today"s differ,
-- so a check against current_date refused a baby born "today". Date rules use the India date instead.
create or replace function public.india_date(ts timestamptz) returns date
language sql immutable as $$ select (ts at time zone 'Asia/Kolkata')::date $$;

-- ---------- Tables ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('mother', 'clinician')),
  display_name text not null default '',
  mobile text check (mobile is null or mobile ~ '^[6-9][0-9]{9}$'),
  mobile_verified_at timestamptz,
  language text not null default 'en' check (language in ('en', 'hi')),
  adult_confirmed_at timestamptz,
  consent_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null unique default upper(substr(md5(random()::text), 1, 6)),
  created_at timestamptz not null default now()
);

create table if not exists public.clinicians (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  staff_role text not null check (staff_role in ('Doctor', 'Nurse', 'Counsellor')),
  registration_no text check (registration_no is null or registration_no ~ '^[A-Za-z0-9/-]{4,20}$'),
  verified_at timestamptz,               -- set by an admin after checking the registration number (R11)
  created_at timestamptz not null default now()
);

create table if not exists public.pregnancies (
  id uuid primary key default gen_random_uuid(),
  mother_id uuid not null references public.profiles (id) on delete cascade,
  baby_birth_date date not null check (baby_birth_date <= public.india_date(now())),
  gdm_treatment text not null check (gdm_treatment in ('Diet', 'Tablets', 'Insulin', 'Not sure')),
  hospital text,
  status text not null default 'active' check (status in ('active', 'paused', 'closed')),
  created_at timestamptz not null default now()
);

-- Existing databases keep the old rule: swap it for the India-date rule (safe to re-run).
alter table public.pregnancies drop constraint if exists pregnancies_baby_birth_date_check;
alter table public.pregnancies add constraint pregnancies_baby_birth_date_check check (baby_birth_date <= public.india_date(now()));

create table if not exists public.tests (
  id uuid primary key default gen_random_uuid(),
  pregnancy_id uuid not null references public.pregnancies (id) on delete cascade,
  mother_id uuid not null references public.profiles (id) on delete cascade,
  due_date date not null,
  planned_date date,
  created_at timestamptz not null default now()
);

create table if not exists public.results (
  id uuid primary key default gen_random_uuid(),
  pregnancy_id uuid not null references public.pregnancies (id) on delete cascade,
  mother_id uuid not null references public.profiles (id) on delete cascade,
  test_date date not null,
  doctor_said text not null check (doctor_said in ('Normal', 'A little high', 'Diabetes', 'Something else')),
  fasting_value text check (fasting_value is null or fasting_value ~ '^[0-9]{2,3}$'),
  two_hour_value text check (two_hour_value is null or two_hour_value ~ '^[0-9]{2,3}$'),
  doctor_note text,
  next_test_date date not null check (next_test_date > test_date),
  prescription_file text,                -- path in the private 'prescriptions' storage bucket
  added_by uuid references public.profiles (id) on delete set null,  -- empty or the mother = added by her
  added_by_name text,                    -- e.g. 'Dr. Meera Iyer (Doctor)', shown in her History
  created_at timestamptz not null default now()
);

create table if not exists public.clinic_links (
  mother_id uuid primary key references public.profiles (id) on delete cascade,  -- v1: one clinic per mother
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  shared_at timestamptz not null default now(),
  stopped_at timestamptz
);

create table if not exists public.discharge_qrs (
  code text primary key default ('NC-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 10))),
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  mother_first_name text not null,
  baby_birth_date date not null,
  gdm_treatment text not null check (gdm_treatment in ('Diet', 'Tablets', 'Insulin', 'Not sure')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  used_by uuid references public.profiles (id) on delete set null,
  cancelled_at timestamptz
);

create table if not exists public.visit_questions (
  mother_id uuid primary key references public.profiles (id) on delete cascade,
  text text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.prep (
  mother_id uuid not null references public.profiles (id) on delete cascade,
  test_date date not null,
  items_done jsonb not null default '[]',
  bag_items jsonb not null default '[]',
  primary key (mother_id, test_date)
);

create table if not exists public.care_notes (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  mother_id uuid not null references public.profiles (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text,
  text text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests (id) on delete cascade,
  mother_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('minus7', 'minus1', 'plus7', 'plus14', 'manual')),
  channel text not null default 'sms' check (channel in ('sms', 'whatsapp')),
  send_at timestamptz not null,
  sent_at timestamptz,
  status text not null default 'scheduled' check (status in ('scheduled', 'sent', 'failed', 'cancelled'))
);

-- Error log: the app writes one row per error it catches (screen crash, failed save, failed sign-in).
-- Anyone using the app can add a row, even before signing in; no one can read rows through the app.
-- Read them in the dashboard: Table Editor > error_logs. No health values are written here.
create table if not exists public.error_logs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  source text not null default 'app' check (source in ('app', 'auth', 'database', 'storage', 'reminder')),
  severity text not null default 'error' check (severity in ('error', 'warning')),
  screen text check (char_length(screen) <= 100),          -- route, e.g. 'signup' or 'c-record'
  action text check (char_length(action) <= 100),          -- what was being done, e.g. 'save-result'
  message text not null check (char_length(message) <= 1000),
  detail text check (char_length(detail) <= 4000),         -- stack trace or error code
  app_version text check (char_length(app_version) <= 40),
  language text check (char_length(language) <= 5),
  user_agent text check (char_length(user_agent) <= 300)
);
create index if not exists error_logs_created_at on public.error_logs (created_at desc);

-- ---------- Helper checks (run with owner rights so RLS rules can use them) ----------
create or replace function public.my_clinic() returns uuid
language sql stable security definer set search_path = public as $$
  select clinic_id from clinicians where user_id = auth.uid() and verified_at is not null
$$;

create or replace function public.clinic_sees(mother uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from clinic_links l
    where l.mother_id = mother and l.stopped_at is null and l.clinic_id = public.my_clinic()
  )
$$;

-- ---------- Row-level security ----------
do $$ declare t text; begin
  foreach t in array array['profiles','clinics','clinicians','pregnancies','tests','results','clinic_links',
                           'discharge_qrs','visit_questions','prep','care_notes','reminders','error_logs'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- drop old policies so the file can be re-run
do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- profiles
create policy profiles_own on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_clinic_read on public.profiles for select using (public.clinic_sees(id));
create policy profiles_clinic_staff on public.profiles for select
  using (exists (select 1 from clinicians c where c.user_id = profiles.id and c.clinic_id = public.my_clinic()));

-- clinics: a clinician reads their own clinic (codes are checked through link_clinic / create functions)
create policy clinics_member on public.clinics for select
  using (id in (select clinic_id from clinicians where user_id = auth.uid()));

-- clinicians: own row; colleagues in the same verified clinic
create policy clinicians_own_read on public.clinicians for select using (user_id = auth.uid() or clinic_id = public.my_clinic());

-- mother-owned health rows: mother full access; clinic reads while she shares
create policy pregnancies_own on public.pregnancies for all using (mother_id = auth.uid()) with check (mother_id = auth.uid());
create policy pregnancies_clinic on public.pregnancies for select using (public.clinic_sees(mother_id));

create policy tests_own on public.tests for all using (mother_id = auth.uid()) with check (mother_id = auth.uid());
create policy tests_clinic on public.tests for select using (public.clinic_sees(mother_id));

create policy results_own on public.results for all using (mother_id = auth.uid()) with check (mother_id = auth.uid());
create policy results_clinic_read on public.results for select using (public.clinic_sees(mother_id));
create policy results_clinic_add on public.results for insert
  with check (public.clinic_sees(mother_id) and added_by = auth.uid());

create policy links_own on public.clinic_links for select using (mother_id = auth.uid());
create policy links_own_stop on public.clinic_links for update using (mother_id = auth.uid()) with check (mother_id = auth.uid());
create policy links_own_delete on public.clinic_links for delete using (mother_id = auth.uid());
create policy links_clinic on public.clinic_links for select using (clinic_id = public.my_clinic());

create policy qrs_clinic on public.discharge_qrs for all
  using (clinic_id = public.my_clinic()) with check (clinic_id = public.my_clinic() and created_by = auth.uid());

create policy questions_own on public.visit_questions for all using (mother_id = auth.uid()) with check (mother_id = auth.uid());
create policy prep_own on public.prep for all using (mother_id = auth.uid()) with check (mother_id = auth.uid());

create policy notes_clinic on public.care_notes for select using (clinic_id = public.my_clinic() and public.clinic_sees(mother_id));
create policy notes_clinic_add on public.care_notes for insert
  with check (clinic_id = public.my_clinic() and author_id = auth.uid() and public.clinic_sees(mother_id));

create policy reminders_own_read on public.reminders for select using (mother_id = auth.uid());

-- Table access for signed-in people (RLS above still limits which rows). Visitors get nothing but error_logs insert.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;

-- error logs: write-only from the app; a signed-in person can only log under their own id
create policy error_logs_add on public.error_logs for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());
grant insert on public.error_logs to anon, authenticated;

-- ---------- Actions that cross people (owner rights, each checks the caller) ----------

-- Care team sign up: join a clinic with the same name, or make a new one with its code.
create or replace function public.join_or_create_clinic(clinic_name text, staff_role text, registration_no text)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into cid from clinics where lower(name) = lower(trim(clinic_name));
  if cid is null then insert into clinics (name) values (trim(clinic_name)) returning id into cid; end if;
  insert into clinicians (user_id, clinic_id, staff_role, registration_no)
  values (auth.uid(), cid, staff_role, nullif(trim(registration_no), ''))
  on conflict (user_id) do update set clinic_id = excluded.clinic_id, staff_role = excluded.staff_role,
    registration_no = excluded.registration_no;
  return cid;
end $$;

-- QR arrival: read the prefilled details of an unused, unexpired code.
create or replace function public.read_qr(qr_code text)
returns table (mother_first_name text, baby_birth_date date, gdm_treatment text, clinic_name text)
language sql stable security definer set search_path = public as $$
  select q.mother_first_name, q.baby_birth_date, q.gdm_treatment, c.name
  from discharge_qrs q join clinics c on c.id = q.clinic_id
  where q.code = upper(trim(qr_code)) and q.used_by is null and q.cancelled_at is null and q.expires_at > now()
$$;

-- QR use (sign-up step 4): mark it used; link the clinic only if she said Share.
create or replace function public.use_qr(qr_code text, share boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare q discharge_qrs;
begin
  select * into q from discharge_qrs where code = upper(trim(qr_code))
    and used_by is null and cancelled_at is null and expires_at > now() for update;
  if not found then return false; end if;
  update discharge_qrs set used_by = auth.uid() where code = q.code;
  if share then
    insert into clinic_links (mother_id, clinic_id) values (auth.uid(), q.clinic_id)
    on conflict (mother_id) do update set clinic_id = excluded.clinic_id, shared_at = now(), stopped_at = null;
  end if;
  return true;
end $$;

-- Self sign-ups link with the clinic code from Settings > My clinic.
create or replace function public.link_clinic(clinic_code text) returns text
language plpgsql security definer set search_path = public as $$
declare c clinics;
begin
  select * into c from clinics where code = upper(trim(clinic_code));
  if not found then return null; end if;
  insert into clinic_links (mother_id, clinic_id) values (auth.uid(), c.id)
  on conflict (mother_id) do update set clinic_id = excluded.clinic_id, shared_at = now(), stopped_at = null;
  return c.name;
end $$;

-- Name of the clinic she shares with (she cannot read the clinics table directly).
create or replace function public.my_shared_clinic() returns text
language sql stable security definer set search_path = public as $$
  select c.name from clinic_links l join clinics c on c.id = l.clinic_id
  where l.mother_id = auth.uid() and l.stopped_at is null
$$;

-- Delete my account and data (R9): removing the auth user cascades to every row.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.join_or_create_clinic(text, text, text), public.use_qr(text, boolean),
  public.link_clinic(text), public.my_shared_clinic(), public.delete_my_account() from public, anon;
-- read_qr is open to visitors: the QR prefills sign-up before she has an account.
-- Codes are 10 characters (about a trillion combinations), single use, and expire after 30 days.
grant execute on function public.read_qr(text) to anon;
grant execute on function public.join_or_create_clinic(text, text, text), public.read_qr(text), public.use_qr(text, boolean),
  public.link_clinic(text), public.my_shared_clinic(), public.delete_my_account() to authenticated;

-- ---------- Report storage: a private bucket, files under <mother id>/... ----------
insert into storage.buckets (id, name, public) values ('prescriptions', 'prescriptions', false)
on conflict (id) do nothing;
drop policy if exists prescriptions_own on storage.objects;
create policy prescriptions_own on storage.objects for all
  using (bucket_id = 'prescriptions' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'prescriptions' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists prescriptions_clinic on storage.objects;
create policy prescriptions_clinic on storage.objects for select
  using (bucket_id = 'prescriptions' and public.clinic_sees(((storage.foldername(name))[1])::uuid));

-- ---------- Verifying a clinician (admin only, in the SQL editor) ----------
-- update public.clinicians set verified_at = now() where registration_no = '<number>';
