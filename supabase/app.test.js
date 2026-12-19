// Run from a folder with jsdom installed: node app.test.js <path to this repo>
// Click-through test of the real (Supabase) NextCheck app in jsdom, with an in-memory stand-in for js/db.js.
// Run: node real.test.js C:/Users/HOME/nextcheck
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const root = process.argv[2];
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const wait = (ms = 30) => new Promise(r => setTimeout(r, ms));

// ---------- stand-in database (same interface as window.NCDB) ----------
function fakeDb() {
  const st = { users: {}, session: null, profiles: {}, preg: {}, results: [], links: {}, clinics: {}, clinicians: {}, qrs: {}, notes: [], logs: [], saves: 0, files: [] };
  let n = 0; const id = p => `${p}${++n}`;
  const me = () => st.session && st.users[st.session];
  const db = {
    st, sb: null,
    log: async (e, c) => { st.logs.push({ msg: String(e && e.message || e), ...c }); },
    session: async () => me() ? { access_token: 'fake-token', user: { id: me().id, email: me().email, user_metadata: me().meta } } : null,
    google: async () => { st.googleCalled = true; },
    googleReturn(email, name) { if (!st.users[email]) st.users[email] = { id: id('u'), email, pw: null, meta: { full_name: name, given_name: name.split(' ')[0] }, confirmed: true }; st.session = email; },
    signInPw: async (email, pw) => { const u = st.users[email]; if (!u || u.pw !== pw) return { error: { message: 'Invalid login credentials' } }; if (!u.confirmed) return { error: { message: 'Email not confirmed' } }; st.session = email; return { data: { user: { id: u.id, email, user_metadata: u.meta } } }; },
    signUpPw: async (email, pw, meta) => { if (st.rateLimit) return { error: { message: 'rate' } }; if (st.users[email]) return { error: { message: 'exists' } }; st.users[email] = { id: id('u'), email, pw, meta, confirmed: false }; return { session: null, user: { id: st.users[email].id } }; },
    confirm(email) { st.users[email].confirmed = true; st.session = email; },
    resetPw: async email => { st.resets = (st.resets || []).concat(email); if (st.rateLimit) return { error: { message: 'rate' } }; if (st.resetFail) return { error: { message: 'network' } }; return {}; }, setPw: async pw => { st.newPw = pw; return {}; }, signOut: async () => { st.session = null; }, onAuth: fn => { st.authCb = fn; },
    async load() {
      const u = me(); if (!u) return { kind: 'none' };
      const p = st.profiles[u.id]; if (!p) return { kind: 'new', user: { id: u.id, email: u.email, user_metadata: u.meta } };
      if (p.role === 'clinician') {
        const c = st.clinicians[u.id], cl = st.clinics[c.clinic];
        const acct = { email: u.email, name: p.name, role: 'clinician', staffRole: c.role, regNo: c.reg, clinic: cl.code, clinicName: cl.name, verified: !!c.verified };
        if (!acct.verified) return { kind: 'clinician', acct, cohort: [], notes: {}, qrs: [] };
        const mids = Object.entries(st.links).filter(([, l]) => l.clinic === c.clinic && !l.stopped).map(([m]) => m);
        const cohort = mids.map(m => { const pr = st.preg[m]; return { id: m, real: true, name: st.profiles[m].name, mobile: st.profiles[m].mobile, birthDate: pr.birth, treatment: pr.treat, pregId: m, paused: pr.paused, plannedDate: pr.planned,
          results: st.results.filter(r => r.mother === m).map(r => ({ ...r })) }; });
        const notes = {}; st.notes.filter(x => mids.includes(x.mother)).forEach(x => (notes[x.mother] = notes[x.mother] || []).push({ text: x.text, by: x.by, at: '2026-12-18' }));
        return { kind: 'clinician', acct, cohort, notes, qrs: await db.loadQrs() };
      }
      const pr = st.preg[u.id], l = st.links[u.id];
      return { kind: 'mother', lang: p.lang, acct: { email: u.email, name: p.name, role: 'mother' }, m: { name: p.name, mobile: p.mobile, birthDate: pr.birth, treatment: pr.treat, hospital: pr.hosp, clinic: l && !l.stopped ? st.clinics[l.clinic].name : null,
        sharedAt: l && !l.stopped ? '2026-12-18' : null, paused: pr.paused, plannedDate: pr.planned, results: st.results.filter(r => r.mother === u.id).map(r => ({ ...r })), questions: p.q || '', prep: pr.prep || {}, bag: pr.bag || [] } };
    },
    loadQrs: async () => { const u = me(), c = st.clinicians[u.id]; return Object.values(st.qrs).filter(q => q.clinic === c.clinic && !q.used && !q.cancelled).map(q => ({ id: q.code, name: q.name, birthDate: q.birth, treatment: q.treat, expires: '2027-01-17' })); },
    async createMother(d, lang) { const u = me(); st.profiles[u.id] = { role: 'mother', name: d.name, mobile: d.mobile, lang }; st.preg[u.id] = { birth: d.birth, treat: d.treat, hosp: d.hosp, paused: false, planned: null };
      if (d.qrCode) { const q = st.qrs[d.qrCode]; if (q && !q.used) { q.used = u.id; if (d.share) st.links[u.id] = { clinic: q.clinic }; } } },
    async saveMother(m, lang) { st.saves++; const u = me(); Object.assign(st.profiles[u.id], { name: m.name, mobile: m.mobile, lang, q: m.questions }); Object.assign(st.preg[u.id], { birth: m.birthDate, treat: m.treatment, paused: m.paused, planned: m.plannedDate, prep: m.prep, bag: m.bag }); },
    async addResult(r, file, forMother) { if (st.failSave) throw st.failSave; const u = me(), mother = forMother ? forMother.id : u.id; if (forMother && !(st.links[mother] && !st.links[mother].stopped)) throw new Error('rls');
      if (file) st.files.push(file.name); st.results.push({ ...r, mother, prescription: file ? file.name : '', addedBy: forMother ? r.addedBy : '' }); st.preg[mother].planned = null; },
    async newPregnancy(b) { const u = me(); Object.assign(st.preg[u.id], { birth: b, paused: false, planned: null }); },
    readQr: async code => { const q = st.qrs[code]; return q && !q.used && !q.cancelled ? { mother_first_name: q.name, baby_birth_date: q.birth, gdm_treatment: q.treat, clinic_name: st.clinics[q.clinic].name } : null; },
    linkClinic: async code => { const c = Object.values(st.clinics).find(x => x.code === code); if (!c) return null; st.links[me().id] = { clinic: c.id }; return c.name; },
    stopShare: async () => { st.links[me().id].stopped = true; },
    deleteMe: async () => { const u = me(); delete st.profiles[u.id]; delete st.preg[u.id]; st.results = st.results.filter(r => r.mother !== u.id); delete st.links[u.id]; delete st.users[u.email]; st.session = null; },
    async createClinician(d) { const u = me(); st.profiles[u.id] = { role: 'clinician', name: d.name }; let c = Object.values(st.clinics).find(x => x.name.toLowerCase() === d.clinic.toLowerCase());
      if (!c) { c = { id: id('c'), name: d.clinic, code: 'ABC123' }; st.clinics[c.id] = c; } st.clinicians[u.id] = { clinic: c.id, role: d.staffRole, reg: d.regNo, verified: false }; },
    addNote: async (m, text, by) => { st.notes.push({ mother: m, text, by }); },
    createQr: async (name, birth, treat) => { const code = 'NC-' + String(1000000000 + Object.keys(st.qrs).length).toUpperCase().replace(/\d/g, d => 'ABCDEF0123'[d] ); const c = st.clinicians[me().id].clinic; st.qrs[code] = { code, clinic: c, name, birth, treat }; return code; },
    cancelQr: async code => { st.qrs[code].cancelled = true; }
  };
  return db;
}

