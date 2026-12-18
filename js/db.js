/* NextCheck data layer: Supabase sign-in, loading a person's rows into the screen state, and writing changes back.
   Only UI preferences (language, an unfinished sign-up) stay in the browser; health data lives in Supabase (Mumbai). */
(() => {
  const cfg = window.NEXTCHECK_CONFIG || {};
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const plusDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return iso(new Date(y, m - 1, d + n)); };
  let ids = { uid: null, pregId: null, testId: null };

  /* ---------- Error log (write-only table) ---------- */
  let logged = 0;
  async function log(err, ctx = {}) {
    try {
      if (logged++ > 20) return;                       // stop a loop of errors flooding the table
      const e = err || {}, msg = String(e.message || e.msg || e.error_description || e || 'Unknown error').slice(0, 1000);
      console.error('[NextCheck]', ctx.action || '', msg, e);
      await sb.from('error_logs').insert({
        source: ctx.source || (e.code || e.status ? 'database' : 'app'), severity: ctx.severity || 'error',
        screen: (ctx.screen || document.body.dataset.route || '').slice(0, 100) || null, action: (ctx.action || '').slice(0, 100) || null,
        message: msg, detail: String(e.stack || e.details || e.hint || e.code || '').slice(0, 4000) || null,
        app_version: cfg.appVersion || null, language: document.documentElement.lang || null, user_agent: navigator.userAgent.slice(0, 300)
      });
    } catch (_) { /* never let logging break the app */ }
  }
  window.addEventListener('error', ev => log(ev.error || ev.message, { action: 'window-error' }));
  window.addEventListener('unhandledrejection', ev => log(ev.reason, { action: 'unhandled-promise' }));
  const must = async (p, action, source = 'database') => { const r = await p; if (r.error) { log(r.error, { action, source }); throw r.error; } return r.data; };

  /* ---------- Sign-in ---------- */
  const session = async () => (await sb.auth.getSession()).data.session;
  const google = () => must(sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } }), 'google-signin', 'auth');
  const signInPw = (email, password) => sb.auth.signInWithPassword({ email, password });
  async function signUpPw(email, password, meta) {
    const r = await sb.auth.signUp({ email, password, options: { data: meta, emailRedirectTo: location.origin + location.pathname } });
    if (r.error) { if (!/registered|exists/i.test(r.error.message)) log(r.error, { action: 'signup', source: 'auth' });
      if (r.error.status === 429 || /rate limit|too many/i.test(r.error.message)) return { error: { message: 'rate' } };   // Supabase's email limit
      return { error: r.error }; }
    if (r.data.user && (r.data.user.identities || []).length === 0) return { error: { message: 'exists' } };   // email already has an account
    return { session: r.data.session, user: r.data.user };
  }
  async function resetPw(email) {
    const r = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if (r.error) { log(r.error, { action: 'reset-password', source: 'auth' }); return { error: { message: r.error.status === 429 || /rate limit|too many/i.test(r.error.message) ? 'rate' : 'failed' } }; }
    return {};
  }
  const setPw = password => sb.auth.updateUser({ password });
  const signOut = () => sb.auth.signOut();
  const onAuth = fn => sb.auth.onAuthStateChange((ev, s) => fn(ev, s));

  /* ---------- Load ---------- */
  // Returns { kind: 'none' } | { kind: 'new', user } | { kind: 'mother', acct, m } | { kind: 'clinician', acct, cohort, notes, qrs }
  async function load() {
    const s = await session(); if (!s) return { kind: 'none' };
    const user = s.user; ids = { uid: user.id, pregId: null, testId: null };
    const prof = (await must(sb.from('profiles').select('*').eq('id', user.id).maybeSingle(), 'load-profile'));
    if (!prof) return { kind: 'new', user };
    return prof.role === 'clinician' ? loadClinician(user, prof) : loadMother(user, prof);
  }

  async function loadMother(user, prof) {
    const preg = await must(sb.from('pregnancies').select('*').eq('mother_id', user.id).neq('status', 'closed').order('created_at', { ascending: false }).limit(1).maybeSingle(), 'load-pregnancy');
    const [test, results, clinic, link, q, prep] = await Promise.all([
      preg ? must(sb.from('tests').select('*').eq('pregnancy_id', preg.id).order('created_at', { ascending: false }).limit(1).maybeSingle(), 'load-test') : null,
      must(sb.from('results').select('*').eq('mother_id', user.id).order('test_date'), 'load-results'),
      must(sb.rpc('my_shared_clinic'), 'load-clinic'),
      must(sb.from('clinic_links').select('*').eq('mother_id', user.id).maybeSingle(), 'load-link'),
      must(sb.from('visit_questions').select('text').eq('mother_id', user.id).maybeSingle(), 'load-questions'),
      must(sb.from('prep').select('*').eq('mother_id', user.id), 'load-prep')
    ]);
    ids.pregId = preg?.id || null; ids.testId = test?.id || null;
    const prepMap = {}; let bag = [];
    for (const p of prep || []) { prepMap[p.test_date] = p.items_done || []; if ((p.bag_items || []).length) bag = p.bag_items; }
    const m = {
      name: prof.display_name, mobile: prof.mobile || '', birthDate: preg?.baby_birth_date || iso(new Date()), treatment: preg?.gdm_treatment || 'Not sure',
      hospital: preg?.hospital || '', consentAt: prof.consent_at, clinic: clinic || null, sharedAt: clinic && link ? link.shared_at : null,
      paused: preg?.status === 'paused', plannedDate: test?.planned_date || null,
      results: (results || []).map(r => ({ id: r.id, testDate: r.test_date, doctorSaid: r.doctor_said, fasting: r.fasting_value || '', twoHour: r.two_hour_value || '', note: r.doctor_note || '',
        nextTestDate: r.next_test_date, prescription: r.prescription_file ? r.prescription_file.split('/').pop().replace(/^\d+-/, '') : '', addedBy: r.added_by && r.added_by !== user.id ? (r.added_by_name || 'Care team') : '' })),
      questions: q?.text || '', prep: prepMap, bag, toldFamily: false
    };
    return { kind: 'mother', lang: prof.language, acct: { email: user.email, name: prof.display_name, role: 'mother' }, m };
  }

  async function loadClinician(user, prof) {
    const c = await must(sb.from('clinicians').select('*, clinics(name, code)').eq('user_id', user.id).maybeSingle(), 'load-clinician');
    const acct = { email: user.email, name: prof.display_name, role: 'clinician', staffRole: c?.staff_role || '', regNo: c?.registration_no || '',
      clinic: c?.clinics?.code || '', clinicName: c?.clinics?.name || '', verified: !!c?.verified_at };
    if (!acct.verified) return { kind: 'clinician', lang: 'en', acct, cohort: [], notes: {}, qrs: [] };
    const links = await must(sb.from('clinic_links').select('mother_id, shared_at').is('stopped_at', null), 'load-links');
    const mids = (links || []).map(l => l.mother_id);
    const [profs, pregs, tests, results, notes, qrs] = mids.length ? await Promise.all([
      must(sb.from('profiles').select('id, display_name, mobile').in('id', mids), 'load-mothers'),
      must(sb.from('pregnancies').select('*').in('mother_id', mids).neq('status', 'closed').order('created_at'), 'load-mother-pregnancies'),
      must(sb.from('tests').select('*').in('mother_id', mids).order('created_at'), 'load-mother-tests'),
      must(sb.from('results').select('*').in('mother_id', mids).order('test_date'), 'load-mother-results'),
      must(sb.from('care_notes').select('*').in('mother_id', mids).order('created_at'), 'load-notes'),
      loadQrs()
    ]) : [[], [], [], [], [], await loadQrs()];
    const cohort = (profs || []).map(p => {
      const preg = (pregs || []).filter(x => x.mother_id === p.id).pop(), test = preg ? (tests || []).filter(x => x.pregnancy_id === preg.id).pop() : null;
      return { id: p.id, real: true, name: p.display_name, mobile: p.mobile || '', birthDate: preg?.baby_birth_date || iso(new Date()), treatment: preg?.gdm_treatment || 'Not sure',
        pregId: preg?.id, paused: preg?.status === 'paused', plannedDate: test?.planned_date || null,
        results: (results || []).filter(r => r.mother_id === p.id).map(r => ({ testDate: r.test_date, doctorSaid: r.doctor_said, fasting: r.fasting_value || '', twoHour: r.two_hour_value || '',
          note: r.doctor_note || '', nextTestDate: r.next_test_date, addedBy: r.added_by && r.added_by !== p.id ? (r.added_by_name || 'Care team') : '' })) };
    });
    const nmap = {}; for (const n of notes || []) (nmap[n.mother_id] = nmap[n.mother_id] || []).push({ text: n.text, by: n.author_name || 'Care team', at: n.created_at.slice(0, 10) });
    return { kind: 'clinician', lang: 'en', acct, cohort, notes: nmap, qrs };
  }
  async function loadQrs() {
    const rows = await must(sb.from('discharge_qrs').select('*').is('used_by', null).is('cancelled_at', null).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }), 'load-qrs');
    return (rows || []).map(q => ({ id: q.code, name: q.mother_first_name, birthDate: q.baby_birth_date, treatment: q.gdm_treatment, expires: q.expires_at.slice(0, 10) }));
  }

  /* ---------- Mother: create and save ---------- */
  async function createMother(d, lang) {
    const s = await session(); const uid = s.user.id, now = new Date().toISOString();
    await must(sb.from('profiles').upsert({ id: uid, role: 'mother', display_name: d.name, mobile: d.mobile || null, language: lang || 'en', adult_confirmed_at: now, consent_at: now }), 'create-profile');
    const preg = await must(sb.from('pregnancies').insert({ mother_id: uid, baby_birth_date: d.birth, gdm_treatment: d.treat, hospital: d.hosp || null }).select().single(), 'create-pregnancy');
    await must(sb.from('tests').insert({ pregnancy_id: preg.id, mother_id: uid, due_date: plusDays(d.birth, 42) }), 'create-test');
    if (d.qrCode) await must(sb.rpc('use_qr', { qr_code: d.qrCode, share: !!d.share }), 'use-qr');
  }
  // Saves the editable parts of her record (called a moment after any change on screen).
  async function saveMother(m, lang, dueISO, dayISO) {
    if (!ids.uid) return;
    const jobs = [
      sb.from('profiles').update({ display_name: m.name, mobile: m.mobile || null, language: lang }).eq('id', ids.uid),
      sb.from('visit_questions').upsert({ mother_id: ids.uid, text: m.questions || '', updated_at: new Date().toISOString() }),
      sb.from('prep').upsert({ mother_id: ids.uid, test_date: dayISO, items_done: (m.prep || {})[dayISO] || [], bag_items: m.bag || [] })
    ];
    if (ids.pregId) jobs.push(sb.from('pregnancies').update({ baby_birth_date: m.birthDate, gdm_treatment: m.treatment, status: m.paused ? 'paused' : 'active' }).eq('id', ids.pregId));
    if (ids.testId) jobs.push(sb.from('tests').update({ planned_date: m.plannedDate || null, due_date: dueISO }).eq('id', ids.testId));
    const res = await Promise.all(jobs);
    const bad = res.find(r => r.error); if (bad) { log(bad.error, { action: 'save-mother' }); throw bad.error; }
  }
  async function addResult(r, file, forMother) {
    const s = await session(), uid = s.user.id, mother = forMother ? forMother.id : uid, pregId = forMother ? forMother.pregId : ids.pregId;
    let path = null;
    if (file) {
      path = `${uid}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_').slice(-80)}`;
      await must(sb.storage.from('prescriptions').upload(path, file, { upsert: false }), 'upload-report', 'storage');
    }
    await must(sb.from('results').insert({ pregnancy_id: pregId, mother_id: mother, test_date: r.testDate, doctor_said: r.doctorSaid, fasting_value: r.fasting || null, two_hour_value: r.twoHour || null,
      doctor_note: r.note || null, next_test_date: r.nextTestDate, prescription_file: path, added_by: uid, added_by_name: forMother ? r.addedBy : null }), 'add-result');
    if (!forMother && ids.testId) await must(sb.from('tests').update({ planned_date: null, due_date: r.nextTestDate }).eq('id', ids.testId), 'reset-test-day');
  }
  async function newPregnancy(birth) {
    if (ids.pregId) await must(sb.from('pregnancies').update({ status: 'closed' }).eq('id', ids.pregId), 'close-pregnancy');
    const old = await must(sb.from('pregnancies').select('gdm_treatment').eq('id', ids.pregId).maybeSingle(), 'read-old-pregnancy');
    const preg = await must(sb.from('pregnancies').insert({ mother_id: ids.uid, baby_birth_date: birth, gdm_treatment: old?.gdm_treatment || 'Not sure' }).select().single(), 'new-pregnancy');
    const test = await must(sb.from('tests').insert({ pregnancy_id: preg.id, mother_id: ids.uid, due_date: plusDays(birth, 42) }).select().single(), 'new-test');
    ids.pregId = preg.id; ids.testId = test.id;
  }
  const readQr = async code => ((await must(sb.rpc('read_qr', { qr_code: code }), 'read-qr')) || [])[0] || null;
  const linkClinic = code => must(sb.rpc('link_clinic', { clinic_code: code }), 'link-clinic');
  const stopShare = () => must(sb.from('clinic_links').update({ stopped_at: new Date().toISOString() }).eq('mother_id', ids.uid), 'stop-share');
  const deleteMe = async () => { await must(sb.rpc('delete_my_account'), 'delete-account'); await sb.auth.signOut(); };

  /* ---------- Care team ---------- */
  async function createClinician(d) {
    const s = await session();
    await must(sb.from('profiles').upsert({ id: s.user.id, role: 'clinician', display_name: d.name, language: 'en', adult_confirmed_at: new Date().toISOString() }), 'create-clinician-profile');
    await must(sb.rpc('join_or_create_clinic', { clinic_name: d.clinic, staff_role: d.staffRole, registration_no: d.regNo || '' }), 'join-clinic');
  }
  const addNote = async (motherId, text, by) => { const s = await session();
    const c = await must(sb.from('clinicians').select('clinic_id').eq('user_id', s.user.id).single(), 'read-clinic');
    await must(sb.from('care_notes').insert({ clinic_id: c.clinic_id, mother_id: motherId, author_id: s.user.id, author_name: by, text }), 'add-note'); };
  const createQr = async (name, birth, treat) => { const s = await session();
    const c = await must(sb.from('clinicians').select('clinic_id').eq('user_id', s.user.id).single(), 'read-clinic');
    return (await must(sb.from('discharge_qrs').insert({ clinic_id: c.clinic_id, created_by: s.user.id, mother_first_name: name, baby_birth_date: birth, gdm_treatment: treat }).select('code').single(), 'create-qr')).code; };
  const cancelQr = code => must(sb.from('discharge_qrs').update({ cancelled_at: new Date().toISOString() }).eq('code', code), 'cancel-qr');

  window.NCDB = { sb, log, session, google, signInPw, signUpPw, resetPw, setPw, signOut, onAuth, load, loadQrs, createMother, saveMother, addResult, newPregnancy,
    readQr, linkClinic, stopShare, deleteMe, createClinician, addNote, createQr, cancelQr };
})();
