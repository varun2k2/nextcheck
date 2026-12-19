/* NextCheck core: state, rules, the shared screens and the care team.
   shell-a.js adds the Today dashboard and bottom tabs and calls NC.start(...).
   Data lives in Supabase (js/db.js). Only preferences (language, an unfinished sign-up) stay in this browser. */
(() => {
  /* ---------- Dates ---------- */
  const DAY = 864e5;
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const addYears = (d, n) => { const x = new Date(d); x.setFullYear(x.getFullYear() + n); return x; };
  const diffDays = (a, b) => Math.round((b - a) / DAY);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- State ---------- */
  let KEY = 'nc3', S, SHELL, route;
  const fresh = lang => ({ lang: lang || 'en', accounts: [], cur: null, m: {}, clinics: {}, qrs: [], notes: {}, cohort: [], draft: null, authRole: 'mother', lastRoute: null });
  const DB = window.NCDB;
  const load = () => { let p = {}; try { p = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* storage blocked */ } S = fresh(p.lang); S.draft = p.draft || null; S.authRole = p.authRole || 'mother'; };
  const savePrefs = () => { try { const d = S.draft ? { ...S.draft } : null; if (d) delete d.pw; localStorage.setItem(KEY, JSON.stringify({ lang: S.lang, draft: d, authRole: S.authRole })); } catch (e) { /* storage blocked */ } };
  // save(): keep preferences locally; a signed-in mother's changes go to Supabase a moment later.
  let saveTimer = null;
  const syncNow = async () => { clearTimeout(saveTimer); saveTimer = null; const m = M(); if (!m || acct()?.role !== 'mother') return;
    try { await DB.saveMother(m, S.lang, iso(dueOf(m)), iso(dayOf(m))); } catch (e) { toast(saveErr(e)); } };
  const save = () => { savePrefs(); if (S.cur && acct()?.role === 'mother') { clearTimeout(saveTimer); saveTimer = setTimeout(syncNow, 600); } };
  // Put what Supabase returned into the screen state.
  function apply(res) {
    const keep = { lang: S.lang, draft: S.draft, authRole: S.authRole }, ui = res.kind === 'none' ? {} : { cSel: S.cSel, cFilter: S.cFilter, cQuery: S.cQuery, qrSel: S.qrSel, lastRoute: S.lastRoute };
    S = fresh(res.lang || keep.lang); S.draft = keep.draft; S.authRole = keep.authRole; Object.assign(S, ui);
    if (res.kind === 'mother') { S.accounts = [res.acct]; S.cur = res.acct.email; S.m[res.acct.email] = res.m; S.authRole = 'mother'; S.draft = null; }
    if (res.kind === 'clinician') { S.accounts = [res.acct]; S.cur = res.acct.email; S.cohort = res.cohort; S.notes = res.notes; S.qrs = res.qrs; S.authRole = 'clinician'; S.lang = 'en'; S.draft = null; }
    savePrefs();
  }
  const busy = on => document.body.classList.toggle('is-busy', !!on);
  // Say what really went wrong: only a real network problem blames her internet; a server or database error does not.
  const isOffline = e => (typeof navigator !== 'undefined' && navigator.onLine === false) || /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(String((e && (e.message || e)) || ''));
  const saveErr = e => t(isOffline(e) ? 'e_save_net' : 'e_save');
  const loadErr = e => t(isOffline(e) ? 'e_load_net' : 'e_load');
  async function refresh(to) { busy(true); try { const res = await DB.load(); apply(res); if (to) go(to); else render(); } catch (e) { toast(loadErr(e)); } finally { busy(false); } }
  const acct = () => S.accounts.find(a => a.email === S.cur);
  const M = () => S.m[S.cur];
  const findAcct = email => S.accounts.find(a => a.email === String(email).toLowerCase());

  /* ---------- Words ---------- */
  const T = window.NC_TEXT;
  const t = (k, v = {}) => { const e = T[k]; let s = e ? (S.lang === 'hi' && e[1] ? e[1] : e[0]) : k; for (const [a, b] of Object.entries(v)) s = s.split('{' + a + '}').join(b); return s; };
  const loc = () => S.lang === 'hi' ? 'hi-IN' : 'en-IN';
  const fmt = d => d.toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtShort = d => d.toLocaleDateString(loc(), { day: 'numeric', month: 'short' });
  const pickEmpty = () => `<span class="ic empty" aria-hidden="true">${ms('calendar_month')}</span><span><small>${t('your_day')}</small><b>${t('f_choose')}</b><span class="small muted">${t('pk_tap')}</span></span><button type="button" class="btn btn-secondary btn-sm cal-cta" data-action="open-cal">${ms('calendar_month')}${t('pk_open')}</button>`;
  const fmtMid = d => d.getFullYear() === today().getFullYear() ? fmtShort(d) : fmt(d);   // wide cards: add the year only when it is not this year
  const fmtLong = d => d.toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === today().getFullYear() ? undefined : 'numeric' });
  const fmtEn = d => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const TREAT = [['Diet', 'tr_diet'], ['Tablets', 'tr_tab'], ['Insulin', 'tr_ins'], ['Not sure', 'tr_ns']];
  const treatWord = v => { const x = TREAT.find(p => p[0] === v); return x ? t(x[1]) : esc(v || ''); };
  const SAID = [['Normal', 'r_normal', 'check_circle'], ['A little high', 'r_little', 'trending_up'], ['Diabetes', 'r_diab', 'water_drop'], ['Something else', 'r_other', 'help']];
  const saidWord = v => { const x = SAID.find(p => p[0] === v); return x ? t(x[1]) : esc(v || ''); };

  /* ---------- Test rules (India 2018 guideline: OGTT 6 weeks after birth, then yearly) ---------- */
  const resultsOf = m => (m.results || []).filter(r => r.testDate >= m.birthDate).sort((a, b) => a.testDate < b.testDate ? -1 : 1);
  const lastOf = m => resultsOf(m).slice(-1)[0];
  const firstOf = m => !lastOf(m);
  const dueOf = m => { const r = lastOf(m); return r ? parse(r.nextTestDate) : addDays(parse(m.birthDate), 42); };
  const dayOf = m => m.plannedDate && parse(m.plannedDate) >= today() ? parse(m.plannedDate) : dueOf(m);
  // Upcoming until the test day; "due" for 14 days after it (follow-up reminders at +7 and +14); then overdue.
  const statusOf = m => { if (m.paused) return 'paused'; const d = dayOf(m), t0 = today(); if (t0 < d) return 'upcoming'; return diffDays(d, t0) <= 14 ? 'due' : 'overdue'; };
  const vaxOf = m => { if (!firstOf(m)) return null; for (const w of [6, 10, 14]) { const d = addDays(parse(m.birthDate), w * 7); if (d >= today()) return { weeks: w, date: d }; } return null; };
  const PREP = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6'];
  const prepDone = m => ((m.prep || {})[iso(dayOf(m))] || []);
  const pill = st => `<span class="pill pill-${st}">${t('st_' + st)}</span>`;
  const babyAge = b => { const d = diffDays(parse(b), today()); return d < 14 ? t('age_d', { n: d }) : d < 112 ? t('age_w', { n: Math.floor(d / 7) }) : t('age_m', { n: Math.floor(d / 30.4) }); };
  const greet = () => { const h = new Date().getHours(); return t(h < 12 ? 'greet_m' : h < 17 ? 'greet_a' : 'greet_e'); };
  const maskMobile = n => n ? `+91 ${n.slice(0, 2)}••• ••${n.slice(-3)}` : '';

  /* ---------- Small UI parts ---------- */
  const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#004549"/><path d="M10 17l4 4 8-9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const GOOGLE = `<svg class="g-logo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
  const ms = n => `<span class="ms" aria-hidden="true">${n}</span>`;
  const stat = (label, val, sub, extra = '') => `<article class="stat"><header><h2>${label}</h2>${extra}</header><b class="${/\d/.test(String(val)) ? 'num' : 'word'}">${val}</b><p>${sub}</p></article>`;
  const secHead = (title, sub, right) => `<div class="sec-head"><div><h2 class="h-card">${title}</h2>${sub ? `<p class="small muted">${sub}</p>` : ''}</div>${right || ''}</div>`;
  const secIcon = n => `<span class="ms sec-ic" aria-hidden="true">${n}</span>`;
  const err = id => `<span class="error" id="${id}" hidden></span>`;
  const field = (id, label, type, ac, icon, value = '', hint = '', extra = '') => `<div class="field"><label for="${id}">${label}</label><div class="input-icon">${ms(icon)}<input id="${id}" class="input" type="${type}" autocomplete="${ac}" value="${esc(value)}" ${extra}>${type === 'password' ? `<button type="button" class="eye" data-action="eye" data-for="${id}" aria-label="${t('show_pw')}">${ms('visibility')}</button>` : ''}</div>${hint ? `<span class="hint">${hint}</span>` : ''}${err('e-' + id.slice(2))}</div>`;
  const choices = (name, legend, opts, picked) => `<fieldset class="choices"><legend>${legend}</legend>${opts.map(([v, label]) => `<label class="choice"><input type="radio" name="${name}" value="${esc(v)}" ${picked === v ? 'checked' : ''}><span>${label}</span></label>`).join('')}</fieldset>`;
  const langSelect = () => `<label class="lang">${ms('translate')}<select data-lang aria-label="${t('lang_label')}"><option value="en" ${S.lang === 'en' ? 'selected' : ''}>English</option><option value="hi" ${S.lang === 'hi' ? 'selected' : ''}>हिन्दी</option></select></label>`;
  const authShell = inner => `<div class="st-auth"><div class="st-auth-top"><button class="st-brand" data-go="welcome" aria-label="NextCheck">${LOGO}<span>NextCheck</span></button>${langSelect()}</div><div class="st-auth-card">${inner}</div><p class="st-auth-foot">${ms('shield')}${S.lang === 'hi' ? 'आपका स्वास्थ्य डेटा एन्क्रिप्टेड है और भारत में रखा जाता है।' : 'Your health data is encrypted and stored in India.'}</p></div>`;
  const roleSwitch = () => `<div class="role-switch" role="tablist" aria-label="Account type">${[['mother', t('role_mother')], ['clinician', 'Care team']].map(([r, l]) => `<button type="button" role="tab" aria-selected="${S.authRole === r}" data-action="auth-role" data-role="${r}">${l}</button>`).join('')}</div>`;
  const MAPS = 'https://www.google.com/maps/search/?api=1&query=diagnostic+lab+near+me';
  const waShareBtn = (cls = 'btn btn-secondary btn-block') => `<button type="button" class="${cls}" data-action="share-wa">${ms('share')}${t('share_wa')}</button>`;

  /* ---------- Toast and sheets ---------- */
  let toastTimer;
  function toast(msg) {
    const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
    document.querySelectorAll('.toast').forEach(x => x.remove()); document.body.appendChild(el);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), 3200);
  }
  const overlay = () => document.getElementById('overlay');
  function sheet(html, onOpen) {
    const ov = overlay();
    ov.innerHTML = `<div class="scrim" role="dialog" aria-modal="true"><div class="sheet">${html}</div></div>`;
    ov.querySelector('.scrim').onclick = e => { if (e.target.classList.contains('scrim')) closeSheet(); };
    if (onOpen) onOpen(ov);
  }
  const closeSheet = () => { overlay().innerHTML = ''; };
  function confirmSheet(title, body, ok, danger, onOk) {
    sheet(`<h2 class="h-card">${title}</h2><p class="muted">${body}</p><button class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-block" id="sheet-ok">${ok}</button><button class="btn btn-ghost btn-block" id="sheet-cancel">${t('cancel')}</button>`, ov => {
      ov.querySelector('#sheet-cancel').onclick = closeSheet;
      ov.querySelector('#sheet-ok').onclick = () => { closeSheet(); onOk(); };
      ov.querySelector('#sheet-ok').focus();
    });
  }
  const showErr = (id, msg) => { const e = document.getElementById(id); if (!e) return false; e.hidden = !msg; if (msg) e.textContent = msg; return !msg; };

  /* ---------- Month calendar ---------- */
  function calendar(host, input, o) {
    const t0 = today(), minM = new Date(o.min.getFullYear(), o.min.getMonth(), 1), maxM = new Date(o.max.getFullYear(), o.max.getMonth(), 1);
    const sel0 = input.value ? parse(input.value) : (o.start || o.min);
    let view = new Date(sel0.getFullYear(), sel0.getMonth(), 1);
    const draw = () => {
      const y = view.getFullYear(), mo = view.getMonth(), first = new Date(y, mo, 1).getDay(), n = new Date(y, mo + 1, 0).getDate();
      let cells = '<span class="cal-blank"></span>'.repeat(first);
      for (let d = 1; d <= n; d++) {
        const dt = new Date(y, mo, d), k = iso(dt);
        const cls = ['cal-day', k === iso(t0) ? 'is-today' : '', k === o.sug ? 'is-suggested' : '', k === o.vax ? 'is-vax' : ''].join(' ');
        cells += `<button type="button" class="${cls}" data-day="${k}" aria-pressed="${k === input.value}" aria-label="${fmtLong(dt)}" ${dt < o.min || dt > o.max ? 'disabled' : ''}><i class="mk" aria-hidden="true"></i><span>${d}</span></button>`;
      }
      const months = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString(loc(), { month: 'long' }));
      const years = []; for (let yy = o.max.getFullYear(); yy >= o.min.getFullYear(); yy--) years.push(yy);
      const title = o.jump
        ? `<div class="cal-jump"><select data-jump="m" aria-label="Month">${months.map((mm, i) => `<option value="${i}" ${i === mo ? 'selected' : ''}>${mm}</option>`).join('')}</select><select data-jump="y" aria-label="Year">${years.map(yy => `<option ${yy === y ? 'selected' : ''}>${yy}</option>`).join('')}</select></div>`
        : `<h2>${view.toLocaleDateString(loc(), { month: 'long', year: 'numeric' })}</h2>`;
      const dows = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(loc(), { weekday: 'short' }));
      host.innerHTML = `<div class="cal-head">${title}<div class="cal-nav"><button type="button" data-step="-1" aria-label="${t('prev_month')}" ${view <= minM ? 'disabled' : ''}>‹</button><button type="button" data-step="1" aria-label="${t('next_month')}" ${view >= maxM ? 'disabled' : ''}>›</button></div></div>
        <div class="cal-dow">${dows.map(x => `<span>${x}</span>`).join('')}</div><div class="cal-grid">${cells}</div>`;
      o.onPick(input.value ? parse(input.value) : null);
    };
    const clamp = d => { view = d < minM ? minM : d > maxM ? maxM : d; };
    host.onclick = e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.step) { clamp(new Date(view.getFullYear(), view.getMonth() + Number(b.dataset.step), 1)); draw(); }
      else if (b.dataset.day) { input.value = b.dataset.day; draw(); if (o.afterPick) o.afterPick(); }
    };
    host.onchange = e => { const j = e.target.dataset.jump; if (!j) return; clamp(j === 'm' ? new Date(view.getFullYear(), Number(e.target.value), 1) : new Date(Number(e.target.value), view.getMonth(), 1)); draw(); };
    draw();
    return { set: k => { input.value = k; if (k) { const d = parse(k); clamp(new Date(d.getFullYear(), d.getMonth(), 1)); } draw(); } };
  }
  // A picked-date card above an always-open calendar (birth dates).
  function birthCalendar(v, calId, inputId, cardId, label, extraLine) {
    const host = v.querySelector('#' + calId); if (!host) return;
    const t0 = today();
    return calendar(host, v.querySelector('#' + inputId), { min: addYears(t0, -5), max: t0, start: t0, sug: '', vax: '', jump: true, pickLabel: t('birth_date_lbl'),
      onPick: sel => { v.querySelector('#' + cardId).innerHTML = sel
        ? `<span class="ic" aria-hidden="true">${sel.getDate()}</span><span><small>${label}</small><b>${fmtLong(sel)}</b>${extraLine ? `<span class="small muted">${extraLine(sel)}</span>` : ''}</span>`
        : `<span class="ic empty" aria-hidden="true">${ms('calendar_month')}</span><span><small>${label}</small><b>${t('f_choose')}</b><span class="small muted">${t(host.closest('details') ? 'pk_tap' : 'f_tap_cal')}</span></span>${host.closest('details') ? `<button type="button" class="btn btn-secondary btn-sm cal-cta" data-action="open-cal">\${ms('calendar_month')}\${t('pk_open')}</button>` : ''}`; } });
  }
  // A tappable date card that opens its calendar and closes after a pick (Add a result).
  function dateCard(v, btnId, calId, input, label, o) {
    const btn = v.querySelector('#' + btnId), host = v.querySelector('#' + calId);
    const toggle = open => { host.hidden = !open; btn.setAttribute('aria-expanded', open); };
    btn.onclick = () => toggle(host.hidden);
    return calendar(host, input, { ...o, pickLabel: label, afterPick: () => { toggle(false); btn.focus(); if (o.after) o.after(); },
      onPick: sel => { btn.innerHTML = sel
        ? `<span class="ic" aria-hidden="true">${sel.getDate()}</span><span><small>${label}</small><b>${fmtLong(sel)}</b></span><span class="chg">${t('change')}</span>`
        : `<span class="ic empty" aria-hidden="true">${ms('calendar_month')}</span><span><small>${label}</small><b>${t('f_choose')}</b></span><span class="chg">${t('choose')}</span>`; } });
  }

  /* ---------- Fake QR picture (prototype: not scannable) ---------- */
  function qrSvg(id) {
    let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const n = 21, cells = [];
    const finder = (x, y) => (x >= 0 && x < 7 && y >= 0 && y < 7) ? (x === 0 || y === 0 || x === 6 || y === 6 || (x > 1 && x < 5 && y > 1 && y < 5)) : null;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let f = finder(x, y); if (f === null) f = finder(x - 14, y); if (f === null) f = finder(x, y - 14);
      if (f === null) { h = (h * 1103515245 + 12345) >>> 0; f = (h >>> 16) % 2 === 1; }
      if (f) cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
    }
    return `<svg class="qr" viewBox="-2 -2 25 25" role="img" aria-label="QR code (prototype, not scannable)"><rect x="-2" y="-2" width="25" height="25" fill="#fff"/><g fill="#0F1E1F">${cells.join('')}</g></svg>`;
  }

  /* ---------- Clinics, demo mothers ---------- */
  function ensureClinic(name) {
    const hit = Object.values(S.clinics).find(c => c.name.toLowerCase() === name.toLowerCase());
    if (hit) return hit.code;
    const ini = name.split(/\s+/).filter(w => /^[A-Za-z]/.test(w)).map(w => w[0].toUpperCase()).join('').slice(0, 3) || 'NC';
    let code; do { code = `${ini}-${1000 + Math.floor(Math.random() * 9000)}`; } while (S.clinics[code]);
    S.clinics[code] = { code, name }; return code;
  }
  const DEMO = () => { const b = n => iso(addDays(today(), -n)), d = n => iso(addDays(today(), n));
    return [
      { id: 'demo1', name: 'Ananya Rao', birthDate: b(46), treatment: 'Insulin', results: [] },
      { id: 'demo2', name: 'Fatima Shaikh', birthDate: b(130), treatment: 'Tablets', results: [] },
      { id: 'demo3', name: 'Lakshmi Reddy', birthDate: b(420), treatment: 'Diet', results: [{ testDate: b(55), doctorSaid: 'Normal', fasting: '88', twoHour: '126', nextTestDate: d(310) }] },
      { id: 'demo4', name: 'Sneha Patil', birthDate: b(30), treatment: 'Diet', results: [] },
      { id: 'demo5', name: 'Kavya Nair', birthDate: b(400), treatment: 'Insulin', results: [{ testDate: b(340), doctorSaid: 'A little high', fasting: '104', twoHour: '162', nextTestDate: d(-70) }] }
    ]; };
  const CPILL = { upcoming: ['pill-upcoming', 'Upcoming'], due: ['pill-due', 'Due now'], overdue: ['pill-late', 'Overdue'], paused: ['pill-paused', 'Paused'] };
  const cpill = st => `<span class="pill ${CPILL[st][0]}">${CPILL[st][1]}</span>`;
  const cohort = () => S.cohort || [];
  const findMother = id => cohort().find(x => x.id === id);

  /* ---------- Accounts ---------- */
  let forgotSent = '', forgotEmail = '';   // Forgot password screen: the address it was sent to, and the email carried over from Log in
  function startSignup(extra = {}) { S.draft = { step: 1, ...extra }; S.authRole = 'mother'; save(); go('signup'); }
  // Last sign-up step done: with Google she is already signed in, so her rows are made now;
  // with email and password, Supabase first emails a confirmation link and her rows are made when she comes back.
  async function finishSignup() {
    const d = S.draft;
    if (!d.google && !d.pw) { d.step = 1; save(); render(); return setTimeout(() => showErr('e-spw', t('e_pw_again')), 0); }
    busy(true);
    try {
      if (d.google && await DB.session()) { await DB.createMother(d, S.lang); S.draft = null; savePrefs(); await refresh('home'); toast(d.qrCode && d.share ? t('linked', { c: esc(d.clinicName || '') }) : t('plan_ready')); return; }
      const meta = { nc_signup: { name: d.name, mobile: d.mobile, birth: d.birth, treat: d.treat, hosp: d.hosp || '', qrCode: d.qrCode || null, share: !!d.share, lang: S.lang } };
      const r = await DB.signUpPw(d.email, d.pw, meta);
      if (r.error) { d.step = 1; save(); render(); setTimeout(() => showErr('e-semail', r.error.message === 'exists' ? t('e_exists') : r.error.message === 'rate' ? t('e_rate') : t('e_signup')), 0); return; }
      if (r.session) { await DB.createMother(meta.nc_signup, S.lang); S.draft = null; savePrefs(); await refresh('home'); toast(t('plan_ready')); return; }
      S.draft = { step: 'email', email: d.email }; savePrefs(); go('check-email');
    } catch (e) { toast(saveErr(e)); } finally { busy(false); }
  }
  // A signed-in person with no profile yet: finish what they started.
  async function finishNewUser(user) {
    pendingUser = null; const md = user.user_metadata || {};
    if (md.nc_signup) { await DB.createMother(md.nc_signup, md.nc_signup.lang || S.lang); S.draft = null; return refresh('home').then(() => toast(t('plan_ready'))); }
    if (md.nc_clinician) { await DB.createClinician(md.nc_clinician); S.draft = null; return refresh('c-home').then(() => toast(`Welcome, ${md.nc_clinician.name}.`)); }
    // New Google user: continue sign-up step 1 with her Google name and email.
    const keep = S.draft && S.draft.qrCode ? S.draft : {};
    S.draft = { ...keep, step: 2, google: true, name: keep.name || md.given_name || (md.full_name || md.name || '').split(' ')[0] || '', email: user.email };
    S.authRole = 'mother'; savePrefs(); go('signup');
  }
  function downloadIcs(day, yearly) {
    const d = iso(day).replace(/-/g, ''), d2 = iso(addDays(day, 1)).replace(/-/g, ''), now = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NextCheck//EN', 'BEGIN:VEVENT', `UID:nextcheck-${d}@nextcheck`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${d2}`,
      'SUMMARY:My sugar test (OGTT)', 'DESCRIPTION:No food for at least 8 hours before (usually overnight). Water is fine. Plan about 2.5 hours at the lab.', yearly ? 'RRULE:FREQ=YEARLY' : '', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'nextcheck-sugar-test.ics'; document.body.appendChild(a); a.click(); a.remove();
  }
  const waText = () => t('wa_text', { d: fmtLong(dayOf(M())) });

  /* ---------- Google sign-in (real Google page; comes back to this app) ---------- */
  async function googleSignIn() { savePrefs(); try { await DB.google(); } catch (e) { toast(t('e_google')); } }

  /* ---------- Shared screens ---------- */
  const guideHtml = () => `<div class="guide stack">
      <div class="card gc c1"><h3><span class="ic" aria-hidden="true"><span class="ms">science</span></span>${t('gw_t')}</h3><p>${t('gw_b')}</p></div>
      <div class="card gc c2"><h3><span class="ic" aria-hidden="true"><span class="ms">favorite</span></span>${t('gy_t')}</h3><p>${t('gy_b')}</p></div>
      <div class="card gc c3"><h3><span class="ic" aria-hidden="true"><span class="ms">bedtime</span></span>${t('gp_t')}</h3><p>${t('gp_b')}</p></div>
      <div class="card gc c4"><h3><span class="ic" aria-hidden="true"><span class="ms">location_on</span></span>${t('gwh_t')}</h3><p>${t('gwh_b')}</p><a class="btn btn-secondary" href="${MAPS}" target="_blank" rel="noopener">${t('labs')}</a></div>
      <div class="card gc as-cta"><h3><span class="ic" aria-hidden="true"><span class="ms">chat</span></span>${t('as_cta_t')}</h3><p>${t('as_cta_b')}</p><button class="btn btn-secondary" data-go="assistant">${t('as_cta')}</button></div>
      <div class="banner banner-info"><span class="icon">${ms('info')}</span><span>${t('g_note')}</span></div></div>`;

  // Assistant chat (kept in memory only, never saved in the browser). js/faq.js picks a pre-written answer; there is no server and no API key.
  let chatLog = [], birthCal = null, pickCal = null;
  // Floating "Ask NextCheck" button: on every screen a signed-in mother sees, except the chat itself
  function updateFab(sc) {
    let b = document.getElementById('chat-fab');
    if (!b) { b = document.createElement('button'); b.id = 'chat-fab'; b.type = 'button'; b.className = 'chat-fab'; b.dataset.go = 'assistant'; document.body.appendChild(b); }
    const a = S.cur && acct(), show = !!(a && a.role === 'mother' && !sc.clin && !['welcome', 'login', 'signup', 'forgot', 'check-email', 'assistant'].includes(route));
    b.hidden = !show; document.body.classList.toggle('has-fab', show);
    b.innerHTML = `${ms('chat')}<span class="sr-only">${t('as_cta')}</span>`; b.setAttribute('aria-label', t('as_cta')); b.title = t('as_cta');
  }
  function rqShow(n) {   // show question n of the Add my result questionnaire
    const form = document.getElementById('res-form'); if (!form || n < 1 || n > 5) return; form.dataset.step = n;
    form.querySelectorAll('.rq').forEach(sec => { sec.hidden = Number(sec.dataset.q) !== n; });
    form.querySelectorAll('#rq-bar i').forEach((i, k) => i.classList.toggle('on', k < n)); const lab = form.querySelector('#rq-bar span'); if (lab) lab.textContent = t('a_step', { n, m: 5 });
    const b = form.querySelector('#rq-back'); if (b) b.hidden = n === 1; window.scrollTo(0, 0);
  }
  const chatHtml = () => chatLog.map(m => `<div class="as-msg as-${m.role}${m.kind ? ' as-' + m.kind : ''}"><span class="as-who">${m.role === 'user' ? t('as_you') : t('as_bot')}</span><p>${esc(m.content)}</p></div>`).join('');
  function sendAsk(text) {
    text = String(text || '').trim().slice(0, 500); if (!text) return;
    chatLog.push({ role: 'user', content: text });
    const a = window.NCFAQ.ask(text, t);
    chatLog.push({ role: 'assistant', content: a.reply, kind: a.kind });
    paintChat();
  }
  function paintChat() { const el = document.getElementById('as-log'); if (!el) return; el.innerHTML = chatHtml(); el.scrollTop = el.scrollHeight; const c = document.getElementById('as-chips'); if (c) c.hidden = chatLog.length > 0 && chatLog[chatLog.length - 1].kind !== 'off_topic'; }

  const screens = {
    /* ---- Front door ---- */
    // Landing page: the first thing signed-out visitors see. Its buttons lead into sign-up and log-in.
    welcome: { bare: true, html: () => {
      const stepVis = i => [
        `<div class="fp-h">NextCheck</div><div class="mv-field"><small>${t('lp_v1_l')}</small><b>${ms('calendar_month')}12 / 12 / 2026</b></div><div class="mv-pill mv-dark">${t('lp_v1_c')}</div>`,
        `<div class="fp-h">${t('lp_m1_h')}</div><div class="mv-days"><span>${t('lp_v2_d1')}</span><span class="on">${t('lp_v2_d2')}</span><span>${t('lp_v2_d3')}</span></div><div class="mv-card"><small>${t('lp_m1_b')}</small><b>${t('lp_m1_c')}</b></div><div class="mv-pill">${ms('event')}${t('lp_v2_c')}</div>`,
        `<div class="fp-h">${t('lp_m3_h')}</div><div class="mv-ok">${ms('check_circle')}</div><div class="mv-field"><small>${t('lp_v3_l')}</small><b>${t('lp_v3_d')}</b></div>`
      ][i];
      const featVis = k => ({
        lp_f1: `<div class="mv-steps"><span><em>1</em>${t('lp_g1')}</span><span><em>2</em>${t('lp_g2')}</span><span><em>3</em>${t('lp_g3')}</span></div>`,
        lp_f2: `<div class="mv-list"><span>${ms('check_circle')}${t('lp_m2_1')}</span><span>${ms('check_circle')}${t('lp_m2_2')}</span><span class="off">${ms('radio_button_unchecked')}${t('lp_m2_3')}</span></div>`,
        lp_f3: `<div class="mv-chatcard"><div class="mv-who"><i></i><b>${t('lp_v5_n')}</b></div><div class="mv-chat">${t('lp_v5_t')}</div><div class="mv-pill mv-green">${ms('chat')}WhatsApp</div></div>`,
        lp_f4: `<div class="mv-chartcard"><div class="mv-bars"><i style="height:38%"></i><i style="height:52%"></i><i style="height:44%"></i><i style="height:70%"></i></div><div class="mv-pill">${ms('description')}${t('lp_v7')}</div></div>`,
        lp_f5: `<div class="mv-lang"><span class="on">English</span><span>हिन्दी</span></div><div class="mv-hello"><b>Hello</b><b>नमस्ते</b></div>`
      })[k];
      const tile = (ic, k) => `<article class="lp-feat"><h3>${t(k + '_t')}</h3><p>${t(k + '_b')}</p><div class="lp-vis-s" aria-hidden="true">${featVis(k)}</div></article>`;
      const ctas = `<div class="lp-ctas"><button class="btn btn-primary" data-action="start-signup">${t('w_create')}</button><button class="btn btn-secondary" data-action="to-login" data-role="mother">${t('w_login')}</button></div>`;
      return `<div class="lp">
        <header class="lp-top"><div class="lp-in"><div class="fl-brand">${LOGO}NextCheck</div>
          <nav class="lp-nav" aria-label="NextCheck">${[['lp_nav1', 'lp-why'], ['lp_nav2', 'lp-how'], ['lp_nav3', 'lp-care']].map(([k, id]) => `<button type="button" data-action="scroll" data-target="${id}">${t(k)}</button>`).join('')}</nav>
          <div class="lp-top-r">${langSelect()}<button class="btn btn-ghost btn-sm" data-action="to-login" data-role="mother">${t('w_login')}</button><button class="btn btn-sm lp-gs" data-action="start-signup">${t('lp_gs')}</button></div></div></header>
        <section class="lp-hero"><div class="lp-in lp-hero-in">
          <div class="lp-hero-text"><p class="lp-kicker">${t('lp_kicker')}</p><h1>${t('w_title')}</h1><p class="lead">${t('w_lead')}</p>${ctas}
            <button class="btn btn-ghost lp-qr" data-go="qr-pick">${ms('qr_code_scanner')}${t('w_qr')}</button>
            ${S.lang === 'hi' ? `<p class="small muted">${t('draft_hi')}</p>` : ''}</div>
          <div class="lp-hero-vis"><div class="lp-arch" aria-hidden="true"></div>
            <img class="lp-hmb" src="img/mother-baby.jpg" alt="${t('lp_mb_alt')}" width="615" height="312">
            <div class="lp-shot lp-hshot" style="--img:url(/img/app-home.jpg)" role="img" aria-label="${t('lp_sc1_alt')}"></div>
            <div class="lp-chips" aria-hidden="true"><span>${ms('event')}${t('lp_m1_h')}</span><span>${ms('checklist')}${t('lp_m2_h')}</span><span>${ms('forum')}${t('lp_chip3')}</span></div></div>
        </div></section>
        <section class="lp-sec lp-cream" id="lp-why"><div class="lp-in"><div class="lp-whycard"><h2>${t('lp_why_t')}</h2><p>${t('lp_why_1')}</p><p><b>${t('lp_why_2')}</b></p><p>${t('lp_why_3')}</p></div></div></section>
        <section class="lp-sec lp-cream" id="lp-how"><div class="lp-in"><h2>${t('lp_how_t')}</h2>
          <ol class="lp-shots">${[['home', 'lp_sc1'], ['plan', 'lp_sc2'], ['result', 'lp_sc3'], ['assistant', 'lp_sc4']].map(([x, k], i) => `<li><div class="lp-shot" style="--img:url(/img/app-${x}.jpg)" role="img" aria-label="${t(k + '_alt')}"></div><h3 class="fl-lab"><span>0${i + 1} /</span> ${t(k)}</h3></li>`).join('')}</ol></div></section>

        <section class="lp-sec lp-cream" id="lp-care"><div class="lp-in lp-split">
          <div><h2>${t('lp_clinic_t')}</h2><p>${t('lp_clinic_b')}</p><button class="btn btn-secondary" data-action="to-login" data-role="clinician">${ms('stethoscope')}${t('lp_clinic_cta')}</button></div>
          <div><h2>${t('lp_priv_t')}</h2><ul class="lp-checks">${['lp_priv_1', 'lp_priv_2', 'lp_priv_3', 'lp_priv_4'].map(k => `<li>${ms('check_circle')}<span>${t(k)}</span></li>`).join('')}</ul></div>
        </div></section>
        <section class="lp-sec lp-end"><div class="lp-in"><h2>${t('lp_end_t')}</h2><p>${t('lp_end_b')}</p>${ctas}</div></section>
        <footer class="lp-foot"><div class="lp-in"><p>${t('lp_note')}</p>
          <p><a href="#" data-action="page" data-page="page-privacy">${t('privacy')}</a><span class="sep" aria-hidden="true">·</span><a href="#" data-action="page" data-page="page-terms">${t('terms')}</a><span class="sep" aria-hidden="true">·</span><a href="#" data-action="to-login" data-role="clinician">${t('w_staff')}</a></p></div></footer>
      </div>`;
    } },

    'qr-pick': { title: () => t('qr_pick_title'), back: 'welcome', html: () => `<h1 class="h-screen">${t('qr_pick_title')}</h1><p class="muted">${t('qr_code_body')}</p>
        <form id="qrcode-form" class="stack" novalidate><div class="field"><label for="f-qrcode">${t('qr_code_label')}</label><input id="f-qrcode" class="input num" autocapitalize="characters" autocomplete="off" placeholder="NC-XXXXXXXXXX">${err('e-qrcode')}</div>
        <button class="btn btn-primary btn-block" type="submit">${t('a_next')}</button></form>` },

    'check-email': { bare: true, html: () => authShell(`<div class="stack"><header class="auth-head"><span class="share-ic">${ms('mark_email_unread')}</span><h1 class="h-screen">${t('ce_title')}</h1></header>
        <p>${t('ce_body', { e: esc(S.draft?.email || '') })}</p><p class="small muted">${t('ce_hint')}</p>
        <button class="btn btn-secondary btn-block" data-action="to-login" data-role="${S.authRole}">${t('w_login')}</button></div>`) },

    // Forgot password: email -> Send reset link -> Check your email. Care team uses it too (English only, like their other screens).
    forgot: { bare: true, html: () => { const clin = S.authRole === 'clinician', X = (en, k) => clin ? en : t(k);
      if (forgotSent) return authShell(`<div class="stack"><header class="auth-head"><span class="share-ic">${ms('mark_email_unread')}</span><h1 class="h-screen">${X('Check your email', 'ce_title')}</h1></header>
        <p>${clin ? `If ${esc(forgotSent)} has an account, we sent a link to reset the password.` : t('fp_sent', { e: esc(forgotSent) })}</p><p class="small muted">${X('No email? Check your spam folder.', 'ce_hint')}</p>
        <button class="btn btn-secondary btn-block" data-action="to-login" data-role="${S.authRole}">${X('Back to log in', 'fp_back')}</button></div>`);
      return authShell(`<form id="forgot-form" class="stack" novalidate>
        <header class="auth-head"><h1 class="h-screen">${X('Forgot your password?', 'fp_title')}</h1><p class="muted small">${X('Type your email and we will send you a link to choose a new one.', 'fp_sub')}</p></header>
        ${field('f-femail', X('Email', 'f_email'), 'email', 'email', 'mail', forgotEmail, '', 'inputmode="email"')}
        <button class="btn btn-primary btn-block" type="submit">${X('Send reset link', 'fp_btn')}</button>
        <button type="button" class="btn btn-ghost btn-block" data-action="to-login" data-role="${S.authRole}">${X('Back to log in', 'fp_back')}</button></form>`); } },

    login: { bare: true, html: () => { const clin = S.authRole === 'clinician'; return authShell(`<form id="login-form" class="stack" novalidate>
        <header class="auth-head"><h1 class="h-screen">${clin ? 'Welcome back' : t('a_login_title')}</h1><p class="muted small">${clin ? 'Log in to see the mothers you follow up.' : t('a_login_sub')}</p></header>
        ${roleSwitch()}
        ${clin ? `${field('f-lemail', 'Email', 'email', 'email', 'mail')}
        <div class="field"><div class="label-row"><label for="f-lpw">Password</label><a href="#" class="small" data-action="forgot">Forgot password?</a></div>
          <div class="input-icon">${ms('lock')}<input id="f-lpw" class="input" type="password" autocomplete="current-password"><button type="button" class="eye" data-action="eye" data-for="f-lpw" aria-label="${t('show_pw')}">${ms('visibility')}</button></div></div>
        ${err('e-login')}
        <button class="btn btn-primary btn-block" type="submit">Log in</button>
        <div class="or"><span>or</span></div>
        <button class="btn btn-secondary btn-block" type="button" data-action="sso">${ms('verified_user')}Continue with hospital login</button>`
        : `${err('e-login')}<button class="btn btn-google btn-block" type="button" data-action="google">${GOOGLE}<span>${t('a_google')}</span></button><p class="small center muted">${t('su_google_only')}</p>`}
        <p class="small center muted">${clin ? 'New here?' : t('a_new')} <a href="#" data-action="${clin ? 'to-csignup' : 'start-signup'}">${clin ? 'Create a care team account' : t('w_create')}</a></p></form>`); } },

    signup: { bare: true, html: () => {
      const d = (S.draft && typeof S.draft.step === 'number') ? S.draft : (S.draft = { step: 1 }), total = d.qrCode ? 7 : 6, q = d.qrCode ? { id: d.qrCode } : null;
      const clinicName = d.clinicName || '';
      const pos = d.step - 1;
      const bar = d.step >= 2 ? `<div class="steps-bar" aria-label="${t('a_step', { n: Math.min(pos, total), m: total })}">${Array.from({ length: total }, (_, i) => `<i class="${i < pos ? 'on' : ''}"></i>`).join('')}<span>${t('a_step', { n: Math.min(pos, total), m: total })}</span></div>` : '';
      const back = d.step > 2 && d.step < 8 ? `<button type="button" class="link-back" data-action="step-back">${ms('arrow_back')}${t('a_back')}</button>` : '';
      const banner = q && d.step < 8 ? `<div class="banner banner-info"><span class="icon">${ms('qr_code_2')}</span><span>${t('qr_banner', { c: esc(clinicName) })}</span></div>` : '';
      const qhead = (label, title, sub) => `<header class="auth-head"><p class="su-lab">${String(pos).padStart(2, '0')} / ${label}</p><h1 class="h-screen">${title}</h1>${sub ? `<p class="muted small">${sub}</p>` : ''}</header>`;
      const nextBtn = (txt) => `<button class="btn btn-primary btn-block" type="submit">${txt || t('a_next')}</button>`;
      const gline = d.google ? `<div class="g-done">${GOOGLE}<span>${t('a_google_as', { e: esc(d.email) })}</span></div><button type="button" class="btn btn-ghost btn-sm switch-acct" data-action="switch-account">${ms('swap_horiz')}${t('a_switch')}</button>` : '';
      let body = '';
      if (d.step === 1) body = `<div class="stack"><header class="auth-head"><p class="su-lab">${t('su_l1')}</p><h1 class="h-screen">${t('a_create_title')}</h1><p class="muted small">${t('a_create_sub')}</p></header>${banner}
          <button class="btn btn-google btn-block" type="button" data-action="google">${GOOGLE}<span>${t('a_google')}</span></button><p class="small center muted">${t('su_google_only')}</p>
          <p class="small center muted">${t('a_have')} <a href="#" data-action="to-login" data-role="mother">${t('w_login')}</a></p></div>`;
      if (d.step === 2) body = `<form id="sq-form" class="stack" novalidate>${qhead(t('ql_name'), t('q_name'), t('q_name_sub'))}${banner}${gline}${field('f-sname', t('f_name'), 'text', 'given-name', 'person', d.name || '')}${nextBtn()}</form>`;
      if (d.step === 3) body = `<form id="sq-form" class="stack" novalidate>${back}${qhead(t('su_l2'), t('su_q_birth'))}${banner}
          <div class="field"><div id="birth-card" class="cal-picked" aria-live="polite"></div><div id="cal-birth" class="cal" role="group" aria-label="${t('f_birth')}"></div><input type="hidden" id="f-birth" value="${esc(d.birth || '')}">${err('e-birth')}</div>${nextBtn()}</form>`;
      if (d.step === 4) body = `<form id="sq-form" class="stack" novalidate>${back}${qhead(t('ql_preg'), t('q_treat'), t('q_treat_sub'))}${banner}${choices('treat', t('q_treat'), TREAT.map(([v, k]) => [v, t(k)]), d.treat)}${err('e-treat')}${nextBtn()}</form>`;
      if (d.step === 5) body = `<form id="sq-form" class="stack" novalidate>${back}${qhead(t('ql_hosp'), t('q_hosp'), t('q_hosp_sub'))}${banner}<div class="field"><label class="sr-only" for="f-hosp">${t('f_hosp')}</label><input id="f-hosp" class="input" value="${esc(d.hosp || '')}"></div>${nextBtn()}</form>`;
      if (d.step === 6) body = `<form id="sq-form" class="stack" novalidate>${back}${qhead(t('ql_mob'), t('q_mobile'))}${banner}
          <div class="field"><div class="input-icon phone">${ms('smartphone')}<span class="cc">+91</span><input id="f-mobile" class="input" inputmode="numeric" autocomplete="tel-national" maxlength="10" aria-label="${t('f_mobile')}" value="${esc(d.mobile || '')}"></div><span class="hint">${t('f_mobile_hint')}</span>${err('e-mobile')}</div>
          <label class="agree"><input type="checkbox" id="f-adult" ${d.adult ? 'checked' : ''}><span class="box" aria-hidden="true"></span><span>${t('c_adult')}</span></label>${err('e-adult')}${nextBtn()}</form>`;
      if (d.step === 7) body = `<form id="sq-form" class="stack" novalidate>${back}${qhead(t('su_l3'), t('s3_title'))}
          <div class="tile tile-row">${ms('inventory_2')}<div><b>${t('p1_t')}</b><p class="small muted">${t('p1')}</p></div></div>
          <div class="tile tile-row">${ms('lock')}<div><b>${t('p2_t')}</b><p class="small muted">${t('p2')}</p></div></div>
          <div class="tile tile-row">${ms('block')}<div><b>${t('p3_t')}</b><p class="small muted">${t('p3')} ${t('p4')}</p></div></div>
          <label class="agree"><input type="checkbox" id="f-consent"><span class="box" aria-hidden="true"></span><span>${t('c_consent')}</span></label>${err('e-consent')}
          <p class="small"><a href="#" data-action="page" data-page="page-privacy">${t('privacy')}</a><span class="sep" aria-hidden="true">·</span><a href="#" data-action="page" data-page="page-terms">${t('terms')}</a></p>${nextBtn(t('s3_btn'))}</form>`;
      if (d.step === 8) { const doc = null; body = `<div class="stack"><header class="auth-head"><span class="share-ic">${ms('local_hospital')}</span><p class="su-lab">${String(Math.min(pos, 7)).padStart(2, '0')} / ${t('su_l4')}</p><h1 class="h-screen">${t('share_title')}</h1></header>
          <p>${t('share_body', { d: esc(doc ? doc.name : 'Your care team'), c: esc(clinicName) })}</p>
          <div class="tile"><small>${t('share_sees')}</small><span>${ms('check')} ${t('share_s1')}</span><span>${ms('check')} ${t('share_s2')}</span><span>${ms('close')} ${t('share_not')}</span></div>
          <button class="btn btn-primary btn-block" data-action="share-clinic" data-yes="1">${t('share_yes')}</button>
          <button class="btn btn-ghost btn-block" data-action="share-clinic" data-yes="">${t('share_no')}</button></div>`; }
      return authShell(bar + body);
    } },

    /* ---- Mother: shared main screens (each version adds its own 'home') ---- */
    assistant: { title: () => t('as_title'), back: 'guide', html: () => `<h1 class="h-screen">${t('as_title')}</h1>
      <p class="muted">${t('as_intro')}</p>
      <div class="banner banner-info"><span class="icon">${ms('info')}</span><span>${t('as_note')}</span></div>
      <div id="as-log" class="as-log" role="log" aria-live="polite" aria-label="${t('as_title')}">${chatHtml()}</div>
      <div class="as-chips" id="as-chips">${['as_s1', 'as_s2', 'as_s3'].map(k => `<button type="button" class="chip" data-ask="${t(k)}">${t(k)}</button>`).join('')}</div>
      <form id="as-form" class="as-form" novalidate><label class="sr-only" for="f-ask">${t('as_ph')}</label><input id="f-ask" class="input" maxlength="500" autocomplete="off" placeholder="${t('as_ph')}"><button class="btn btn-primary" type="submit">${t('as_send')}</button></form>` },

    guide: { title: () => t('nav_guide'), main: 'guide', html: () => `<header class="auth-head"><p class="su-lab">${t('gd_lab')}</p><h1 class="h-screen">${t('g_h')}</h1></header>${guideHtml()}` },

    history: { title: () => t('nav_history'), main: 'history', html: () => {
      const m = M(), rs = [...(m.results || [])].sort((a, b) => a.testDate < b.testDate ? 1 : -1);
      return `<header class="auth-head"><p class="su-lab">${t('hist_lab')}</p><h1 class="h-screen">${t('hist_title')}</h1></header>
        <dl class="kv card"><dt>${t('name_lbl')}</dt><dd>${esc(m.name)}</dd><dt>${t('born')}</dt><dd>${fmt(parse(m.birthDate))}</dd><dt>${t('treated')}</dt><dd>${treatWord(m.treatment)}</dd></dl>
        ${rs.length ? `<div class="timeline">${rs.map(r => `<div class="timeline-item"><span class="dot" aria-hidden="true"></span><div class="card stack">
          <div class="row"><strong class="num">${fmt(parse(r.testDate))}</strong><span class="spacer"></span>${pill('done')}</div>
          <p>${t('doctor_said')}: <strong>${saidWord(r.doctorSaid)}</strong></p>
          ${r.fasting || r.twoHour ? `<p class="small muted">${t('fasting')} ${esc(r.fasting || '–')} · ${t('twoh')} ${esc(r.twoHour || '–')}</p>` : ''}
          ${r.note ? `<p class="small">${esc(r.note)}</p>` : ''}
          ${r.prescription ? `<p class="small rx-line">${ms('description')} ${t('prescription')}: <b>${esc(r.prescription)}</b></p>` : ''}
          ${r.addedBy ? `<span class="tag">${ms('stethoscope')}${t('added_by', { n: esc(r.addedBy) })}</span>` : ''}
          <p class="small muted">${t('next_test_line', { d: fmt(parse(r.nextTestDate)) })}</p></div></div>`).join('')}</div>`
          : `<div class="empty"><p>${t('hist_empty')}</p></div>`}
        <div class="banner banner-info"><span class="icon">${ms('info')}</span><span>${t('hist_note')}</span></div>`;
    } },

    plan: { title: () => t('plan_card'), back: 'home', html: () => {
      const m = M(), st = statusOf(m), lr = lastOf(m), first = addDays(parse(m.birthDate), 42), fr = resultsOf(m)[0], d = dayOf(m), t0 = today();
      const tiles = [[t('t_first'), fr ? t('st_done') : fmtShort(first), fr ? `${t('doctor_said')}: ${saidWord(fr.doctorSaid)}` : t('t_6w')], [t('t_then'), t('t_yearly'), t('t_asadv')], [t('t_next'), m.paused ? t('st_paused') : fmtShort(d), t('st_' + st)]];
      const vis = [];
      if (!m.paused) vis.push({ t: t('my_test'), d, sub: d < t0 ? t('vis_over') : m.plannedDate ? t('you_picked') : t('guideline_date'), tag: t('tag_lab'), btn: `<button class="btn btn-secondary btn-sm" data-go="pick">${m.plannedDate ? t('change_day') : t('pick_day')}</button>` });
      if (firstOf(m)) for (const w of [6, 10, 14]) { const x = addDays(parse(m.birthDate), w * 7); if (x >= t0) vis.push({ t: t('baby_vax_w', { w }), d: x, sub: t('at_clinic'), tag: t('tag_baby'), cls: 'tag-orange' }); }
      vis.sort((a, b) => a.d - b.d);
      const mon = dt => dt.toLocaleDateString(loc(), { month: 'short' });
      return `<header class="auth-head"><p class="su-lab">${t('pk_lab')}</p><h1 class="h-screen">${t('plan_title')}</h1><p class="muted small">${t('plan_sub')}</p></header>
        <article class="hm-hero"><header>${t('t_next')}${pill(st)}</header><div class="hm-body"><p class="hm-big"><span class="hm-word">${m.paused ? t('st_paused') : fmtShort(d)}</span></p><p class="hm-line muted">${t('st_' + st)}</p></div></article>
        <h2 class="hm-sec">${t('sched')}</h2>
        <ol class="tp-steps">${tiles.map(([l, v, sub]) => `<li><span class="tp-dot" aria-hidden="true"></span><div><small>${l}</small><b>${v}</b><span>${sub}</span></div></li>`).join('')}</ol>
        <div class="hm-row tp-advice"><span class="hm-ri" aria-hidden="true">${ms('stethoscope')}</span><span><b>${t('doctor_adv')}</b><small>${lr && lr.note ? esc(lr.note) : t('adv_none')}</small></span></div>
        <h2 class="hm-sec">${t('visits')}</h2>
        ${vis.length ? vis.map(x => `<article class="act-card tp-visit"><div class="tp-date" aria-hidden="true"><b>${x.d.getDate()}</b><small>${mon(x.d)}</small></div><div class="tp-body"><header><div><h3>${x.t}</h3><p class="small muted num">${fmtMid(x.d)}</p></div><span class="tag ${x.cls || ''}">${x.tag}</span></header><p class="small muted">${x.sub}</p>${x.btn || ''}</div></article>`).join('') : `<p class="muted small">${t('no_visits')}</p>`}
        <h2 class="hm-sec">${t('questions')}</h2>
        <section class="card stack"><form id="q-form" class="stack" novalidate><div class="field"><label for="f-q">${t('q_label')}</label><textarea id="f-q" class="input" placeholder="${t('q_ph')}">${esc(m.questions || '')}</textarea><span class="hint">${t('q_private')}</span></div><button class="btn btn-primary btn-block" type="submit">${t('q_save')}</button></form></section>`;
    } },

    // "Get ready" uses the Stitch Food Log layout: stat cards, a checklist, quick-add chips into a tray.
    prep: { title: () => t('prep_card'), html: () => {
      const m = M(), done = prepDone(m), bag = m.bag || [];
      return `<header class="auth-head"><p class="su-lab">${t('test_day')}</p><h1 class="h-screen">${t('prep_title')}</h1><p class="muted small">${t('prep_sub')}</p></header>
        <article class="hm-hero"><header>${t('prep_ready')}<span class="num" id="prep-count">${done.length} / ${PREP.length}</span></header><div class="hm-body"><div class="pg" aria-hidden="true"><i id="prep-bar" style="width:${Math.round(done.length / PREP.length * 100)}%"></i></div>
          <p class="hm-line"><b>${t('test_day')}:</b> ${dayOf(m) < today() ? t('now') : fmtShort(dayOf(m))}</p><p class="hm-line muted">${m.plannedDate ? t('you_picked') : t('guideline_date')}</p></div></article>
        <h2 class="hm-sec">${t('checklist')}</h2>
        <section class="stack">
          <ul class="checks">${PREP.map((k, i) => `<li><label><input type="checkbox" data-prep="${i}" ${done.includes(i) ? 'checked' : ''}><span>${t(k)}</span></label>${k === 'k3' ? waShareBtn('btn btn-ghost btn-sm wa-inline') : ''}</li>`).join('')}</ul></section>
        <h2 class="hm-sec">${t('bag')} <span class="small muted">· ${t('items_n', { n: bag.length })}</span></h2>
        <section class="stack">
          <div class="field"><span class="label-text">${t('quick')}</span><div class="chips">${['b1', 'b2', 'b3', 'b4', 'b5', 'b6'].map(k => `<button type="button" class="chip" data-action="bag-add" data-item="${k}">${ms('add')}${t(k)}</button>`).join('')}</div></div>
          <div class="field"><label for="f-other">${t('other')}</label><div class="row-input"><input id="f-other" class="input" placeholder="${t('other_ph')}"><button type="button" class="btn btn-secondary" data-action="bag-custom">${t('add')}</button></div></div>
          <div class="tray" aria-live="polite">${bag.length ? bag.map((x, i) => `<div class="tray-item"><span>${/^b\d$/.test(x) ? t(x) : esc(x)}</span><button type="button" class="icon-btn" data-action="bag-rm" data-i="${i}" aria-label="${t('remove')}">${ms('close')}</button></div>`).join('') : `<p class="small muted">${t('bag_empty')}</p>`}</div></section>
        <button class="btn btn-primary btn-block" data-action="prep-next">${t('a_next')}</button>`;
    } },

    pick: { title: () => t('pick_day'), back: 'home', html: () => {
      const m = M(), due = dueOf(m), nv = vaxOf(m), t0 = today();
      const sug = m.plannedDate && parse(m.plannedDate) >= t0 ? m.plannedDate : '';   // nothing is chosen for her; the calendar still marks the guideline day
      const quick = [[1, 'pk_tomorrow'], [3, 'pk_3d'], [7, 'pk_7d'], [14, 'pk_14d']].map(([n, k]) => [iso(addDays(t0, n)), t(k) + ' · ' + fmtShort(addDays(t0, n))]);
      if (due >= t0 && due <= addYears(t0, 1)) quick.push([iso(due), t('pk_guideline') + ' · ' + fmtShort(due)]);
      return `<form id="pick-form" class="stack" novalidate><header class="auth-head"><p class="su-lab">${t('pk_lab')}</p><h1 class="h-screen">${t('pick_title')}</h1></header>
        ${nv ? `<div class="banner banner-helper"><span class="icon">${ms('vaccines')}</span><span>${t('vax_banner', { w: nv.weeks, d: fmt(nv.date) })}<br><button type="button" class="btn btn-secondary btn-sm vax-pick" id="pick-vax" data-day="${iso(nv.date)}">${t('pick_vax', { d: fmtShort(nv.date) })}</button></span></div>` : ''}
        <div class="field"><span class="label-text">${t('pk_q')}</span><div class="su-chips" role="group" aria-label="${t('pk_q')}">${quick.map(([d, l]) => `<button type="button" class="chip su-chip" data-action="pick-day" data-day="${d}">${l}</button>`).join('')}</div></div>
        <div id="pick-card" class="cal-picked" aria-live="polite">${sug ? '' : pickEmpty()}</div><details class="su-more"><summary>${t('su_other')}</summary><div id="cal-pick" class="cal" role="group" aria-label="${t('your_day')}"></div></details>
        <input type="hidden" id="f-plan" value="${sug}"><p class="hint">${t('morning_hint')}</p>${err('e-plan')}
        <button class="btn btn-primary btn-block" type="submit" id="plan-save">${t('save_day')}</button></form>
        ${m.plannedDate ? `<section class="card stack">${secHead(t('next_steps'), '', secIcon('task_alt'))}<button class="btn btn-secondary" data-action="add-cal">${ms('event')}${t('add_cal')}</button>${waShareBtn('btn btn-secondary')}<a class="btn btn-ghost" href="${MAPS}" target="_blank" rel="noopener">${t('labs')}</a></section>` : ''}`;
    } },

    result: { title: () => t('add_result'), back: 'home', html: () => resultForm(false) },

    settings: { title: () => t('settings'), back: 'home', html: () => {
      const m = M(), a = acct(), c = m.clinic ? { name: m.clinic } : null;
      return `<header class="auth-head"><p class="su-lab">${t('set_lab')}</p><h1 class="h-screen">${t('settings')}</h1></header>
        <h2 class="hm-sec">${t('set_account')}</h2><div class="list">
          <button class="list-row" data-go="edit">${ms('edit')}<span>${t('s_edit')}</span><span class="chev" aria-hidden="true">›</span></button></div>
        <section class="card stack">${secHead(t('s_clinic'), '', secIcon('local_hospital'))}
          ${c ? `<p><b>${t('s_clinic_on', { c: esc(c.name) })}</b><br><span class="small muted">${t('s_clinic_sees')}</span></p><button class="btn btn-danger btn-sm" data-action="stop-share">${t('s_stop')}</button>`
              : `<p class="small muted">${t('s_none')}</p><form id="link-form" class="row-input" novalidate><input id="f-code" class="input" placeholder="ABC-1234" aria-label="${t('s_code_label')}" autocapitalize="characters"><button class="btn btn-secondary" type="submit">${t('s_link')}</button></form>${err('e-code')}`}</section>
        <div class="field"><span class="label-text">${t('lang_label')}</span>${langSelect()}</div>
        <p class="small muted">${t('s_logged', { e: esc(a.email) })}</p>
        <button class="btn btn-secondary" data-action="signout">${t('s_logout')}</button>
        <button class="btn btn-danger" data-action="delete">${t('s_delete')}</button>
        <p class="small muted"><a href="#" data-action="page" data-page="page-privacy">${t('privacy')}</a><span class="sep" aria-hidden="true">·</span><a href="#" data-action="page" data-page="page-terms">${t('terms')}</a></p>`;
    } },

    edit: { title: () => t('edit_title'), back: 'settings', html: () => { const m = M(); return `<form id="edit-form" class="stack" novalidate>
        <header class="auth-head"><p class="su-lab">${t('set_account')}</p><h1 class="h-screen">${t('edit_title')}</h1></header>
        ${field('f-ename', t('f_name'), 'text', 'given-name', 'person', m.name)}
        <div class="field"><label for="f-emobile">${t('f_mobile')}</label><div class="input-icon phone">${ms('smartphone')}<span class="cc">+91</span><input id="f-emobile" class="input" inputmode="numeric" maxlength="10" value="${esc(m.mobile)}"></div>${err('e-emobile')}</div>
        <div class="field"><span class="label-text">${t('f_birth')}</span><div id="ebirth-card" class="cal-picked"></div><div id="cal-ebirth" class="cal"></div><input type="hidden" id="f-ebirth" value="${m.birthDate}">${err('e-ebirth')}</div>
        ${choices('etreat', t('f_treat'), TREAT.map(([v, k]) => [v, t(k)]), m.treatment)}
        <button class="btn btn-primary btn-block" type="submit">${t('save')}</button></form>`; } },

    pregnant: { title: () => t('s_pregnant'), back: 'settings', html: () => M().paused ? `<form id="restart-form" class="stack" novalidate><h1 class="h-screen">${t('restart_title')}</h1><p class="muted">${t('restart_body')}</p>
        <div class="field"><span class="label-text">${t('new_birth')}</span><div id="nbirth-card" class="cal-picked"></div><div id="cal-nbirth" class="cal"></div><input type="hidden" id="f-nbirth" value="">${err('e-nbirth')}</div>
        <button class="btn btn-primary btn-block" type="submit">${t('restart')}</button></form>`
      : `<h1 class="h-screen">${t('preg_title')}</h1><p class="muted">${t('preg_body')}</p><button class="btn btn-primary btn-block" data-action="pause">${t('preg_btn')}</button>` },

    'page-privacy': { title: () => t('priv_page'), back: () => S.lastRoute || 'welcome', html: () => `<h1 class="h-screen">${t('priv_page')}</h1>
        <div class="card stack"><p><b>${t('p1_t')}:</b> ${t('p1')}</p><p><b>${t('p2_t')}:</b> ${t('p2')}</p><p><b>${t('p3_t')}:</b> ${t('p3')}</p><p>${t('p4')}</p></div>` },
    'page-terms': { title: () => t('terms_page'), back: () => S.lastRoute || 'welcome', html: () => `<h1 class="h-screen">${t('terms_page')}</h1><div class="card"><p>${t('terms_body')}</p></div>` },

    /* ---- Care team (English only, decision Q19) ---- */
    'c-signup': { bare: true, html: () => authShell(`<form id="cs-form" class="stack" novalidate>
        <header class="auth-head"><h1 class="h-screen">Create a care team account</h1><p class="muted small">For doctors, nurses and counsellors who follow up mothers after sugar in pregnancy.</p></header>
        ${field('f-cname', 'Full name', 'text', 'name', 'person')}${field('f-cemail', 'Work email', 'email', 'email', 'mail')}${field('f-cclinic', 'Clinic or hospital', 'text', 'organization', 'local_hospital')}
        ${choices('crole', 'Your role', [['Doctor', 'Doctor'], ['Nurse', 'Nurse'], ['Counsellor', 'Counsellor']], 'Doctor')}
        ${field('f-creg', 'Registration number', 'text', 'off', 'badge', '', 'Your medical or nursing council number. Counsellors can leave it empty.')}
        ${field('f-cpw', 'Password', 'password', 'new-password', 'lock', '', 'At least 8 characters.')}
        <button class="btn btn-primary btn-block" type="submit">Create care team account</button>
        <p class="small center muted">Already have an account? <a href="#" data-action="to-login" data-role="clinician">Log in</a></p></form>`) },

    'c-home': { title: 'NextCheck Care Team', clin: true, html: () => {
      const a = acct(), c = { name: a.clinicName }, all = cohort().map(x => ({ ...x, st: statusOf(x) })), fl = S.cFilter || 'all', q = (S.cQuery || '').toLowerCase();
      const n = s => all.filter(x => x.st === s).length;
      const list = all.filter(x => (fl === 'all' || x.st === fl) && (!q || (x.name + ' ' + x.treatment).toLowerCase().includes(q)));
      return `<div class="page-head"><h1 class="h-screen">Mothers</h1><p class="muted">${esc(c?.name || '')} · clinic code <b class="num">${esc(a.clinic)}</b></p><p class="small muted">${esc(a.name)} · ${esc(a.staffRole || '')}${a.regNo ? ' · Reg. ' + esc(a.regNo) : ''}</p></div>
        ${a.verified ? '' : `<div class="banner banner-note" role="status"><span class="icon">${ms('hourglass_top')}</span><span><b>Verification pending.</b> We check your registration number before you can see mothers or make QR codes. This usually takes a working day.</span></div>`}
        ${a.verified ? `<button class="btn btn-primary btn-block" data-go="c-qr">${ms('qr_code_2')}New discharge QR</button>` : ''}
        ${n('overdue') ? `<div class="banner banner-error" role="alert"><span class="icon">${ms('priority_high')}</span><span>${n('overdue') === 1 ? '1 mother is' : n('overdue') + ' mothers are'} past their follow-up test date.</span><button class="btn btn-sm btn-error" data-action="c-filter" data-f="overdue">Show</button></div>` : ''}
        <div class="kpis"><div class="kpi"><small>Mothers</small><b class="num">${all.length}</b></div><div class="kpi"><small>Due now</small><b class="num">${n('due')}</b></div><div class="kpi"><small>Overdue</small><b class="num">${n('overdue')}</b></div></div>
        <section class="card stack">
          <div class="input-icon">${ms('search')}<input id="c-search" class="input" type="search" placeholder="Search by name or treatment" value="${esc(S.cQuery || '')}" aria-label="Search mothers"></div>
          <div class="chips" role="group" aria-label="Filter mothers">${[['all', 'All', all.length], ['due', 'Due now', n('due')], ['overdue', 'Overdue', n('overdue')], ['upcoming', 'Upcoming', n('upcoming')]].map(([k, l, cnt]) => `<button type="button" class="chip" aria-pressed="${fl === k}" data-action="c-filter" data-f="${k}">${l} (${cnt})</button>`).join('')}</div>
          <div class="tlist">${list.length ? list.map(x => `<button class="trow" data-action="c-open" data-id="${esc(x.id)}"><span class="who"><b>${esc(x.name)}</b><small>Baby ${babyAgeEn(x.birthDate)} · ${esc(x.treatment)}</small><small class="num">Next test ${fmtEn(dayOf(x))}</small></span>${cpill(x.st)}</button>`).join('') : '<p class="muted small">No mothers match.</p>'}</div>
        </section>
        <p class="small muted center">Mothers appear here once they link with your QR or clinic code and say yes to sharing.</p>`;
    } },

    'c-record': { title: "Mother's record", back: 'c-home', clin: true, html: () => {
      const x = findMother(S.cSel); if (!x) return '<p>Not found.</p>';
      const st = statusOf(x), last = lastOf(x), rs = [...(x.results || [])].sort((a, b) => a.testDate < b.testDate ? 1 : -1), notes = S.notes[x.id] || [];
      return `<div class="page-head"><h1 class="h-screen">${esc(x.name)}</h1><p class="muted">Baby born ${fmtEn(parse(x.birthDate))} · ${esc(x.treatment)}${x.real && x.mobile ? ' · +91 ' + esc(x.mobile) : ''}</p>${cpill(st)}</div>
        ${x.real ? '' : '<div class="banner banner-note"><span class="icon">' + ms('info') + '</span><span>Example record. Adding results and notes works for real linked mothers.</span></div>'}
        <div class="st-stats">${stat('Next sugar test', fmtEn(dayOf(x)), firstOf(x) ? 'First test · 6 weeks after birth' : 'Yearly test')}${stat('Tests done', resultsOf(x).length, 'Since the birth')}${stat('Last result', last ? esc(last.doctorSaid) : 'None', last ? 'Doctor said · ' + fmtEn(parse(last.testDate)) : 'No test yet')}</div>
        ${x.real ? `<button class="btn btn-primary btn-block" data-go="c-result">${ms('add')}Add a result</button>` : ''}
        <section class="card stack">${secHead('Test history', '', secIcon('history'))}
          ${rs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Doctor said</th><th>Fasting</th><th>2-hour</th><th>Added by</th></tr></thead><tbody>${rs.map(r => `<tr><td class="num">${fmtEn(parse(r.testDate))}</td><td>${esc(r.doctorSaid)}</td><td class="num">${esc(r.fasting || '–')}</td><td class="num">${esc(r.twoHour || '–')}</td><td>${esc(r.addedBy || 'Mother')}</td></tr>`).join('')}</tbody></table></div><p class="small muted">mg/dL, as written on the report. Never coloured or graded.</p>` : '<p class="muted small">No tests recorded yet.</p>'}</section>
        <section class="card stack">${secHead('Care notes', '', secIcon('edit_note'))}
          ${notes.length ? notes.slice().reverse().map(nn => `<article class="act-card"><p>${esc(nn.text)}</p><p class="small muted">${esc(nn.by)} · ${fmtEn(parse(nn.at))}</p></article>`).join('') : '<p class="muted small">No notes yet.</p>'}
          ${x.real ? `<form id="cnote-form" class="stack" novalidate><div class="field"><label for="f-cnote">Add a care note</label><textarea id="f-cnote" class="input" placeholder="For example: called, test booked at the 10-week vaccine visit"></textarea><span class="hint">Saved under your name. The mother does not see care notes.</span>${err('e-cnote')}</div><div class="row"><button class="btn btn-primary" type="submit">Save note</button></div></form>` : ''}</section>`;
    } },

    'c-result': { title: 'Add a result', back: 'c-record', clin: true, html: () => resultForm(true) },

    'c-qr': { title: 'New discharge QR', back: 'c-home', clin: true, html: () => {
      const open = S.qrs;
      return `<form id="qr-form" class="stack" novalidate><h1 class="h-screen">New discharge QR</h1><p class="muted">Fill this in at discharge. The mother scans the code, signs up with these details filled in, and is asked whether to share with your clinic.</p>
        ${field('f-qname', "Mother's first name", 'text', 'off', 'person')}
        <div class="field"><span class="label-text">Baby's birth date</span><div id="qbirth-card" class="cal-picked"></div><div id="cal-qbirth" class="cal"></div><input type="hidden" id="f-qbirth" value="">${err('e-qbirth')}</div>
        ${choices('qtreat', 'How was her sugar managed in pregnancy?', TREAT.map(([v]) => [v, v]), '')}${err('e-qtreat')}
        <button class="btn btn-primary btn-block" type="submit">Make QR code</button></form>
        ${qrList(open)}`;
    } },

    'c-qr-show': { title: 'Discharge QR', back: 'c-home', clin: true, html: () => {
      const q = S.qrs.find(x => x.id === S.qrSel); if (!q) return '<p>Not found.</p>';
      const link = `${location.origin}${location.pathname}?qr=${q.id}`;
      return `<div class="qr-box">${(window.NCQR && window.NCQR(link)) || `<div class="qr-wait" role="status">${window.NCQR && window.NCQR.failed() ? 'Could not load the QR picture. Use the code below.' : 'Making the QR code…'}</div>`}<p class="num code-big">${q.id}</p><p><b>For ${esc(q.name)}</b> · baby born ${fmtEn(parse(q.birthDate))} · ${esc(q.treatment)}</p><p class="small muted">Works once · expires ${fmtEn(parse(q.expires))} · ${esc(acct().clinicName || '')}</p></div>
        <p class="small muted center">She scans this with her phone camera, or opens NextCheck and types the code under "I have a QR code from the hospital".</p>
        <button class="btn btn-secondary btn-block" data-action="copy-link" data-link="${esc(link)}">${ms('link')}Copy sign-up link</button>
        <button class="btn btn-secondary btn-block" data-action="c-print">Print</button>
        <button class="btn btn-ghost btn-block" data-go="c-home">Done</button>`;
    } },

    'c-settings': { title: 'Care team settings', back: 'c-home', clin: true, html: () => {
      const a = acct(), c = { name: a.clinicName }, open = S.qrs;
      return `<section class="card stack">${secHead('Clinic code', esc(c?.name || ''), secIcon('local_hospital'))}<p class="num code-big">${esc(a.clinic)}</p><p class="small muted">Mothers who signed up themselves enter this code in Settings → My clinic to link with you.</p></section>
        ${qrList(open)}
        <section class="card stack">${secHead('Your account', '', secIcon('badge'))}<p>${esc(a.name)}<br><span class="small muted">${esc(a.staffRole || '')}${a.regNo ? ' · Reg. ' + esc(a.regNo) : ''} · ${esc(a.email)}</span></p></section>
        <button class="btn btn-secondary" data-action="signout">Log out</button>`;
    } }
  };
  const babyAgeEn = b => { const d = diffDays(parse(b), today()); return d < 14 ? `${d} days` : d < 112 ? `${Math.floor(d / 7)} weeks` : `${Math.floor(d / 30.4)} months`; };
  const qrList = open => `<section class="card stack">${secHead('Unused QR codes', 'Each works once and expires after 30 days', secIcon('qr_code_2'))}
      ${open.length ? open.map(q => `<article class="act-card"><header><div><h3>${esc(q.name)}</h3><p class="small muted num">${q.id} · expires ${fmtEn(parse(q.expires))}</p></div><span class="tag">Unused</span></header><div class="row"><button class="btn btn-secondary btn-sm" data-action="qr-show" data-id="${q.id}">Show</button><button class="btn btn-ghost btn-sm" data-action="qr-cancel" data-id="${q.id}">Cancel</button></div></article>`).join('') : '<p class="muted small">None right now.</p>'}</section>`;

  // Add a result: the mother's form (Hindi or English) and the doctor's form (English), same fields.
  function resultForm(doc) {
    const L = (k, en) => doc ? en : t(k);
    if (!doc) {   // mother: a questionnaire, one question per screen (all fields live in one form; only one screen shows at a time)
      const hd = (n, label, title, sub) => `<header class="auth-head"><p class="su-lab">0${n} / ${label}</p><h1 class="h-screen">${title}</h1>${sub ? `<p class="muted small">${sub}</p>` : ''}</header>`;
      const nx = `<button type="button" class="btn btn-primary btn-block" data-action="rq-next">${t('a_next')}</button>`;
      return `<form id="res-form" class="stack rq-form" data-step="1" novalidate>
        <div class="steps-bar" id="rq-bar" aria-label="${t('a_step', { n: 1, m: 5 })}">${Array.from({ length: 5 }, (_, i) => `<i class="${i < 1 ? 'on' : ''}"></i>`).join('')}<span>${t('a_step', { n: 1, m: 5 })}</span></div>
        <button type="button" class="link-back" data-action="rq-back" id="rq-back" hidden>${ms('arrow_back')}${t('a_back')}</button>
        <section class="rq stack" data-q="1">${hd(1, t('rq_l1'), t('rq_q1'))}<div class="field"><button type="button" class="cal-picked date-toggle" id="t-tdate" aria-expanded="false"></button><div id="cal-tdate" class="cal" hidden></div><input type="hidden" id="f-tdate" value="${iso(today())}">${err('e-tdate')}</div>${nx}</section>
        <section class="rq stack" data-q="2" hidden>${hd(2, t('rq_l2'), t('res_title'))}<fieldset class="choices answer-grid"><legend class="sr-only">${t('said_label')}</legend>${SAID.map(([v, k, sh]) => `<label class="choice"><input type="radio" name="said" value="${v}"><span><i class="ms" aria-hidden="true">${sh}</i>${t(k)}</span></label>`).join('')}</fieldset>${err('e-said')}${nx}</section>
        <section class="rq stack" data-q="3" hidden>${hd(3, t('rq_l3'), t('rq_q3'), t('rq_s3'))}
          <div class="rq-nums"><div class="field"><label for="f-fast">${t('fasting')}</label><input id="f-fast" class="input" inputmode="numeric" placeholder="92"></div><div class="field"><label for="f-2h">${t('twoh')}</label><input id="f-2h" class="input" inputmode="numeric" placeholder="128"></div></div>${err('e-vals')}<p class="hint">${t('nums_hint')}</p>
          <div class="field"><label class="cal-picked date-toggle rx-card" for="f-rx"><span class="ic empty" id="rx-ic" aria-hidden="true">${ms('description')}</span><span><small>${t('rx')}</small><b id="rx-name">${t('rx_up')}</b></span><span class="chg" id="rx-chg">${t('upload')}</span></label><input type="file" id="f-rx" class="rx-input" accept="image/*,application/pdf"></div>${nx}</section>
        <section class="rq stack" data-q="4" hidden>${hd(4, t('rq_l4'), t('rq_q4'))}<div class="field"><button type="button" class="cal-picked date-toggle" id="t-next" aria-expanded="false"></button><div id="cal-next" class="cal" hidden></div><input type="hidden" id="f-next" value=""><span class="hint" id="h-next">${t('next_hint_0')}</span>${err('e-next')}</div>${nx}</section>
        <section class="rq stack" data-q="5" hidden>${hd(5, t('rq_l5'), t('rq_q5'))}<div class="field"><label class="sr-only" for="f-note">${t('advice')}</label><textarea id="f-note" class="input" placeholder="${t('advice_ph')}"></textarea></div><button class="btn btn-primary btn-block" type="submit">${t('save_result')}</button></section></form>`;
    }
    return `<form id="res-form" class="stack" novalidate><h1 class="h-screen">${L('res_title', doc ? `Add a result for ${esc(findMother(S.cSel)?.name || '')}` : '')}</h1>
      <div class="field"><button type="button" class="cal-picked date-toggle" id="t-tdate" aria-expanded="false"></button><div id="cal-tdate" class="cal" hidden></div><input type="hidden" id="f-tdate" value="${iso(today())}">${err('e-tdate')}</div>
      ${doc ? '' : `<div class="field"><label class="cal-picked date-toggle rx-card" for="f-rx"><span class="ic empty" id="rx-ic" aria-hidden="true">${ms('description')}</span><span><small>${t('rx')}</small><b id="rx-name">${t('rx_up')}</b></span><span class="chg" id="rx-chg">${t('upload')}</span></label><input type="file" id="f-rx" class="rx-input" accept="image/*,application/pdf"></div>`}
      <fieldset class="choices answer-grid"><legend>${L('said_label', 'The doctor said her sugar is…')}</legend>${SAID.map(([v, k, sh]) => `<label class="choice"><input type="radio" name="said" value="${v}"><span><i class="ms" aria-hidden="true">${sh}</i>${doc ? v : t(k)}</span></label>`).join('')}</fieldset>${err('e-said')}
      <details class="card"><summary style="cursor:pointer;font-weight:600">${L('nums', 'Add the numbers from the report (optional)')}</summary><div class="stack" style="margin-top:12px">
        <div class="field"><label for="f-fast">${L('fasting', 'Fasting value (mg/dL)')}</label><input id="f-fast" class="input" inputmode="numeric"></div>
        <div class="field"><label for="f-2h">${L('twoh', '2-hour value (mg/dL)')}</label><input id="f-2h" class="input" inputmode="numeric"></div>${err('e-vals')}
        <p class="hint">${L('nums_hint', 'Saved as typed. NextCheck does not interpret them.')}</p></div></details>
      <div class="field"><label for="f-note">${L('advice', "Doctor's advice (optional)")}</label><textarea id="f-note" class="input" placeholder="${L('advice_ph', 'For example: repeat in one year, walk 30 minutes a day')}"></textarea></div>
      <div class="field"><button type="button" class="cal-picked date-toggle" id="t-next" aria-expanded="false"></button><div id="cal-next" class="cal" hidden></div><input type="hidden" id="f-next" value=""><span class="hint" id="h-next">${L('next_hint_0', 'For a normal result, the guideline says one year later.')}</span>${err('e-next')}</div>
      <button class="btn btn-primary btn-block" type="submit">${L('save_result', 'Save result')}</button></form>`;
  }

  /* ---------- Render ---------- */
  const screen = r => (SHELL.screens && SHELL.screens[r]) || screens[r];
  const homeFor = () => !S.cur ? 'welcome' : (acct()?.role === 'clinician' ? 'c-home' : 'home');
  function go(r) { route = r; render(); window.scrollTo(0, 0); const v = document.getElementById('view'); if (v) v.focus({ preventScroll: true }); }
  function render() {
    if (!screen(route)) route = homeFor();
    if (route.startsWith('c-') && window.NCQR && window.NCQR.load) window.NCQR.load();   // care team only: fetch the QR library in the background
    const sc = screen(route), top = document.getElementById('topbar');
    document.documentElement.lang = S.lang;
    const title = typeof sc.title === 'function' ? sc.title() : (sc.title || '');
    let back = typeof sc.back === 'function' ? sc.back() : sc.back;
    if (sc.main && SHELL.isRoot && SHELL.isRoot(sc.main)) back = '';
    else if (sc.main && !back) back = 'home';
    top.hidden = !!sc.bare;
    top.innerHTML = `${back ? `<button class="icon-btn" data-go="${back}" aria-label="${sc.clin ? 'Back' : t('a_back')}">${ms('arrow_back')}</button>` : ''}<span class="title">${title}</span>
      ${sc.clin ? `<span class="top-right">${route === 'c-home' ? `<button class="icon-btn" data-go="c-settings" aria-label="Care team settings">${ms('settings')}</button>` : ''}<button class="icon-btn" data-action="signout" aria-label="Log out">${ms('logout')}</button></span>` : (SHELL.topRight ? `<span class="top-right">${SHELL.topRight(route)}</span>` : '')}`;
    const view = document.getElementById('view');
    try { view.innerHTML = sc.html(); } catch (e) { DB.log(e, { action: 'render', screen: route }); view.innerHTML = `<div class="banner banner-error" role="alert"><span class="icon">${ms('error')}</span><span>${t('e_load')}</span></div>`; }
    const sub = document.getElementById('subnav'); const subHtml = (!sc.clin && SHELL.subnav) ? SHELL.subnav(route) : ''; sub.innerHTML = subHtml; sub.hidden = !subHtml;
    const nav = document.getElementById('bottomnav'); const navHtml = (!sc.clin && SHELL.bottomnav) ? SHELL.bottomnav(route) : ''; nav.innerHTML = navHtml; nav.hidden = !navHtml;
    document.body.dataset.route = route;
    updateFab(sc);
    bind(view);
    if (SHELL.bind) SHELL.bind(view, route);
  }

  /* ---------- Wiring for each screen ---------- */
  // Landing page: sections ease in as they scroll into view. Skipped when the browser cannot watch scrolling or the person asked for less motion,
  // so nothing is ever left hidden.
  function landingMotion(v) {
    if (!('IntersectionObserver' in window)) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: '0px 0px -30px 0px' });
    v.querySelectorAll('.lp-sec h2, .lp-why p, .lp-art2, .lp-banner-sub, .lp-banner, .lp-steps li, .lp-feat, .lp-split > div, .lp-end .lp-in > *').forEach(el => {
      el.classList.add('lp-reveal'); el.style.setProperty('--i', [...el.parentNode.children].indexOf(el) % 3); io.observe(el);
    });
  }
  function bind(v) {
    const f = id => v.querySelector('#' + id);
    if (route === 'welcome') landingMotion(v);
    v.querySelectorAll('select[data-lang]').forEach(s => s.onchange = () => { S.lang = s.value; save(); render(); });
    document.querySelectorAll('#topbar select[data-lang]').forEach(s => s.onchange = () => { S.lang = s.value; save(); render(); });

    if (f('forgot-form')) f('forgot-form').onsubmit = async e => {
      e.preventDefault(); showErr('e-femail', ''); const clin = S.authRole === 'clinician', email = f('f-femail').value.trim().toLowerCase(); forgotEmail = email;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showErr('e-femail', clin ? 'Enter a valid email.' : t('e_email'));
      busy(true); let r; try { r = await DB.resetPw(email); } catch (x) { r = { error: { message: 'failed' } }; } finally { busy(false); }
      if (r.error) return showErr('e-femail', r.error.message === 'rate' ? t('e_rate_reset') : t('e_reset'));
      forgotSent = email; render();
    };
    if (f('login-form')) f('login-form').onsubmit = async e => {
      e.preventDefault(); showErr('e-login', '');
      const email = f('f-lemail').value.trim().toLowerCase(), pw = f('f-lpw').value, clin = S.authRole === 'clinician';
      const bad = () => showErr('e-login', clin ? "That email and password don't match a care team account." : t('e_login'));
      if (!email || !pw) return bad();
      busy(true); loginBusy = true;
      try {
        const r = await DB.signInPw(email, pw);
        if (r.error) return /confirm/i.test(r.error.message) ? showErr('e-login', t('e_confirm')) : bad();
        const res = await DB.load();
        if (res.kind === 'new') return finishNewUser(r.data.user);
        if ((res.kind === 'clinician') !== clin) { await DB.signOut(); return bad(); }
        apply(res); go(clin ? 'c-home' : 'home'); toast(clin ? `Welcome back, ${res.acct.name}.` : t('welcome_back', { n: esc(res.acct.name) }));
      } catch (err) { toast(loadErr(err)); } finally { busy(false); loginBusy = false; }
    };
    if (f('as-form')) {
      f('as-form').onsubmit = e => { e.preventDefault(); const i = f('f-ask'), v = i.value; i.value = ''; sendAsk(v); };
      view.querySelectorAll('[data-ask]').forEach(b => { b.onclick = () => sendAsk(b.dataset.ask); });
      paintChat();
    }
    if (f('qrcode-form')) f('qrcode-form').onsubmit = e => { e.preventDefault(); openQr(f('f-qrcode').value); };

    if (f('cal-birth')) birthCal = birthCalendar(v, 'cal-birth', 'f-birth', 'birth-card', t('f_birth'), sel => t('first_test', { d: fmt(addDays(sel, 42)) }));
    if (f('sq-form')) f('sq-form').onsubmit = e => {      // the sign-up questionnaire: one question per screen
      e.preventDefault(); const d = S.draft, n = d.step, next = () => { d.step = n + 1; save(); render(); };
      if (n === 2) { showErr('e-sname', ''); const name = f('f-sname').value.trim(); if (!name) return showErr('e-sname', t('e_name')); d.name = name; return next(); }
      if (n === 3) { showErr('e-birth', ''); const b = f('f-birth').value; if (!b) return showErr('e-birth', t('e_birth')); d.birth = b; return next(); }
      if (n === 4) { showErr('e-treat', ''); const tr = (v.querySelector('input[name=treat]:checked') || {}).value; if (!tr) return showErr('e-treat', t('e_treat')); d.treat = tr; return next(); }
      if (n === 5) { d.hosp = f('f-hosp').value.trim(); return next(); }
      if (n === 6) { showErr('e-mobile', ''); showErr('e-adult', ''); const mobile = f('f-mobile').value.replace(/\D/g, ''); let ok = true;
        if (!/^[6-9]\d{9}$/.test(mobile)) ok = showErr('e-mobile', t('e_mobile')); if (!f('f-adult').checked) ok = showErr('e-adult', t('e_adult')); if (!ok) return; d.mobile = mobile; d.adult = true; return next(); }
      if (n === 7) { showErr('e-consent', ''); if (!f('f-consent').checked) return showErr('e-consent', t('e_consent')); if (d.qrCode) return next(); finishSignup(); }
    };

    if (f('q-form')) f('q-form').onsubmit = e => { e.preventDefault(); M().questions = f('f-q').value.trim(); save(); toast(t('q_saved')); };
    v.querySelectorAll('[data-prep]').forEach(cb => cb.onchange = () => {
      const m = M(), k = iso(dayOf(m)); m.prep = m.prep || {};
      m.prep[k] = [...v.querySelectorAll('[data-prep]:checked')].map(x => Number(x.dataset.prep)); save();
      if (f('prep-count')) f('prep-count').textContent = `${m.prep[k].length} / ${PREP.length}`;
      if (f('prep-bar')) f('prep-bar').style.width = Math.round(m.prep[k].length / PREP.length * 100) + '%';
    });
    if (f('f-other')) f('f-other').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); v.querySelector('[data-action="bag-custom"]').click(); } };

    if (f('cal-pick')) {
      const m = M(), t0 = today(), saveBtn = f('plan-save'), nv = vaxOf(m), due = dueOf(m);
      const cal = calendar(f('cal-pick'), f('f-plan'), { min: t0, max: addYears(t0, 1), sug: due >= t0 ? iso(due) : '', vax: nv ? iso(nv.date) : '', pickLabel: t('your_day'),
        onPick: sel => { f('pick-card').innerHTML = sel ? `<span class="ic" aria-hidden="true">${sel.getDate()}</span><span><small>${t('your_day')}</small><b>${fmtLong(sel)}</b></span>` : pickEmpty(); saveBtn.textContent = sel ? t('save_d', { d: fmtShort(sel) }) : t('save_day'); } });
      pickCal = cal;
      if (f('pick-vax')) f('pick-vax').onclick = () => { cal.set(f('pick-vax').dataset.day); toast(t('picked_vax')); };
      f('pick-form').onsubmit = e => { e.preventDefault(); const d = f('f-plan').value; if (!d) return showErr('e-plan', t('e_plan')); M().plannedDate = d; save(); render(); toast(t('planned_for', { d: fmt(parse(d)) })); };
    }

    if (f('res-form')) {
      const doc = route === 'c-result', m = doc ? findMother(S.cSel) : M(), t0 = today(), next = f('f-next'), tdate = f('f-tdate');
      const L = (k, en) => doc ? en : t(k);
      let nextCal;
      const suggest = () => { const said = (v.querySelector('input[name=said]:checked') || {}).value;
        if (said === 'Normal' && tdate.value) { nextCal.set(iso(addYears(parse(tdate.value), 1))); f('h-next').textContent = L('next_hint_n', 'One year later, as the guideline says. Change it if the doctor gave another date.'); }
        else if (said) { nextCal.set(''); f('h-next').textContent = L('next_hint_o', 'Add the date the doctor gave.'); } };
      dateCard(v, 't-tdate', 'cal-tdate', tdate, L('test_date', 'Test date'), { min: parse(m.birthDate), max: t0, sug: '', vax: '', after: suggest });
      nextCal = dateCard(v, 't-next', 'cal-next', next, L('next_date', 'Next test date'), { min: addDays(t0, 1), max: addYears(t0, 3), start: addYears(t0, 1), sug: '', vax: '' });
      v.querySelectorAll('input[name=said]').forEach(r => r.onchange = suggest);
      if (!doc) { ['cal-tdate', 'cal-next'].forEach(id => { f(id).hidden = false; }); ['t-tdate', 't-next'].forEach(id => f(id).setAttribute('aria-expanded', 'true')); }
      const rx = f('f-rx');
      if (rx) rx.onchange = () => { const file = rx.files[0]; if (!file) return; const ic = f('rx-ic'); ic.classList.remove('empty');
        if (file.type.startsWith('image/')) ic.innerHTML = `<img src="${URL.createObjectURL(file)}" alt="">`; else ic.textContent = 'PDF';
        f('rx-name').textContent = file.name; f('rx-chg').textContent = t('change'); };
      f('res-form').onsubmit = e => {
        e.preventDefault(); ['e-tdate', 'e-said', 'e-vals', 'e-next'].forEach(id => showErr(id, ''));
        const said = (v.querySelector('input[name=said]:checked') || {}).value, vals = [f('f-fast').value.trim(), f('f-2h').value.trim()];
        let ok = true;
        if (!tdate.value) ok = showErr('e-tdate', L('e_tdate', 'Add the date of the test.'));
        if (!said) ok = showErr('e-said', L('e_said', 'Choose what the doctor said.'));
        if (vals.some(x => x && !/^\d{2,3}$/.test(x))) ok = showErr('e-vals', L('e_nums', 'Type numbers only, as written on the report.'));
        if (!next.value) ok = showErr('e-next', L('e_next', 'Add the next test date.'));
        else if (tdate.value && next.value <= tdate.value) ok = showErr('e-next', L('e_next_after', 'The next test must be after this one.'));
        if (!ok) return;
        const a = acct(), r = { testDate: tdate.value, doctorSaid: said, fasting: vals[0], twoHour: vals[1], note: f('f-note').value.trim(), nextTestDate: next.value };
        const file = !doc && rx && rx.files[0] ? rx.files[0] : null;
        if (file && file.size > 10 * 1024 * 1024) return toast(t('e_file'));
        busy(true);
        (async () => {
          try {
            if (doc) { r.addedBy = `${a.name} (${a.staffRole || 'Care team'})`; await DB.addResult(r, null, findMother(S.cSel)); await refresh('c-record'); toast('Result added. It shows in her history.'); }
            else { await syncNow(); await DB.addResult(r, file, null); await refresh('home'); toast(t('result_saved')); }
          } catch (err) { toast(doc ? (isOffline(err) ? 'Could not save. Check your connection and try again.' : "We couldn't save this. Please try again in a moment.") : saveErr(err)); } finally { busy(false); }
        })();
      };
    }

    if (f('link-form')) f('link-form').onsubmit = e => {
      e.preventDefault(); const code = f('f-code').value.trim().toUpperCase(); if (!code) return showErr('e-code', t('e_code'));
      busy(true);
      DB.linkClinic(code).then(async name => { if (!name) return showErr('e-code', t('e_code')); await refresh(); toast(t('linked', { c: esc(name) })); })
        .catch(e => toast(saveErr(e))).finally(() => busy(false));
    };
    if (f('cal-ebirth')) birthCalendar(v, 'cal-ebirth', 'f-ebirth', 'ebirth-card', t('f_birth'));
    if (f('edit-form')) f('edit-form').onsubmit = e => {
      e.preventDefault(); const m = M(), name = f('f-ename').value.trim(), mob = f('f-emobile').value.replace(/\D/g, '');
      let ok = showErr('e-ename', '') & showErr('e-emobile', '');
      if (!name) ok = showErr('e-ename', t('e_name'));
      if (!/^[6-9]\d{9}$/.test(mob)) ok = showErr('e-emobile', t('e_mobile'));
      if (!ok) return;
      m.name = name; m.mobile = mob; m.birthDate = f('f-ebirth').value || m.birthDate; m.treatment = (v.querySelector('input[name=etreat]:checked') || {}).value || m.treatment;
      const a = acct(); a.name = name; save(); go('settings'); toast(t('saved'));
    };
    if (f('cal-nbirth')) birthCalendar(v, 'cal-nbirth', 'f-nbirth', 'nbirth-card', t('new_birth'));
    if (f('restart-form')) f('restart-form').onsubmit = e => {
      e.preventDefault(); const m = M(), b = f('f-nbirth').value;
      if (!b) return showErr('e-nbirth', t('e_birth'));
      if (b <= m.birthDate) return showErr('e-nbirth', t('e_newbirth'));
      busy(true);
      DB.newPregnancy(b).then(() => refresh('home')).then(() => toast(t('plan_ready'))).catch(e => toast(saveErr(e))).finally(() => busy(false));
    };

    if (f('cs-form')) f('cs-form').onsubmit = e => {
      e.preventDefault(); ['e-cname', 'e-cemail', 'e-cclinic', 'e-creg', 'e-cpw'].forEach(id => showErr(id, ''));
      const name = f('f-cname').value.trim(), email = f('f-cemail').value.trim().toLowerCase(), clinic = f('f-cclinic').value.trim(), role = (v.querySelector('input[name=crole]:checked') || {}).value, reg = f('f-creg').value.trim().toUpperCase(), pw = f('f-cpw').value;
      let ok = true;
      if (!name) ok = showErr('e-cname', 'Add your full name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ok = showErr('e-cemail', 'Enter an email like name@hospital.org.');
      if (!clinic) ok = showErr('e-cclinic', 'Add your clinic or hospital.');
      if ((role !== 'Counsellor' || reg) && !/^[A-Z0-9\/-]{4,20}$/.test(reg)) ok = showErr('e-creg', 'Add your registration number: 4 to 20 letters, numbers, / or -.');
      if (pw.length < 8) ok = showErr('e-cpw', 'Use at least 8 characters.');
      if (!ok) return;
      const meta = { nc_clinician: { name, clinic, staffRole: role, regNo: reg } };
      busy(true);
      DB.signUpPw(email, pw, meta).then(async r => {
        if (r.error) return showErr('e-cemail', r.error.message === 'exists' ? 'An account with this email already exists. Log in instead.' : 'Could not create the account. Try again.');
        if (r.session) { await DB.createClinician(meta.nc_clinician); await refresh('c-home'); return toast(`Welcome, ${name}.`); }
        S.authRole = 'clinician'; S.draft = { step: 'email', email }; savePrefs(); go('check-email');
      }).catch(() => toast('Could not create the account. Try again.')).finally(() => busy(false));
    };
    if (f('c-search')) f('c-search').oninput = e => { S.cQuery = e.target.value; const pos = e.target.selectionStart; render(); const s = document.getElementById('c-search'); s.focus(); s.setSelectionRange(pos, pos); };
    if (f('cnote-form')) f('cnote-form').onsubmit = e => {
      e.preventDefault(); const text = f('f-cnote').value.trim(); if (!text) return showErr('e-cnote', 'Write a note first.');
      const a = acct(); busy(true);
      DB.addNote(S.cSel, text, `${a.name} (${a.staffRole || 'Care team'})`).then(() => refresh('c-record')).then(() => toast('Care note saved.'))
        .catch(() => toast('Could not save the note. Try again.')).finally(() => busy(false));
    };
    if (f('cal-qbirth')) { const t0 = today(); calendar(f('cal-qbirth'), f('f-qbirth'), { min: addDays(t0, -60), max: t0, start: t0, sug: '', vax: '', pickLabel: 'Birth date',
      onPick: sel => { f('qbirth-card').innerHTML = sel ? `<span class="ic" aria-hidden="true">${sel.getDate()}</span><span><small>Baby's birth date</small><b>${fmtEn(sel)}</b></span>` : `<span class="ic empty" aria-hidden="true">${ms('calendar_month')}</span><span><small>Baby's birth date</small><b>Choose a date</b></span>`; } }); }
    if (f('qr-form')) f('qr-form').onsubmit = e => {
      e.preventDefault(); ['e-qname', 'e-qbirth', 'e-qtreat'].forEach(id => showErr(id, ''));
      const name = f('f-qname').value.trim(), b = f('f-qbirth').value, tr = (v.querySelector('input[name=qtreat]:checked') || {}).value;
      let ok = true;
      if (!name) ok = showErr('e-qname', "Add the mother's first name.");
      if (!b) ok = showErr('e-qbirth', "Add the baby's birth date.");
      if (!tr) ok = showErr('e-qtreat', 'Choose one.');
      if (!ok) return;
      busy(true);
      DB.createQr(name, b, tr).then(async code => { S.qrs = await DB.loadQrs(); S.qrSel = code; go('c-qr-show'); toast('QR code ready.'); })
        .catch(() => toast('Could not make the QR code. Try again.')).finally(() => busy(false));
    };
  }

  /* ---------- Actions ---------- */
  const acts = {
    'start-signup': () => { if (pendingUser) return finishNewUser(pendingUser);
      if (S.draft && typeof S.draft.step === 'number') return go('signup');   // resume a half-finished email sign-up
      startSignup(); },
    'to-login': a => { S.authRole = a.dataset.role || 'mother'; S.draft = null; save(); go('login'); },
    'to-csignup': () => go('c-signup'),
    'auth-role': a => { S.authRole = a.dataset.role; save(); render(); },
    page: a => { S.lastRoute = route; go(a.dataset.page); },
    'birth-ago': a => { if (!birthCal) return; birthCal.set(iso(addDays(today(), -Number(a.dataset.days)))); document.querySelectorAll('.su-chip').forEach(b => b.setAttribute('aria-pressed', String(b === a))); },
    'pick-day': a => { if (!pickCal) return; pickCal.set(a.dataset.day); document.querySelectorAll('.su-chip').forEach(b => b.setAttribute('aria-pressed', String(b === a))); },
    'open-cal': a => { const d = a.closest('form') && a.closest('form').querySelector('details.su-more'); if (d) { d.open = true; const c = d.querySelector('.cal'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'nearest' }); } },
    'rq-next': () => { const form = document.getElementById('res-form'); if (!form) return; const n = Number(form.dataset.step), val = id => document.getElementById(id), vv = form.querySelector('input[name=said]:checked');
      ['e-tdate', 'e-said', 'e-vals', 'e-next'].forEach(id => showErr(id, ''));
      if (n === 1 && !val('f-tdate').value) return showErr('e-tdate', t('e_tdate'));
      if (n === 2 && !vv) return showErr('e-said', t('e_said'));
      if (n === 3 && [val('f-fast').value.trim(), val('f-2h').value.trim()].some(x => x && !/^\d{2,3}$/.test(x))) return showErr('e-vals', t('e_nums'));
      if (n === 4) { const nv = val('f-next').value; if (!nv) return showErr('e-next', t('e_next')); if (val('f-tdate').value && nv <= val('f-tdate').value) return showErr('e-next', t('e_next_after')); }
      rqShow(n + 1); },
    'rq-back': () => { const form = document.getElementById('res-form'); if (form) rqShow(Number(form.dataset.step) - 1); },
    ask: a => { sendAsk(a.dataset.q); go('assistant'); },
    scroll: a => { const el = document.getElementById(a.dataset.target); if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); },
    eye: a => { const i = document.getElementById(a.dataset.for), show = i.type === 'password'; i.type = show ? 'text' : 'password'; a.querySelector('.ms').textContent = show ? 'visibility_off' : 'visibility'; },
    forgot: () => { const i = document.getElementById('f-lemail'); forgotEmail = (i?.value || '').trim(); forgotSent = ''; go('forgot'); },
    google: () => googleSignIn(),
    sso: () => toast('Hospital login is not available yet. Use your email and password.'),
    'step-back': () => { S.draft.step = Math.max(1, S.draft.step - 1); save(); render(); },
    // Wrong Google account half-way through sign-up: sign it out and start step 1 again, keeping any QR details.
    'switch-account': async () => { const d = S.draft || {}, keep = { step: 1 };
      if (d.qrCode) for (const k of ['qrCode', 'clinicName', 'name', 'birth', 'treat', 'hosp']) if (d[k] != null) keep[k] = d[k];
      busy(true); try { await DB.signOut(); } catch (e) { /* signed out locally anyway */ } finally { busy(false); }
      S.draft = keep; savePrefs(); go('signup'); toast(t('switched')); },
    'share-clinic': a => { S.draft.share = !!a.dataset.yes; save(); finishSignup(); },
    'share-wa': () => { const m = M(); m.toldFamily = true; window.open('https://wa.me/?text=' + encodeURIComponent(waText()), '_blank', 'noopener'); if (SHELL.onShare) SHELL.onShare(); else render(); },
    // Get ready has no back arrow: Next goes to Pick a test day until one is picked, then to her home screen.
    'prep-next': () => { const m = M(); go(m.plannedDate && parse(m.plannedDate) >= today() ? 'home' : 'pick'); },
    'add-cal': () => { const m = M(), lr = lastOf(m); downloadIcs(dayOf(m), !!(lr && lr.doctorSaid === 'Normal')); toast(t('cal_done', { d: fmt(dayOf(m)) })); },
    'bag-add': a => { const m = M(); m.bag = [...(m.bag || []), a.dataset.item]; save(); render(); },
    'bag-custom': () => { const i = document.getElementById('f-other'), x = i.value.trim(); if (!x) { i.focus(); return; } const m = M(); m.bag = [...(m.bag || []), x]; save(); render(); },
    'bag-rm': a => { const m = M(); m.bag = (m.bag || []).filter((_, i) => i !== Number(a.dataset.i)); save(); render(); },
    'stop-share': () => confirmSheet(t('stop_title', { c: esc(M().clinic || '') }), t('stop_body'), t('s_stop'), true, () => { busy(true);
      DB.stopShare().then(() => refresh()).then(() => toast(t('stopped'))).catch(e => toast(saveErr(e))).finally(() => busy(false)); }),
    pause: () => { const m = M(); m.paused = true; m.plannedDate = null; save(); go('home'); toast(t('paused_msg')); },
    signout: async () => { const hi = S.lang === 'hi'; await syncNow(); await DB.signOut(); apply({ kind: 'none' }); go('welcome'); toast(hi ? t('logged_out') : 'You are logged out.'); },
    delete: () => confirmSheet(t('del_title'), t('del_body'), t('del_btn'), true, () => { busy(true);
      DB.deleteMe().then(() => { apply({ kind: 'none' }); go('welcome'); toast(t('deleted')); }).catch(e => toast(saveErr(e))).finally(() => busy(false)); }),
    'c-filter': a => { S.cFilter = a.dataset.f; save(); render(); },
    'c-open': a => { S.cSel = a.dataset.id; save(); go('c-record'); },
    'c-remind': () => toast('Reminders by SMS or WhatsApp are not switched on yet. Call her for now.'),
    'c-print': () => window.print(),
    'qr-show': a => { S.qrSel = a.dataset.id; go('c-qr-show'); },
    'qr-cancel': a => { busy(true); DB.cancelQr(a.dataset.id).then(async () => { S.qrs = await DB.loadQrs(); render(); toast('QR code cancelled.'); }).catch(() => toast('Could not cancel. Try again.')).finally(() => busy(false)); },
    'copy-link': a => { navigator.clipboard?.writeText(a.dataset.link).then(() => toast('Sign-up link copied.'), () => toast(a.dataset.link)); }
  };
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); return; }
    const a = e.target.closest('[data-action]'); if (!a) return;
    const fn = acts[a.dataset.action] || (SHELL.acts && SHELL.acts[a.dataset.action]);
    if (fn) { e.preventDefault(); fn(a); }
  });

  /* ---------- QR arrival ---------- */
  async function openQr(raw) {
    const code = String(raw || '').trim().toUpperCase();
    if (!/^NC-[0-9A-F]{10}$/.test(code)) return showErr('e-qrcode', t('qr_bad'));
    busy(true);
    try {
      const q = await DB.readQr(code);
      if (!q) { go('qr-pick'); return setTimeout(() => showErr('e-qrcode', t('qr_used')), 0); }
      startSignup({ qrCode: code, clinicName: q.clinic_name, name: q.mother_first_name, birth: q.baby_birth_date, treat: q.gdm_treatment, hosp: q.clinic_name });
    } catch (e) { toast(loadErr(e)); } finally { busy(false); }
  }

  /* ---------- Start ---------- */
  // Someone signed in (Google or email link) who hasn't finished sign-up yet; Create an account picks it up.
  let pendingUser = null;
  async function boot() {
    const qr = new URLSearchParams(location.search).get('qr');
    const back = /[?&](code|error)=/.test(location.search);   // just came back from Google or the email link
    const clean = () => { if (qr || back) history.replaceState(null, '', location.pathname); };
    route = 'loading'; render();
    try {
      // Supabase reads ?code= from the address while it starts; clear it only after the session is loaded, or the Google sign-in is never finished.
      const res = await DB.load(); clean();
      if (res.kind === 'new') { const s = await DB.session(); if (back) return finishNewUser(s.user); pendingUser = s.user; }
      else apply(res);
      if (res.kind !== 'mother' && res.kind !== 'clinician' && qr) return openQr(qr);
      // Anyone not fully signed in starts on the landing page, including half-finished sign-ups.
      go(homeFor());
    } catch (e) { clean(); route = 'welcome'; render(); toast(loadErr(e)); }
  }
  screens.loading = { bare: true, html: () => `<div class="st-loading" role="status"><span class="spinner" aria-hidden="true"></span><p class="muted">${t('loading')}</p></div>` };
  // She logged in from another tab while this one still shows a signed-out screen (landing, Log in, Forgot password...): open her home screen.
  // Sign-up is left alone so nothing she is typing is lost, and half-finished accounts are ignored (only a finished mother or care team account counts).
  const OPEN_ON_SIGN_IN = ['welcome', 'login', 'forgot', 'check-email', 'qr-pick'];
  let loginBusy = false;
  async function otherTabSignIn() {
    if (!OPEN_ON_SIGN_IN.includes(route) || loginBusy) return;
    const from = route;
    try { const res = await DB.load(); if (route === from && (res.kind === 'mother' || res.kind === 'clinician')) { apply(res); go(res.kind === 'clinician' ? 'c-home' : 'home'); } } catch (e) { /* stay on Log in */ }
  }
  // She logged out in another tab (or her session ended) while this tab shows a signed-in screen: go to the landing page, not an error.
  const SIGNED_OUT_SCREENS = ['welcome', 'login', 'signup', 'forgot', 'check-email', 'qr-pick', 'page-privacy', 'page-terms', 'c-signup', 'loading'];
  function otherTabSignOut() { if (SIGNED_OUT_SCREENS.includes(route)) return; apply({ kind: 'none' }); go('welcome'); }
  DB.onAuth(ev => { if (ev === 'SIGNED_IN') return otherTabSignIn(); if (ev === 'SIGNED_OUT') return otherTabSignOut(); if (ev === 'PASSWORD_RECOVERY') setTimeout(() => sheet(`<form id="np-form" class="stack" novalidate><h2 class="h-card">${t('np_title')}</h2>
      <div class="field"><label for="f-np">${t('f_pw')}</label><input id="f-np" class="input" type="password" autocomplete="new-password"><span class="hint">${t('f_pw_hint')}</span>${err('e-np')}</div>
      <button class="btn btn-primary btn-block" type="submit">${t('save')}</button></form>`, ov => { ov.querySelector('#np-form').onsubmit = async e => { e.preventDefault();
        const pw = ov.querySelector('#f-np').value; if (pw.length < 8) return showErr('e-np', t('e_pw'));
        const r = await DB.setPw(pw); if (r.error) return showErr('e-np', saveErr(r.error)); closeSheet(); toast(t('np_done')); }; }), 300); });

  /* ---------- Public ---------- */
  window.NC = {
    start(shell) { SHELL = shell; KEY = shell.key; load(); boot(); },
    go, render, save, t, esc, fmt, fmtShort, fmtLong, parse, iso, today, addDays, diffDays,
    get S() { return S; }, M, acct, ms, stat, secHead, secIcon, pill, greet, babyAge, treatWord, saidWord,
    dayOf, dueOf, statusOf, lastOf, firstOf, vaxOf, prepDone, PREP, waShareBtn, langSelect, sheet, closeSheet, toast, LOGO
  };
})();