// ---------- page ----------
async function page(db, url = 'https://nextcheck.test/') {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link[^>]*>/g, '');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; w.NCDB = db; w.scrollTo = () => {}; w.open = (u) => { w.__opened = u; }; w.print = () => { w.__printed = true; };
  w.URL.createObjectURL = () => 'blob:x'; const aclick = w.HTMLAnchorElement.prototype.click; w.HTMLAnchorElement.prototype.click = function () { if (this.download) w.__download = this.download; else aclick.call(this); };
  if (!db.__origLoad) db.__origLoad = db.load; db.__w = w; db.load = async (...a) => { db.st.searchAtLoad = db.__w.location.search; return db.__origLoad(...a); };   // what the address bar holds when the session is read
  w.localStorage.setItem('nc3-a', JSON.stringify(db.__prefs || {}));
  for (const f of ['js/qr.js', 'js/art.js', 'js/i18n.js', 'js/faq.js', 'js/core.js', 'js/shell-a.js']) w.eval(fs.readFileSync(path.join(root, f), 'utf8'));
  await wait(60);
  const $ = s => w.document.querySelector(s), txt = () => w.document.body.textContent.replace(/\s+/g, ' ');
  const click = async s => { const e = typeof s === 'string' ? $(s) : s; if (!e) throw new Error('missing ' + s); e.click(); await wait(); };
  const set = (s, v) => { const e = $(s); if (!e) throw new Error('missing ' + s); e.value = v; };
  const submit = async s => { $(s).dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(60); };
  const route = () => w.document.body.dataset.route;
  const byText = (sel, re) => [...w.document.querySelectorAll(sel)].find(e => re.test(e.textContent));
  return { w, $, txt, click, set, submit, route, byText, prefs: () => JSON.parse(w.localStorage.getItem('nc3-a') || '{}') };
}
const pickDay = async (p, calSel, back) => { const days = [...p.w.document.querySelectorAll(calSel + ' .cal-day:not([disabled])')]; await p.click(back ? days[days.length - 1 - back] : days[0]); };

(async () => {
  const db = fakeDb();

  ok(!/qrcode-generator|qrcode\.min\.js/.test(fs.readFileSync(path.join(root, 'index.html'), 'utf8')), 'the QR library is not loaded on every page');
  // 1. Welcome
  let p = await page(db);
  ok(p.route() === 'welcome', 'opens on Welcome when nobody is signed in');
  ok(!p.$('#chat-fab') || p.$('#chat-fab').hidden, 'no floating chat button when nobody is signed in');
  ok(!/prototype|made-up|Reset/i.test(p.txt()), 'Welcome has no prototype or Reset text');

  // 2. Mothers sign up with Google only: step 1 offers only Google, then name / mobile / 18+, a baby step with quick answers, privacy
  await p.click('[data-action="start-signup"]');
  ok(!!p.$('[data-action="google"]') && !p.$('#f-semail') && !p.$('#f-spw') && !p.$('#f-sname') && !p.$('#f-mobile'), 'sign-up step 1 shows only "Continue with Google": no email, password, name or mobile fields yet');
  db.googleReturn('priya@example.com', 'Priya'); db.__prefs = p.prefs(); p = await page(db, 'https://nextcheck.test/?code=from-link'); await wait(80);
  ok(p.route() === 'signup' && !!p.$('.g-done') && p.$('#f-sname').value === 'Priya' && !p.$('#f-semail') && !p.$('#f-spw'), 'back from Google: her name is filled in, still no email or password fields');
  ok(!!p.$('#sq-form') && !p.$('#f-mobile') && !p.$('#f-birth') && /Step 1 of 6/.test(p.txt()) && /What should we call you/.test(p.txt()), 'question 1 of 6 asks only "What should we call you?" (one question per screen)');
  await p.submit('#sq-form');
  ok(!!p.$('#f-birth') && !p.$('#f-sname') && /When was your baby born/.test(p.txt()) && /Step 2 of 6/.test(p.txt()) && !!p.$('#cal-birth .cal-day') && !p.$('#cal-birth').closest('details') && !p.w.document.querySelector('.su-chip'), 'question 2: "When was your baby born?" shows a visible calendar (no hidden or collapsed calendar)');
  await p.submit('#sq-form'); ok(!!p.$('#f-birth') && !p.$('input[name=treat]'), 'the birth question cannot be skipped');
  await pickDay(p, '#cal-birth', 7); await wait(30);
  ok(/^\d{4}-\d{2}-\d{2}$/.test(p.$('#f-birth').value) && /First test|first/i.test(p.$('#birth-card').textContent), 'picking a day in the calendar sets the birth date and shows her first test date');
  await p.submit('#sq-form'); ok(!!p.$('input[name=treat][value=Diet]') && /How was your sugar managed/.test(p.txt()), 'question 3: how her sugar was managed');
  await p.submit('#sq-form'); ok(!p.$('#f-hosp') && !p.$('#f-mobile'), 'the treatment question cannot be skipped');
  p.$('input[name=treat][value=Diet]').checked = true; await p.submit('#sq-form');
  ok(!!p.$('#f-hosp') && /optional/i.test(p.txt()), 'question 4: hospital, marked optional');
  await p.submit('#sq-form'); ok(!!p.$('#f-mobile') && !!p.$('#f-adult'), 'question 5: mobile number and "I am 18 or older"');
  await p.submit('#sq-form'); ok(!!p.$('#f-mobile') && !p.$('#f-consent'), 'a missing mobile number or 18+ tick stops her here');
  p.set('#f-mobile', '9876543210'); p.$('#f-adult').checked = true; await p.submit('#sq-form');
  ok(!!p.$('#f-consent') && /Step 6 of 6/.test(p.txt()), 'question 6: privacy and consent');
  p.$('#f-consent').checked = true; await p.submit('#sq-form'); await wait(80);
  ok(db.st.profiles[db.st.users['priya@example.com'].id]?.role === 'mother' && !JSON.stringify(p.prefs()).includes('password'), 'her profile is created with Google sign-in; no password is ever involved');
  const keepSession = db.st.session; db.st.session = null;   // signed out for the log-in tests below
  // 2c. Mothers' log-in is Google only; the care team keeps email + password, with Forgot password on its own screen
  { db.st.resets = []; let w = await page(db); await w.click('[data-action="to-login"][data-role="mother"]');
    ok(!!w.$('[data-action="google"]') && !w.$('#f-lemail') && !w.$('#f-lpw') && !w.$('[data-action="forgot"]'), 'mother log-in shows only "Continue with Google" (no email, password or Forgot password)');
    await w.click('[data-action="auth-role"][data-role="clinician"]'); ok(!!w.$('#f-lemail') && !!w.$('#f-lpw') && !!w.$('[data-action="forgot"]'), 'the care team tab still has email, password and Forgot password');
    await w.click('[data-action="forgot"]'); await wait(40); ok(w.route() === 'forgot' && !!w.$('#forgot-form'), 'care team Forgot password opens its own screen');
    w.set('#f-femail', 'doc@example.com'); await w.submit('#forgot-form'); await wait(60);
    ok(/Check your email/.test(w.txt()) && db.st.resets.join() === 'doc@example.com', 'link sent: screen says Check your email');
    await w.click('[data-action="to-login"]'); ok(w.route() === 'login' && w.$('[data-action="auth-role"][data-role="clinician"][aria-selected="true"]'), 'Back returns to the care team log in'); }
  db.st.resetFail = false; db.st.rateLimit = false;
  // 2d. Reset link opened: the new-password sheet appears, checks length, saves
  { const w = await page(db); db.st.authCb('PASSWORD_RECOVERY', null); await wait(400);
    ok(!!w.$('#np-form'), 'reset link opened: new-password sheet appears');
    w.set('#f-np', 'short'); await w.submit('#np-form'); await wait(40);
    ok(!!w.$('#np-form') && !db.st.newPw, 'new password under 8 characters is refused');
    w.set('#f-np', 'brandnewpass1'); await w.submit('#np-form'); await wait(60);
    ok(db.st.newPw === 'brandnewpass1' && !w.$('#np-form'), 'new password is saved and the sheet closes'); }
  db.st.session = keepSession;
  // 3. After sign-up Today opens
  p = await page(db); await wait(80);
  ok(p.route() === 'home' && /Priya/.test(p.txt()), 'after Google sign-up, her plan exists and Today opens');
  // 4. Pick a test day, calendar file, WhatsApp, questions, get ready → saved to the database
  p.w.NC.go('pick'); await wait(60);
  ok(p.$('#f-plan').value === '' && !/Save \d/.test(p.$('#plan-save').textContent), 'Pick a test day: no day is chosen until she picks one');
  { p.w.document.querySelector('#cal-pick').closest('details').open = false; ok(!!p.$('#pick-card .cal-cta'), 'the empty "Choose a date" card has an Open calendar button');
    await p.click('#pick-card .cal-cta'); ok(p.w.document.querySelector('#cal-pick').closest('details').open === true, 'the button opens the calendar'); }
  ok(p.w.document.querySelectorAll('#pick-form .su-chip').length >= 4 && /Which morning suits you/.test(p.txt()), 'Pick a test day asks "Which morning suits you?" with quick answers');
  await p.click(p.w.document.querySelectorAll('#pick-form .su-chip')[2]); await wait(30);
  ok(p.$('#f-plan').value === p.w.document.querySelectorAll('#pick-form .su-chip')[2].dataset.day && /Save/.test(p.$('#plan-save').textContent) && p.w.document.querySelectorAll('#pick-form .su-chip')[2].getAttribute('aria-pressed') === 'true', 'tapping "In 1 week" picks that day, shows it selected and updates the Save button');
  await pickDay(p, '#cal-pick', 0); await p.submit('#pick-form'); await wait(700);
  ok(!!db.st.preg[db.st.users['priya@example.com'].id].planned, 'picked test day is saved to the database');
  await p.click('[data-action="add-cal"]'); ok(p.w.__download === 'nextcheck-sugar-test.ics', 'Add to my calendar downloads a calendar file');
  await p.click('[data-action="share-wa"]'); ok(/^https:\/\/wa\.me\/\?text=/.test(p.w.__opened || ''), 'WhatsApp share opens WhatsApp with the message');
  p.w.NC.go('plan'); await wait(); p.set('#f-q', 'Ask about walking'); await p.submit('#q-form'); await wait(700);
  ok(db.st.profiles[db.st.users['priya@example.com'].id].q === 'Ask about walking', 'visit questions saved to the database');
  p.w.NC.go('prep'); await wait(); const cb = p.$('[data-prep="0"]'); cb.checked = true; cb.dispatchEvent(new p.w.Event('change')); await p.click('[data-item="b1"]'); await wait(700);
  const pr = db.st.preg[db.st.users['priya@example.com'].id]; ok(Object.values(pr.prep || {}).some(a => a.includes(0)) && pr.bag.includes('b1'), 'checklist and bag saved to the database');

  // 5. Add my result with a report file
  p.w.NC.go('result'); await wait();
  { const D = p.w.document, shown = () => [...D.querySelectorAll('#res-form .rq')].filter(x => !x.hidden).map(x => x.dataset.q).join();
    ok(shown() === '1' && /Step 1 of 5/.test(p.txt()) && /When was your test/.test(p.txt()) && D.querySelector('#rq-back').hidden, 'Add my result starts with one question: "When was your test?" (Step 1 of 5, no Back yet)');
    ok(D.querySelector('#cal-tdate .cal-day') && !D.querySelector('#cal-tdate').hidden, 'the test date question shows an open calendar');
    await p.click('[data-action="rq-next"]'); ok(shown() === '2' && /Step 2 of 5/.test(p.txt()) && !D.querySelector('#rq-back').hidden, 'Next goes to question 2: what the doctor said');
    await p.click('[data-action="rq-next"]'); ok(shown() === '2' && !p.$('#e-said').hidden, 'she cannot move on without choosing what the doctor said');
    p.$('input[name=said][value=Normal]').checked = true; p.$('input[name=said][value=Normal]').dispatchEvent(new p.w.Event('change')); await p.click('[data-action="rq-next"]');
    ok(shown() === '3' && !!D.querySelector('.rq[data-q="3"] #f-fast') && !!D.querySelector('.rq[data-q="3"] #f-2h') && !!D.querySelector('.rq[data-q="3"] #f-rx'), 'question 3 asks for the numbers AND the prescription together (fasting, 2-hour, upload)');
    p.set('#f-fast', 'abc'); await p.click('.rq[data-q="3"] [data-action="rq-next"]'); ok(shown() === '3' && !p.$('#e-vals').hidden, 'numbers must be digits only');
    p.set('#f-fast', '92'); p.set('#f-2h', '128'); await p.click('.rq[data-q="3"] [data-action="rq-next"]');
    ok(shown() === '4' && /When is your next test/.test(p.txt()) && /\d{4}-\d{2}-\d{2}/.test(p.$('#f-next').value), 'question 4: next test date, already set one year ahead because the answer was Normal');
    await p.click('[data-action="rq-back"]'); ok(shown() === '3' && p.$('#f-fast').value === '92', 'Back returns to question 3 and keeps what she typed');
    await p.click('.rq[data-q="3"] [data-action="rq-next"]'); await p.click('.rq[data-q="4"] [data-action="rq-next"]'); ok(shown() === '5' && !!D.querySelector('.rq[data-q="5"] button[type=submit]'), 'question 5: advice, with the Save button'); }
  p.$('input[name=said][value=Normal]').checked = true; p.$('input[name=said][value=Normal]').dispatchEvent(new p.w.Event('change'));
  const file = new p.w.File(['x'], 'report.pdf', { type: 'application/pdf' }); Object.defineProperty(p.$('#f-rx'), 'files', { value: [file] });
  await p.submit('#res-form'); await wait(120);
  ok(db.st.results.length === 1 && db.st.results[0].doctorSaid === 'Normal' && db.st.files.includes('report.pdf'), 'result and report file saved');
  // 5b. A failed save says what really happened: a server problem is not blamed on her internet
  const failOnce = async err => { db.st.failSave = err; p.w.NC.go('result'); await wait(); p.$('input[name=said][value=Normal]').checked = true; p.$('input[name=said][value=Normal]').dispatchEvent(new p.w.Event('change')); await p.submit('#res-form'); await wait(120); db.st.failSave = null; return p.txt(); };
  let tx5 = await failOnce(new Error('new row for relation "results" violates check constraint'));
  ok(/try again in a moment/.test(tx5) && !/Check your internet/.test(tx5), 'a server error on save does not blame her internet');
  tx5 = await failOnce(new TypeError('Failed to fetch'));
  ok(/Check your internet/.test(tx5), 'a real network failure still says to check her internet');
  ok(db.st.results.length === 1, 'failed saves added nothing');
  p.w.NC.go('home'); await wait();
  ok(p.route() === 'home', 'after saving a result, Today opens');

  // 6. Language: Hindi saved to her profile
  ok(!p.w.document.querySelector('script[src*="qrcode-generator"]'), 'a mother never downloads the QR library');
  p.w.NC.go('settings'); await wait(); ok(!/pregnant again/i.test(p.txt()) && !p.$('[data-go="pregnant"]'), 'Settings has no pregnant-again row');
  p.w.NC.go('page-terms'); await wait(); ok(!/remind/i.test(p.txt()), 'Terms page does not say NextCheck reminds her');
  // Add my result: the four answers carry real icons, not blank shapes
  p.w.NC.go('result'); await wait(); ok(p.w.document.querySelectorAll('.answer-grid .choice .ms').length === 4 && !p.$('.answer-grid .shp'), 'Add my result: each answer card has an icon');
  // Reminders are not switched on: no fake "Sent" list, no promises on Pick a day or the Today tile
  p.w.NC.go('plan'); await wait(); ok(!/Reminders|Sent/.test(p.txt()), 'Test plan has no Reminders card and no "Sent"');
  p.w.NC.go('pick'); await wait(); ok(!/Reminders follow/.test(p.txt()), 'Pick a test day makes no reminder promise');
  ok(/Choose a date/.test(p.$('#pick-card').textContent), 'Pick a test day: the empty card tells her to choose a day, not a blank box');
  p.w.NC.go('home'); await wait(); ok(!/reminders/i.test(p.$('[data-go="plan"]').textContent), 'Today Test plan tile makes no reminder promise');
  // An overdue test reads the same everywhere
  { const NC = p.w.NC, m = NC.M(), keep = { b: m.birthDate, r: m.results, d: m.plannedDate };
    m.birthDate = NC.iso(NC.addDays(NC.today(), -100)); m.results = []; m.plannedDate = null;
    const due = NC.addDays(NC.parse(m.birthDate), 42), short = NC.fmtShort(due), full = NC.fmt(due), sameYear = due.getFullYear() === NC.today().getFullYear();
    NC.go('prep'); await wait(); ok(/Now/.test(p.txt()) && !p.txt().includes(short), 'Get ready: an overdue test day says "Now", like Today');
    NC.go('plan'); await wait(); const vis = p.w.document.querySelector('.act-card').textContent;
    ok(/Overdue/.test(vis) && !/Guideline date/.test(vis), 'Test plan: an overdue visit is marked Overdue, not Guideline date');
    ok(vis.includes(sameYear ? short : full) && (sameYear ? !vis.includes(full) : true), 'Test plan: the visit date has no year when it is this year');
    m.birthDate = keep.b; m.results = keep.r; m.plannedDate = keep.d; }
  const sel = p.$('select[data-lang]') || (p.w.NC.go('settings'), await wait(), p.$('select[data-lang]'));
  sel.value = 'hi'; sel.dispatchEvent(new p.w.Event('change')); await wait(700);
  ok(db.st.profiles[db.st.users['priya@example.com'].id].lang === 'hi', 'language choice saved to her profile');
  sel && (p.$('select[data-lang]').value = 'en', p.$('select[data-lang]').dispatchEvent(new p.w.Event('change'))); await wait(700);

  // 7. Log out, wrong password, log back in
  p.w.NC.go('settings'); await wait(); await p.click('[data-action="signout"]'); await wait(60);
  ok(p.route() === 'welcome' && !db.st.session, 'log out signs her out');
  ok(!p.$('#chat-fab') || p.$('#chat-fab').hidden, 'after log out the floating chat button is gone');
  db.googleReturn('priya@example.com', 'Priya'); db.__prefs = p.prefs(); p = await page(db, 'https://nextcheck.test/?code=from-link'); await wait(120);
  ok(p.route() === 'home', 'logging in again with Google opens Today');
  p.w.NC.go('settings'); await wait(); await p.click('[data-action="signout"]'); await wait(60);
  await p.click('[data-action="to-login"][data-role="mother"]'); ok(p.route() === 'login', 'back on the log-in screen, signed out');
  db.st.session = 'priya@example.com'; db.st.authCb('SIGNED_IN', {}); await wait(120);   // she logs in from another tab
  ok(p.route() === 'home', 'log-in done in another tab: this tab opens Today without a reload');
  p.w.NC.go('plan'); await wait();   // a signed-in screen is open
  db.st.session = null; db.st.authCb('SIGNED_OUT', null); await wait(120);   // she logs out in another tab
  ok(p.route() === 'welcome' && !/Could not load/.test(p.txt()), 'log-out done in another tab: this tab goes to the landing page, not "Could not load"');
  db.st.session = 'priya@example.com'; db.st.authCb('SIGNED_IN', {}); await wait(120);   // she logs in from another tab while this one shows the landing page
  ok(p.route() === 'home', 'log-in done in another tab: the landing page opens Today too');
  db.st.session = null; db.st.authCb('SIGNED_OUT', null); await wait(120);
  ok(p.route() === 'welcome', 'back on the landing page after logging out again');

  // 8. Care team: sign up, confirm, verification pending
  await p.click('[data-action="to-login"][data-role="clinician"]'); await p.click('[data-action="to-csignup"]');
  p.set('#f-cname', 'Dr. Meera Iyer'); p.set('#f-cemail', 'meera@hospital.org'); p.set('#f-cclinic', "City Women's Hospital"); p.set('#f-creg', 'KMC-12345'); p.set('#f-cpw', 'longpassword');
  await p.submit('#cs-form');
  ok(p.route() === 'check-email', 'care team sign-up asks to confirm the email');
  db.confirm('meera@hospital.org'); db.__prefs = p.prefs(); p = await page(db, 'https://nextcheck.test/?code=from-link'); await wait(80);
  ok(p.route() === 'c-home' && /Verification pending/.test(p.txt()) && !p.$('[data-go="c-qr"]'), 'unverified care team sees "Verification pending" and no QR button');
  // admin verifies
  db.st.clinicians[db.st.users['meera@hospital.org'].id].verified = true;
  p = await page(db); await wait(80);
  ok(p.route() === 'c-home' && !/Verification pending/.test(p.txt()) && !!p.$('[data-go="c-qr"]'), 'verified care team can make QR codes');
  ok(!/Example/.test(p.txt()), 'no made-up example mothers in the list');

  // 9. Discharge QR
  await p.click('[data-go="c-qr"]'); p.set('#f-qname', 'Anita'); await pickDay(p, '#cal-qbirth', 3); p.$('input[name=qtreat][value=Insulin]').checked = true; await p.submit('#qr-form'); await wait(60);
  const code = Object.keys(db.st.qrs)[0];
  ok(!!p.w.document.querySelector('script[src*="qrcode-generator"]') && !!p.$('.qr-wait') && !p.$('.qr-box svg'), 'QR screen loads the QR library on demand and shows a waiting box until it is ready');
  ok(p.route() === 'c-qr-show' && p.txt().includes(code) && p.$('[data-action="copy-link"]').dataset.link.endsWith('?qr=' + code), 'QR code shows the code and its sign-up link');
  await p.click('[data-action="c-print"]'); ok(p.w.__printed, 'Print opens the print dialog');
  await p.click('[data-action="signout"]'); await wait(60);

  // 10. Mother arrives from the QR link (Google), details prefilled, shares with the clinic
  db.__prefs = {}; p = await page(db, 'https://nextcheck.test/?qr=' + code); await wait(80);
  ok(p.route() === 'signup' && p.w.NC.S.draft.name === 'Anita' && !p.$('#f-sname') && /City Women/.test(p.txt()), 'QR link opens sign-up with her name kept, the clinic shown, and only Google offered');
  await p.click('[data-action="google"]'); ok(db.st.googleCalled, 'Continue with Google starts the real Google sign-in');
  db.googleReturn('anita@gmail.com', 'Anita Kumar'); db.__prefs = p.prefs(); p = await page(db, 'https://nextcheck.test/?code=from-link'); await wait(80);
  ok(p.route() === 'signup' && /Signed in with Google as anita@gmail.com|anita@gmail.com/.test(p.txt()), 'back from Google, step 1 shows her Google email');
  ok(/code=from-link/.test(db.st.searchAtLoad) && !p.w.location.search, 'back from Google: the code stays in the address until sign-in is read, then is cleared');
  // Wrong Google account: switch to another one, QR details kept
  const sw = p.$('[data-action="switch-account"]');
  ok(!!sw, 'step 1 offers "Use a different account" after Google');
  if (sw) {
    await p.click(sw); await wait(60);
    ok(!db.st.session && p.route() === 'signup' && !!p.$('[data-action="google"]') && !p.$('.g-done'), 'switching signs out and shows the Google choice again');
    ok(p.w.NC.S.draft.name === 'Anita' && p.w.NC.S.draft.qrCode === code && p.w.NC.S.draft.birth, 'QR details are kept after switching');
    db.googleReturn('anita@gmail.com', 'Anita Kumar'); db.__prefs = p.prefs(); p = await page(db, 'https://nextcheck.test/?code=from-link'); await wait(80);
  }
  await p.submit('#sq-form'); ok(!!p.$('#f-birth').value, 'her birth date from the QR is kept');
  await p.submit('#sq-form'); ok(p.$('input[name=treat][value=Insulin]').checked, 'treatment is prefilled from the QR');
  await p.submit('#sq-form'); await p.submit('#sq-form');
  p.set('#f-mobile', '9123456789'); p.$('#f-adult').checked = true; await p.submit('#sq-form');
  ok(/Step 6 of 7/.test(p.txt()), 'with a QR code there are 7 questions (the last is sharing with the clinic)');
  p.$('#f-consent').checked = true; await p.submit('#sq-form');
  ok(/Share with your clinic|clinic/i.test(p.txt()) && p.$('[data-action="share-clinic"][data-yes="1"]'), 'QR sign-up asks to share with the clinic');
  ok(!/remind/i.test(p.txt()), 'the share question does not promise reminders');
  await p.click('[data-action="share-clinic"][data-yes="1"]'); await wait(80);
  const anita = db.st.users['anita@gmail.com'].id;
  ok(p.route() === 'home' && db.st.links[anita] && db.st.qrs[code].used === anita, 'she shares; clinic linked and QR marked used');

  // 11. Care team sees her, adds a result and a note
  p.w.NC.go('settings'); await wait(); await p.click('[data-action="signout"]'); await wait(60);
  await p.click('[data-action="to-login"][data-role="clinician"]'); p.set('#f-lemail', 'meera@hospital.org'); p.set('#f-lpw', 'longpassword'); await p.submit('#login-form'); await wait(60);
  ok(p.route() === 'c-home' && /Anita/.test(p.txt()), 'care team list shows the mother who shared');
  ok(!/1 mothers/.test(p.txt()), 'the care team alert never says "1 mothers"');
  await p.click('[data-action="c-open"]'); await p.click('[data-go="c-result"]');
  p.$('input[name=said][value="A little high"]').checked = true; p.$('input[name=said][value="A little high"]').dispatchEvent(new p.w.Event('change'));
  await p.click('#t-next'); await pickDay(p, '#cal-next', 5); await p.submit('#res-form'); await wait(80);
  ok(db.st.results.some(r => r.mother === anita && /Meera/.test(r.addedBy)), 'care team result saved with "Added by"');
  ok(!p.$('[data-action="c-remind"]') && !/Send reminder/.test(p.txt()), 'Care team record has no "Send reminder" button (reminders are not switched on)');
  p.set('#f-cnote', 'Called, booked'); await p.submit('#cnote-form'); await wait(60);
  ok(db.st.notes.length === 1 && /Called, booked/.test(p.txt()), 'care note saved and shown');
  await p.click('[data-action="signout"]'); await wait(60);

  // 12. Mother sees "Added by", stops sharing, deletes her account
  db.googleReturn('anita@gmail.com', 'Anita Kumar'); p = await page(db); await wait(80);
  p.w.NC.go('history'); await wait(); ok(/Meera/.test(p.txt()) && !/Called, booked/.test(p.txt()), 'her History shows "Added by" and never the care note');
  { const fab = () => p.$('#chat-fab'); p.w.NC.go('home'); await wait();
    ok(fab() && !fab().hidden && fab().getAttribute('aria-label') === 'Ask NextCheck', 'a floating Ask NextCheck button shows on Today');
    for (const r of ['history', 'guide', 'plan', 'prep', 'settings', 'result']) { p.w.NC.go(r); await wait(); ok(fab() && !fab().hidden, 'the floating button shows on ' + r); }
    await p.click(fab()); await wait(); ok(p.route() === 'assistant' && fab().hidden, 'tapping it opens the chat, and the button hides on the chat screen');
    p.w.NC.go('home'); await wait(); }
  p.w.NC.go('home'); await wait(); ok(!p.$('.hm-acts [data-go="pick"]') && p.$$ === undefined && p.w.document.querySelectorAll('.hm-q').length === 5, 'Home shows 5 questions and no "Pick a test day" tile');
  await p.click(p.w.document.querySelectorAll('.hm-q')[1]); await wait(60); ok(p.route() === 'assistant' && /No food for at least 8 hours/.test(p.$('#as-log').textContent), 'tapping a question on Home opens the assistant with the answer already shown');
  p.w.NC.go('plan'); await wait(); ok(!!p.$('[data-go="pick"]'), 'she can still pick a test day from the Test plan screen');
  // Assistant chat: entry on the Guide, asking, answers, errors, nothing saved in the browser
  p.w.NC.go('guide'); await wait(); ok(!!p.$('[data-go="assistant"]') && /Ask the assistant/.test(p.txt()), 'Guide has an "Ask NextCheck" button');
  await p.click('[data-go="assistant"]'); await wait(); ok(p.route() === 'assistant' && /not a doctor/.test(p.txt()) && p.$('#as-form') && p.$('#as-chips'), 'the chat screen opens with a "not a doctor" note and the example questions');
  let netCalls = 0; p.w.fetch = async () => { netCalls++; throw new Error('the chat must not use the network'); };
  await p.click(p.$('[data-ask]')); await wait(40);
  ok(/followed? up|glucose drink|OGTT/i.test(p.$('#as-log').textContent) && p.$('.as-user') && p.$('.as-assistant') && p.$('#as-chips').hidden, 'tapping an example shows her question and a pre-written answer as two bubbles, and the examples hide');
  p.set('#f-ask', 'What is the capital of France?'); await p.submit('#as-form'); await wait(40);
  ok(/can only answer questions about your follow-up sugar test/.test(p.$('#as-log').textContent) && p.$('.as-off_topic') && p.$('#f-ask').value === '' && !p.$('#as-chips').hidden, 'an off-topic question gets the polite refusal, the box is cleared and the examples come back');
  p.set('#f-ask', 'What does my result mean? Is it normal?'); await p.submit('#as-form'); await wait(40);
  ok(/ask your doctor or care team/.test(p.$('.as-medical p').textContent) && /can't say what a result means/.test(p.$('.as-medical p').textContent), 'a "what does my result mean" question gets the firm "ask your doctor" answer');
  p.set('#f-ask', 'I have chest pain'); await p.submit('#as-form'); await wait(40);
  ok(/contact your doctor now/.test(p.$('.as-urgent p').textContent), 'urgent words get the emergency message');
  p.set('#f-ask', '   '); const n = p.$('#as-log').children.length; await p.submit('#as-form'); await wait(40); ok(p.$('#as-log').children.length === n, 'an empty question is ignored');
  ok(netCalls === 0, 'the assistant makes no network calls at all (no server, no API key)');
  ok(!Object.keys(p.w.localStorage).some(k => /Ask|capital|France|chest/i.test(p.w.localStorage.getItem(k) || '')), 'the chat is not saved in the browser');
  p.w.NC.go('settings'); await wait(); await p.click('[data-action="stop-share"]'); await p.click('#sheet-ok'); await wait(80);
  ok(db.st.links[anita].stopped, 'Stop sharing saved');
  await p.click('[data-action="delete"]'); await p.click('#sheet-ok'); await wait(80);
  ok(p.route() === 'welcome' && !db.st.profiles[anita], 'Delete my account removes her and returns to Welcome');

  // 13. Bad QR code
  await p.click('[data-go="qr-pick"]'); p.set('#f-qrcode', code); await p.submit('#qrcode-form'); await wait(60);
  ok(/already been used/.test(p.txt()), 'a used QR code says so');
  // 14. Landing page first: half-finished sign-ups reopen on the landing page, and Create an account picks up where they left off
  db.st.session = null; db.googleReturn('sara@gmail.com', 'Sara Khan'); db.__prefs = {};
  p = await page(db); await wait(80);
  ok(p.route() === 'welcome', 'a half-finished Google sign-up reopens on the landing page');
  await p.click('.lp-hero [data-action="start-signup"]'); await wait(60);
  ok(p.route() === 'signup' && !!p.$('.g-done') && /sara@gmail.com/.test(p.txt()), 'Create an account continues her Google sign-up');
  db.st.session = null; db.__prefs = { draft: { step: 2, name: 'Rani', email: 'rani@example.com', mobile: '9876500000', adult: true } };
  p = await page(db); await wait(80);
  ok(p.route() === 'welcome', 'a half-finished email sign-up reopens on the landing page');
  await p.click('.lp-hero [data-action="start-signup"]'); await wait(60);
  ok(p.route() === 'signup' && !!p.$('#sq-form'), 'Create an account returns her to the question she was on');
  db.__prefs = { draft: { step: 'email', email: 'rani@example.com' } }; p = await page(db); await wait(80);
  ok(p.route() === 'welcome', 'someone waiting on the confirmation email also sees the landing page first');

  ok(db.st.logs.length === 0, 'no errors were logged during the whole run');

  console.log(`\n${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH', e); process.exit(1); });
