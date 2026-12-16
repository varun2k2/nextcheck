/* NextCheck v1: plain JavaScript + Supabase (Google sign-in, Postgres with row-level security).
   Behaviour follows the product spec v1.1 (screens S1-S12, H1-H2, P1-P2; rules R1-R9). */
(() => {
  'use strict';

  /* ---------- Dates (local calendar days) ---------- */
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const addYears = (d, n) => { const x = new Date(d); x.setFullYear(x.getFullYear() + n); return x; };
  const diffDays = (a, b) => Math.round((b - a) / 864e5);
  const fmt = d => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtShort = d => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Icons: one line family, 24px grid ---------- */
  const P = {
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    settings: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.8.4 5 2.8 5 5.8"/>',
    heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    send: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
    printer: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    drop: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
    baby: '<circle cx="12" cy="8" r="4"/><path d="M6 21c0-3.3 2.7-6 6-6s6 2.7 6 6"/>',
    doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>'
  };
  const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
  const MARK = `<span class="mark"><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="var(--ink)"/><path d="M9.5 16.5l4.4 4.4 8.6-9.8" fill="none" stroke="var(--bg)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>NextCheck</span>`;
  const GOOGLE = `<svg viewBox="0 0 24 24" aria-hidden="true" style="width:20px;height:20px;flex:none"><path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.8 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.2-2.7l-3.5-2.7c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.2v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.2a11 11 0 0 0 0 9.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.1-3.1A11 11 0 0 0 2.2 7.1l3.6 2.8C6.7 7.3 9.1 5.4 12 5.4z"/></svg>`;

  /* ---------- Supabase ---------- */
  const cfg = window.NEXTCHECK_CONFIG || {};
  const configured = /^https:\/\//.test(cfg.supabaseUrl || '') && (cfg.supabaseAnonKey || '').length > 20;
  const sb = configured ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true }
  }) : null;

  // Per-device conveniences only (never health data): the pending invite code, the one-time calendar card.
  const local = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
  };

  /* ---------- App state (loaded from the database) ---------- */
  let user = null, profile = null;
  let preg = null, tests = [], results = [], link = null;   // mother's data, or the linked mother's data for a helper
  let motherName = '';
  let draft = null;           // setup answers before consent is saved
  let route = 'loading', lastRoute = 'welcome';
  let busy = false;

  const UNDER_18 = 'NextCheck is for adults 18 and over. Please talk to a parent or your doctor about your follow-up test.';
  const SAVE_FAIL = "Couldn't save. Check your internet and try again.";
  const STATUS = { upcoming: ['pill-upcoming', 'Upcoming'], due: ['pill-due', 'Due now'], overdue: ['pill-overdue', 'Still worth doing'], paused: ['pill-paused', 'Paused'], done: ['pill-done', 'Done'] };
  const pill = s => `<span class="pill ${STATUS[s][0]}">${STATUS[s][1]}</span>`;

  /* ---------- Rules R1-R3 ---------- */
  const currentTest = () => tests[tests.length - 1] || null;               // tests sorted by created_at
  const planResults = () => preg ? results.filter(r => tests.some(t => t.id === r.test_id)) : [];
  const lastResult = () => planResults().sort((a, b) => a.test_date < b.test_date ? -1 : 1).slice(-1)[0];
  const isFirstTest = () => planResults().length === 0;
  const dueDate = () => currentTest() ? parse(currentTest().due_date) : addDays(parse(preg.baby_birth_date), 42);
  const status = () => {
    if (!preg || preg.status === 'paused') return 'paused';
    const due = dueDate(), t = today();
    if (t < due) return 'upcoming';
    const end = isFirstTest() ? addDays(parse(preg.baby_birth_date), 84) : addDays(due, 42);
    return t <= end ? 'due' : 'overdue';
  };
  const testDay = () => { const p = currentTest() && currentTest().planned_date; return p && parse(p) >= today() ? parse(p) : dueDate(); };
  const testName = () => isFirstTest() ? 'Glucose drink test (OGTT) · 6 weeks after birth' : 'Yearly sugar test (OGTT, or as your doctor advises)';
  const helperLabel = () => esc(link ? link.helper_name : 'your helper');

  /* ---------- Data ---------- */
  async function track(name) { try { await sb.from('events').insert({ name }); } catch (e) { /* counts are best-effort */ } }

  async function loadMotherData(mid) {
    const pr = await sb.from('pregnancies').select('*').eq('mother_id', mid).order('created_at', { ascending: false }).limit(1);
    if (pr.error) throw pr.error;
    preg = pr.data[0] || null;
    tests = [];
    if (preg) {
      const t = await sb.from('tests').select('*').eq('pregnancy_id', preg.id).order('created_at');
      if (t.error) throw t.error; tests = t.data;
    }
    const r = await sb.from('results').select('*').eq('mother_id', mid).order('test_date', { ascending: false });
    results = r.error ? [] : r.data;   // a helper without sharing gets nothing back (R4)
  }

  async function load() {
    const { data: { session } } = await sb.auth.getSession();
    user = session ? session.user : null;
    if (!user) { profile = null; return go(local.get('nc-join') ? 'h-join' : 'welcome'); }
    const p = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (p.error) throw p.error;
    profile = p.data;
    if (!profile) return go(local.get('nc-join') ? 'h-join' : 'setup');
    if (profile.role === 'helper') {
      const l = await sb.from('helper_links').select('*').eq('helper_id', user.id).order('created_at', { ascending: false }).limit(1);
      link = l.data && l.data[0] || null;
      if (link && link.status === 'active') {
        const m = await sb.from('profiles').select('display_name').eq('id', link.mother_id).maybeSingle();
        motherName = (m.data && m.data.display_name) || 'her';
        await loadMotherData(link.mother_id);
      }
      return go(local.get('nc-join') ? 'h-join' : 'h-home');
    }
    await loadMotherData(user.id);
    const l = await sb.from('helper_links').select('*').eq('mother_id', user.id).in('status', ['invited', 'active']).maybeSingle();
    link = l.data || null;
    if (!preg) return go('setup');
    go(route === 'loading' || route === 'welcome' || route === 'consent' ? 'home' : route);
  }

  /* ---------- Outbound (spec: Outbound) ---------- */
  const MAPS = 'https://www.google.com/maps/search/?api=1&query=diagnostic+lab+near+me';
  const wa = text => `https://wa.me/?text=${encodeURIComponent(text)}`;
  const inviteUrl = code => `${location.origin}${location.pathname}?join=${encodeURIComponent(code)}`;
  const inviteText = () => `Hi ${link.helper_name}, I'm using NextCheck for my sugar tests after the baby. Can you help me on test days? Open this link to join: ${inviteUrl(link.invite_code)}`;
  function downloadIcs(date, forWhom, yearly) {
    try {
      const d = iso(date).replace(/-/g, ''), e = iso(addDays(date, 1)).replace(/-/g, '');
      const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NextCheck//v1//EN', 'BEGIN:VEVENT',
        `UID:nextcheck-${d}-${Date.now()}@nextcheck.example`, `DTSTAMP:${iso(today()).replace(/-/g, '')}T000000Z`,
        `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${e}`, ...(yearly ? ['RRULE:FREQ=YEARLY'] : []),
        `SUMMARY:${forWhom === 'helper' ? motherName + "'s sugar test: look after the baby" : 'My sugar test (OGTT)'}`,
        'DESCRIPTION:No food for at least 8 hours before\\, usually overnight. Water is fine. Your lab will confirm the exact time. Plan about 2.5 hours at the lab.',
        'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
      a.download = 'nextcheck-test.ics'; document.body.appendChild(a); a.click(); a.remove();
      toast(yearly ? 'Calendar file downloaded. It repeats every year.' : 'Calendar file downloaded. Open it to add the test.');
      track('calendar_added');
    } catch (err) {
      toast(`Your browser blocked the calendar file. Add ${fmt(date)} to your calendar yourself.`);
    }
  }

  /* ---------- UI helpers ---------- */
  let toastTimer;
  function toast(msg) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
    document.body.appendChild(el); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), 3400);
  }
  function confirmSheet({ title, body, ok, danger }, onOk) {
    const ov = document.getElementById('overlay');
    ov.innerHTML = `<div class="scrim" role="dialog" aria-modal="true" aria-labelledby="sheet-t"><div class="sheet">
      <h2 class="h-card" id="sheet-t">${title}</h2><p class="muted">${body}</p>
      <button class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-block" id="sheet-ok">${ok}</button>
      <button class="btn btn-ghost btn-block" id="sheet-cancel">Cancel</button></div></div>`;
    const close = () => { ov.innerHTML = ''; };
    ov.querySelector('#sheet-cancel').onclick = close;
    ov.querySelector('.scrim').onclick = e => { if (e.target.classList.contains('scrim')) close(); };
    ov.querySelector('#sheet-ok').onclick = () => { close(); onOk(); };
    ov.querySelector('#sheet-ok').focus();
  }
  const showErr = (id, msg) => { const e = document.getElementById(id); if (!e) return; e.hidden = !msg; if (msg) e.textContent = msg; };
  async function save(btn, work) {   // one write at a time; button shows progress; errors keep the form as typed
    if (busy) return false;
    busy = true; const label = btn && btn.innerHTML; if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
    try { await work(); return true; }
    catch (e) { console.error(e); toast(SAVE_FAIL); return false; }
    finally { busy = false; if (btn && document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = label; } }
  }
  const legalLinks = () => `<p class="small muted"><a href="#" data-go="privacy">Privacy Policy</a> · <a href="#" data-go="terms">Terms of use</a></p>`;

  /* ---------- Shared content ---------- */
  const guideHtml = who => `
    <div class="guide stack">
      <div class="card"><h3>What the test is</h3><p>A glucose drink test (OGTT). You give a blood sample on an empty stomach, drink a sweet glucose drink (75 g), and give a second sample 2 hours later. Plan for about 2½ hours at the lab.</p></div>
      <div class="card"><h3>Why it matters, even if ${who === 'helper' ? 'she feels' : 'you feel'} fine</h3><p>Sugar usually goes back to normal after the birth, so most mothers feel well. But women who had high sugar in pregnancy are much more likely to get type 2 diabetes later. This test finds it early, when it is easiest to manage.</p></div>
      <div class="card"><h3>How to prepare</h3><ul class="stack" style="margin:0;padding-left:20px">
        <li>No food for at least 8 hours before, usually overnight. Water is fine. Your lab will confirm the exact time.</li>
        <li>Plan who will look after the baby for about 3 hours.</li>
        <li>Bring your pregnancy and discharge papers if you have them.</li></ul></div>
      <div class="card"><h3>Where to go</h3><ul class="stack" style="margin:0;padding-left:20px">
        <li><strong>Government health centre or NCD clinic:</strong> free.</li>
        <li><strong>The hospital where the baby was born.</strong></li>
        <li><strong>A private lab:</strong> prices vary by city.</li></ul>
        <a class="btn btn-secondary" href="${MAPS}" target="_blank" rel="noopener">${ic('pin')} Find labs near me</a></div>
      <div class="banner banner-info">${ic('info')}<span>This follows India's national guideline for women who had gestational diabetes. Check with your doctor, who may advise a different test or date.</span></div>
    </div>`;

  const journeyHtml = () => {
    const birth = parse(preg.baby_birth_date), first = addDays(birth, 42), st = status();
    const firstDone = planResults().length > 0;
    const next = firstDone ? dueDate() : null;
    return `<section class="card" aria-labelledby="j-t"><h2 class="h-card" id="j-t">Your journey</h2><ol class="journey">
      <li class="done"><span class="node">${ic('check')}</span><div><div class="j-title">Baby born</div></div><span class="j-date">${fmtShort(birth)}</span></li>
      <li class="${firstDone ? 'done' : (st === 'paused' ? '' : 'now')}"><span class="node">${firstDone ? ic('check') : ''}</span><div><div class="j-title">First sugar test</div><div class="j-sub">6 weeks after birth</div></div><span class="j-date">${fmtShort(first)}</span></li>
      <li class="${firstDone && st !== 'paused' ? 'now' : ''}"><span class="node"></span><div><div class="j-title">Yearly sugar test</div><div class="j-sub">Every year, for life</div></div><span class="j-date">${next ? fmtShort(next) : 'after 1st'}</span></li>
    </ol></section>`;
  };

  const calCard = () => {
    const p = local.get('nc-cal');
    if (!p || !preg || preg.status === 'paused') return '';
    const yearly = p === 'yearly';
    return `<div class="card stack">
      <div class="row">${ic('calendar')}<h2 class="h-card">${yearly ? 'Add your yearly test reminder' : 'Add your test date to your calendar'}</h2></div>
      <p class="small muted">${yearly ? `It repeats every year from ${fmt(dueDate())}.` : `Your phone will remind you on ${fmt(dueDate())}, even if you don't open NextCheck.`}</p>
      <div class="row"><button class="btn btn-secondary" data-action="cal-add">Add to calendar</button><button class="btn btn-ghost" data-action="cal-dismiss">Not now</button></div></div>`;
  };

  /* ---------- Screens ---------- */
  const screens = {
    'not-configured': { bare: true, html: () => `<div class="stack welcome" style="flex:1">${MARK}
      <h1 class="h-screen">Connect Supabase to start</h1>
      <p class="muted">Add your Supabase project URL and anon public key to <code>config.js</code>, then reload.</p></div>` },

    loading: { bare: true, html: () => `<div class="stack"><div class="skel" style="height:28px;width:60%"></div><div class="skel" style="height:200px"></div></div>` },

    /* S1 */
    welcome: { bare: true, html: () => `
      <div class="stack welcome" style="flex:1">
        ${MARK}
        <h1 class="h-screen">Your health after pregnancy diabetes</h1>
        <p class="muted">Know which sugar test you need after the birth, when to take it, and where. Plan it around your baby, with help from family.</p>
        <button class="btn btn-google" data-action="google">${GOOGLE} Continue with Google</button>
        <p class="small muted" id="signin-msg" hidden></p>
        ${legalLinks()}
      </div>` },

    /* S2 */
    setup: { title: () => preg ? 'Edit my details' : 'About you', back: () => preg ? 'settings' : '', html: () => {
      const d = draft || {};
      const name = d.name ?? (profile && profile.display_name) ?? (user && user.user_metadata && (user.user_metadata.full_name || '').split(' ')[0]) ?? '';
      const birth = d.birth ?? (preg ? preg.baby_birth_date : '');
      const treat = d.treat ?? (preg ? preg.gdm_treatment : '');
      return `
      <form id="setup-form" class="stack" novalidate>
        ${preg ? '' : `<div class="stack" style="gap:8px"><span class="step-label">Step 1 of 2</span><div class="steps" aria-hidden="true"><span class="on"></span><span></span></div></div>`}
        <h1 class="h-screen">${preg ? 'Your details' : "Let's set up your test plan"}</h1>
        <div class="field"><label for="f-name">Your first name</label><input id="f-name" class="input" value="${esc(name)}" autocomplete="given-name"></div>
        <div class="field"><label for="f-birth">Baby's birth date</label><input id="f-birth" class="input" type="date" value="${birth}" max="${iso(today())}"><span class="hint">Your test dates are worked out from this.</span><span class="error" id="e-birth" hidden></span></div>
        <fieldset class="choices"><legend>How was your sugar managed in pregnancy?</legend>
          ${['Diet changes', 'Tablets', 'Diet and insulin', 'Not sure'].map(t => `<label class="choice"><input type="radio" name="treat" value="${t}" ${treat === t ? 'checked' : ''}><span>${t}</span></label>`).join('')}
        </fieldset>
        <button class="btn btn-primary btn-block" type="submit">${preg ? 'Save' : 'Continue'}</button>
      </form>`;
    } },

    /* S3 */
    consent: { title: 'Your privacy', back: 'setup', html: () => `
      <form id="consent-form" class="stack" novalidate>
        <div class="stack" style="gap:8px"><span class="step-label">Step 2 of 2</span><div class="steps" aria-hidden="true"><span class="on"></span><span class="on"></span></div></div>
        <h1 class="h-screen">Who can see your information</h1>
        <div class="card stack small">
          <p><strong>Saved:</strong> your name, baby's birth date, how your sugar was managed, test dates, and what your doctor told you.</p>
          <p><strong>Who sees it:</strong> only you. If you invite a helper, they see your test dates, never your results unless you turn on sharing.</p>
          <p><strong>Where and how long:</strong> stored in India and kept until you delete it. Remove your helper or delete everything at any time in Settings.</p>
          <p><strong>What we don't do:</strong> no ads, no selling data, no reading your results. NextCheck does not give medical advice.</p>
        </div>
        <label class="check"><input type="checkbox" id="f-adult"><span>I am 18 or older.</span></label>
        <span class="error" id="e-adult" hidden></span>
        <label class="check"><input type="checkbox" id="f-consent"><span>I understand who can see my information and agree to save it.</span></label>
        <span class="error" id="e-consent" hidden></span>
        ${legalLinks()}
        <button class="btn btn-primary btn-block" type="submit">Create my test plan</button>
      </form>` },

    /* S4 */
    home: { title: () => `Hi ${esc(profile.display_name || 'there')}`, nav: 'home', settings: true, html: () => {
      const st = status(), day = testDay(), daysLeft = diffDays(today(), dueDate()), t = currentTest();
      const when = st === 'paused' ? 'Paused while you are pregnant' : st === 'upcoming' ? `In ${daysLeft} day${daysLeft === 1 ? '' : 's'}` : st === 'due' ? 'Good time to take it now' : 'It is still worth doing. Plan it this week.';
      const planned = t && t.planned_date && parse(t.planned_date) >= today() ? `<div class="banner banner-note">${ic('calendar')}<span>Planned for <strong>${fmt(parse(t.planned_date))}</strong>.</span></div>` : '';
      let helper;
      if (link && link.status === 'active' && t && t.helper_covering && st !== 'paused') helper = `<div class="banner banner-helper">${ic('heart')}<span><strong>${helperLabel()}</strong> will look after the baby on ${fmtShort(day)}.</span></div>`;
      else if (link && link.status === 'active') helper = `<div class="banner banner-helper">${ic('users')}<span><strong>${helperLabel()}</strong> is your helper and can see your test dates.</span></div>`;
      else if (link && link.status === 'invited') helper = `<div class="banner banner-note">${ic('clock')}<span>Waiting for <strong>${helperLabel()}</strong> to accept your invite.</span></div>`;
      else helper = `<div class="card"><div class="row">${ic('users')}<h2 class="h-card">Get help on test day</h2></div><p class="small">Invite your husband, mother or another family member. They can see your test dates and offer to look after the baby.</p><button class="btn btn-secondary" data-go="invite">Invite a helper</button></div>`;
      const lr = lastResult();
      return `
        <section class="test-card" aria-labelledby="next-t">
          <div class="meta"><span class="label" id="next-t">Your next test</span>${pill(st)}</div>
          <div class="big-date">${st === 'paused' ? '—' : fmt(dueDate())}</div>
          <p class="muted">${st === 'paused' ? 'Your plan restarts after your next baby is born.' : testName()}</p>
          <p class="small"><strong>${when}</strong></p>
          ${st === 'paused' ? `<div class="actions"><button class="btn btn-primary" data-go="pregnant">Start my new plan</button></div>` : `
          <div class="actions">
            <button class="btn btn-primary" data-go="plan">${t && t.planned_date ? 'Change my plan' : 'Plan my test'}</button>
            <button class="btn btn-secondary" data-go="log">I've had the test</button>
          </div>`}
        </section>
        ${calCard()}${planned}${helper}
        ${journeyHtml()}
        ${lr ? `<p class="small muted">Last test ${fmt(parse(lr.test_date))}: your doctor said <strong>${esc(lr.doctor_said.toLowerCase())}</strong>.</p>` : ''}`;
    } },

    /* S5 */
    guide: { title: 'The test guide', nav: 'guide', html: () => `<h1 class="h-screen">Your follow-up sugar test</h1>${guideHtml('mother')}` },

    /* S6 */
    plan: { title: 'Plan my test', back: 'home', html: () => {
      const due = dueDate(), t = currentTest();
      const suggested = (t && t.planned_date) || iso(due > today() ? due : today());
      const vaccine = isFirstTest() ? `<div class="banner banner-helper">${ic('baby')}<span>Your baby's 6-week vaccines are due around <strong>${fmt(addDays(parse(preg.baby_birth_date), 42))}</strong>. Doing your test the same week saves a trip.</span></div>` : '';
      return `
        <form id="plan-form" class="stack" novalidate>
          <h1 class="h-screen">Pick a day for your test</h1>
          ${vaccine}
          <div class="field"><label for="f-plan">Test day</label><input id="f-plan" class="input" type="date" value="${suggested}" min="${iso(today())}"><span class="hint">Choose a morning: you'll need to skip breakfast.</span><span class="error" id="e-plan" hidden></span></div>
          <button class="btn btn-primary btn-block" type="submit">Save my plan</button>
        </form>
        ${t && t.planned_date ? `<div class="card stack"><h2 class="h-card">Next steps</h2>
          <button class="btn btn-secondary" data-action="ics-mother">${ic('calendar')} Add to my calendar</button>
          ${link && link.status === 'active' ? `<a class="btn btn-secondary" target="_blank" rel="noopener" href="${wa(`My sugar test is on ${fmt(parse(t.planned_date))}, in the morning. Can you look after the baby for about 3 hours?`)}">${ic('send')} Ask ${helperLabel()} on WhatsApp</a>` : `<button class="btn btn-ghost" data-go="invite">Invite a helper first</button>`}
          <a class="btn btn-ghost" href="${MAPS}" target="_blank" rel="noopener">${ic('pin')} Find labs near me</a></div>` : ''}`;
    } },

    /* S7 */
    log: { title: "I've had the test", back: 'home', html: () => `
      <form id="log-form" class="stack" novalidate>
        <h1 class="h-screen">What did your doctor say?</h1>
        <div class="field"><label for="f-tdate">Test date</label><input id="f-tdate" class="input" type="date" value="${iso(today())}" max="${iso(today())}" min="${preg.baby_birth_date}"><span class="error" id="e-tdate" hidden></span></div>
        <fieldset class="choices choices-stack"><legend>Your doctor said your sugar is…</legend>
          ${['Normal', 'A little high', 'Diabetes', 'Something else'].map(v => `<label class="choice"><input type="radio" name="said" value="${v}"><span>${v}</span></label>`).join('')}
        </fieldset>
        <span class="error" id="e-said" hidden></span>
        <details class="card"><summary style="cursor:pointer;font-weight:600">Add the numbers from your report (optional)</summary>
          <div class="stack" style="margin-top:12px">
            <div class="field"><label for="f-fast">Fasting value (mg/dL)</label><input id="f-fast" class="input num" inputmode="numeric"></div>
            <div class="field"><label for="f-2h">2-hour value (mg/dL)</label><input id="f-2h" class="input num" inputmode="numeric"></div>
            <span class="error" id="e-vals" hidden></span>
            <p class="hint">Saved as you type them. NextCheck does not interpret them.</p>
          </div></details>
        <div class="field"><label for="f-note">Doctor's advice (optional)</label><textarea id="f-note" class="input" placeholder="For example: repeat in one year, walk 30 minutes a day"></textarea></div>
        <div class="field"><label for="f-next">Next test date</label><input id="f-next" class="input" type="date"><span class="hint" id="h-next">For a normal result, the guideline says one year later. Change it if your doctor gave another date.</span><span class="error" id="e-next" hidden></span></div>
        <button class="btn btn-primary btn-block" type="submit">Save result</button>
      </form>` },

    /* S7 success moment */
    saved: { bare: true, html: () => `
      <div class="success" style="flex:1;justify-content:center">
        <div class="tick">${ic('check')}</div>
        <h1 class="h-screen">Result saved</h1>
        <p class="muted">Your next test is on <strong>${fmt(dueDate())}</strong>.</p>
        <button class="btn btn-primary btn-block" data-go="home">Back to home</button>
      </div>` },

    /* S8 */
    invite: { title: 'Invite a helper', back: 'home', html: () => `
      <form id="invite-form" class="stack" novalidate>
        <h1 class="h-screen">Who will help on test day?</h1>
        <fieldset class="choices"><legend>They are my…</legend>
          ${['Husband', 'Mother', 'Mother-in-law', 'Sister', 'Someone else'].map((r, i) => `<label class="choice"><input type="radio" name="rel" value="${r}" ${i === 0 ? 'checked' : ''}><span>${r}</span></label>`).join('')}
        </fieldset>
        <div class="field"><label for="f-hname">What do you call them?</label><input id="f-hname" class="input" placeholder="For example: Ravi, Amma"><span class="error" id="e-hname" hidden></span></div>
        <div class="banner banner-note">${ic('lock')}<span>They will see your test dates and the test guide. Your results stay private unless you turn on sharing. You can remove them at any time.</span></div>
        <button class="btn btn-primary btn-block" type="submit">${ic('send')} Send invite on WhatsApp</button>
        <p class="hint">The link works once and expires in 7 days. They sign in with their own Google account.</p>
      </form>` },

    /* S9 */
    'helper-settings': { title: 'My helper', back: 'settings', html: () => {
      if (!link) return `<div class="empty">${ic('users', 'i-lg')}<p>You haven't invited a helper yet.</p><button class="btn btn-primary" data-go="invite">Invite a helper</button></div>`;
      if (link.status === 'invited') return `<h1 class="h-screen">Invite sent to ${helperLabel()}</h1><p class="muted">Waiting for them to open the link and sign in with Google.</p>
        <a class="btn btn-secondary" target="_blank" rel="noopener" href="${wa(inviteText())}">${ic('send')} Send the invite again</a>
        <button class="btn btn-danger" data-action="cancel-invite">Cancel invite</button>`;
      return `<h1 class="h-screen">${helperLabel()} (${esc(link.relationship)})</h1>
        <div class="card"><label class="switch"><span><strong>Share my results with ${helperLabel()}</strong><br><span class="small muted">Off: they see only your test dates.</span></span><input type="checkbox" id="f-share" ${link.share_results ? 'checked' : ''}><span class="track" aria-hidden="true"></span></label></div>
        <button class="btn btn-danger btn-block" data-action="remove-helper">Remove ${helperLabel()}</button>`;
    } },

    /* S10 */
    history: { title: 'My test history', nav: 'history', html: () => {
      const rs = [...results].sort((a, b) => a.test_date < b.test_date ? 1 : -1);
      return `<h1 class="h-screen">My test history</h1>
        <dl class="kv card"><dt>Name</dt><dd>${esc(profile.display_name)}</dd><dt>Baby born</dt><dd>${fmt(parse(preg.baby_birth_date))}</dd><dt>Gestational diabetes</dt><dd>${esc(preg.gdm_treatment)}</dd></dl>
        ${rs.length ? `<div class="timeline">${rs.map(r => `<div class="timeline-item"><span class="dot" aria-hidden="true"></span><div class="card stack">
          <div class="row"><strong class="num">${fmt(parse(r.test_date))}</strong><span class="spacer"></span>${pill('done')}</div>
          <p>Doctor said: <strong>${esc(r.doctor_said)}</strong></p>
          ${r.fasting_value || r.two_hour_value ? `<p class="small muted num">Fasting ${esc(r.fasting_value || '–')} · 2-hour ${esc(r.two_hour_value || '–')} mg/dL (as written on the report)</p>` : ''}
          ${r.doctor_note ? `<p class="small">${esc(r.doctor_note)}</p>` : ''}
          <p class="small muted">Next test: ${fmt(parse(r.next_test_date))}</p></div></div>`).join('')}</div>`
          : `<div class="empty">${ic('doc', 'i-lg')}<p>Your first test will appear here.</p></div>`}
        <div class="banner banner-info">${ic('info')}<span>A record of what your doctors told you. It is not a diagnosis.</span></div>
        <button class="btn btn-secondary no-print" data-action="print">${ic('printer')} Print or save as PDF</button>`;
    } },

    /* S11 */
    pregnant: { title: "I'm pregnant again", back: 'settings', html: () => preg.status === 'paused' ? `
      <form id="restart-form" class="stack" novalidate>
        <h1 class="h-screen">Start your new plan</h1>
        <p class="muted">Congratulations. Once your baby is born, enter the birth date and your follow-up tests start again. Your old results stay in your history.</p>
        <div class="field"><label for="f-newbirth">New baby's birth date</label><input id="f-newbirth" class="input" type="date" max="${iso(today())}"><span class="error" id="e-newbirth" hidden></span></div>
        <button class="btn btn-primary btn-block" type="submit">Start my new plan</button>
      </form>` : `
      <h1 class="h-screen">Pause your plan</h1>
      <p class="muted">Your pregnancy doctor will check your sugar during the pregnancy, so NextCheck pauses your follow-up tests. Nothing will show as due while it's paused.</p>
      <button class="btn btn-primary btn-block" data-action="pause">${ic('pause')} Pause my plan</button>` },

    /* S12 */
    settings: { title: 'Settings', back: 'home', html: () => `
      <div class="list">
        <button class="list-row" data-go="helper-settings">${ic('users')} <span>My helper</span><span class="chev">${ic('chev')}</span></button>
        <button class="list-row" data-go="pregnant">${ic('baby')} <span>I'm pregnant again</span><span class="chev">${ic('chev')}</span></button>
        <button class="list-row" data-go="setup">${ic('edit')} <span>Edit my details</span><span class="chev">${ic('chev')}</span></button>
      </div>
      <div class="field"><label for="f-lang">Language</label><select id="f-lang" class="input"><option>English</option><option disabled>हिन्दी (coming soon)</option><option disabled>తెలుగు (coming soon)</option></select></div>
      <button class="btn btn-secondary" data-action="signout">Sign out</button>
      <button class="btn btn-danger" data-action="delete">Delete my account and data</button>
      <p class="small muted">Signed in as ${esc(user.email)}</p>
      ${legalLinks()}` },

    /* H1: invite landing (signed out or in) */
    'h-join': { bare: true, html: () => `
      <div class="stack welcome" style="flex:1">
        ${MARK}
        <h1 class="h-screen">You've been asked to help on test days</h1>
        <p class="muted">A mother who had high sugar in pregnancy wants your help on the days of her sugar tests. You'll see her test dates so you can look after the baby. Her results stay private unless she shares them.</p>
        <label class="check"><input type="checkbox" id="f-hadult"><span>I am 18 or older.</span></label>
        <span class="error" id="e-hadult" hidden></span>
        <button class="btn btn-google" data-action="helper-accept">${GOOGLE} ${user ? 'Accept invite' : 'Continue with Google'}</button>
        <p class="small muted">Use your own Google account${user ? ` (signed in as ${esc(user.email)})` : ''}.</p>
        ${legalLinks()}
      </div>` },

    /* H1: helper home */
    'h-home': { title: () => link && link.status === 'active' ? `Helping ${esc(motherName)}` : 'NextCheck', helperOnly: true, html: () => {
      if (!link || link.status === 'removed') return `<div class="empty">${ic('lock', 'i-lg')}<h1 class="h-card">You no longer have access</h1><p>The mother has removed you as a helper.</p><button class="btn btn-secondary" data-action="signout">Sign out</button></div>`;
      if (!preg) return `<div class="empty"><p>No test plan yet.</p></div>`;
      const st = status(), day = testDay(), t = currentTest();
      return `
        <section class="test-card" aria-labelledby="h-next">
          <div class="meta"><span class="label" id="h-next">${esc(motherName)}'s next test</span>${pill(st)}</div>
          <div class="big-date">${st === 'paused' ? '—' : fmt(day)}</div>
          <p class="muted">${st === 'paused' ? 'Her plan is paused during pregnancy.' : 'Morning, about 3 hours away from the baby.'}</p>
          ${st === 'paused' || !t ? '' : `<div class="actions">
            <button class="btn ${t.helper_covering ? 'btn-secondary' : 'btn-primary'}" data-action="toggle-cover" aria-pressed="${t.helper_covering}">${t.helper_covering ? `${ic('check')} You'll look after the baby` : "I'll look after the baby that day"}</button>
            <button class="btn btn-secondary" data-action="ics-helper">${ic('calendar')} Add to my calendar</button></div>`}
        </section>
        <button class="btn btn-ghost" data-go="h-guide">${ic('book')} What is this test?</button>
        ${link.share_results ? `<div class="card stack"><h2 class="h-card">Her results</h2>${results.length ? results.map(r => `<p>${fmt(parse(r.test_date))}: doctor said <strong>${esc(r.doctor_said)}</strong></p>`).join('') : '<p class="muted">No results yet.</p>'}</div>`
          : `<div class="banner banner-note">${ic('lock')}<span>${esc(motherName)} keeps her results private.</span></div>`}
        <button class="btn btn-ghost" data-action="signout">Sign out</button>`;
    } },
    'h-guide': { title: 'The test guide', back: 'h-home', html: () => `<h1 class="h-screen">About ${esc(motherName)}'s test</h1>${guideHtml('helper')}` },

    /* P1, P2 */
    privacy: { title: 'Privacy Policy', back: () => lastRoute, html: () => `
      <div class="banner banner-note">${ic('doc')}<span>Student-project draft, not legal advice.</span></div>
      <h1 class="h-screen">Privacy Policy</h1>
      <div class="card stack small">
        <p><strong>What we collect:</strong> your name and Google email, your baby's birth date, how your sugar was managed in pregnancy, your test dates, and what your doctor told you. Test numbers only if you add them.</p>
        <p><strong>Why:</strong> to work out your test dates, remind you, and keep your history for future doctors.</p>
        <p><strong>Who can see it:</strong> only you. A helper you invite sees your test dates and the test guide, and your results only if you turn on sharing.</p>
        <p><strong>Where it is stored:</strong> on Supabase servers in Mumbai, India.</p>
        <p><strong>How long:</strong> until you delete it. Settings › Delete my account and data removes everything at once.</p>
        <p><strong>What we never do:</strong> show ads, sell data, or use third-party trackers.</p>
        <p><strong>Contact:</strong> privacy@nextcheck.example</p>
      </div>` },
    terms: { title: 'Terms of use', back: () => lastRoute, html: () => `
      <div class="banner banner-note">${ic('doc')}<span>Student-project draft, not legal advice.</span></div>
      <h1 class="h-screen">Terms of use</h1>
      <div class="card stack small">
        <p>NextCheck explains your follow-up sugar tests and reminds you about them. It does not give medical advice or diagnose. Always follow your doctor.</p>
        <p>NextCheck is for adults 18 and over.</p>
        <p>You choose whether to invite a helper and can remove them at any time. You are responsible for whom you invite.</p>
        <p>You can stop using NextCheck and delete your data at any time.</p>
      </div>` }
  };

  /* ---------- Render ---------- */
  function go(r) {
    if ((r === 'privacy' || r === 'terms') && route !== 'privacy' && route !== 'terms') lastRoute = route;
    route = r; render();
    const v = document.getElementById('view'); v.focus({ preventScroll: true }); window.scrollTo(0, 0);
  }

  function render() {
    const sc = screens[route];
    const top = document.getElementById('topbar'), nav = document.getElementById('bottomnav'), v = document.getElementById('view');
    const title = typeof sc.title === 'function' ? sc.title() : (sc.title || '');
    const back = typeof sc.back === 'function' ? sc.back() : sc.back;
    top.hidden = !!sc.bare;
    top.innerHTML = `${back ? `<button class="icon-btn" data-go="${back}" aria-label="Back">${ic('back')}</button>` : ''}
      <span class="title">${title}</span>${sc.settings ? `<button class="icon-btn" data-go="settings" aria-label="Settings">${ic('settings')}</button>` : ''}`;
    v.innerHTML = sc.html();
    v.classList.remove('screen-in'); void v.offsetWidth; v.classList.add('screen-in');
    nav.hidden = !sc.nav;
    nav.innerHTML = [['home', 'home', 'Home'], ['guide', 'book', 'Test guide'], ['history', 'list', 'History']]
      .map(([r, i, l]) => `<button data-go="${r}" ${sc.nav === r ? 'aria-current="page"' : ''}>${ic(i)}${l}</button>`).join('');
    bind();
  }

  /* ---------- Forms ---------- */
  function bind() {
    const v = document.getElementById('view');
    const f = id => v.querySelector('#' + id);

    f('setup-form') && (f('setup-form').onsubmit = async e => {
      e.preventDefault();
      const b = f('f-birth').value;
      if (!b) return showErr('e-birth', "Add your baby's birth date.");
      if (parse(b) > today()) return showErr('e-birth', "The birth date can't be in the future.");
      const name = f('f-name').value.trim(), treat = (v.querySelector('input[name=treat]:checked') || {}).value || 'Not sure';
      if (!preg) { draft = { name, birth: b, treat }; return go('consent'); }
      const btn = e.submitter;
      const ok = await save(btn, async () => {
        const p = await sb.from('profiles').update({ display_name: name || profile.display_name }).eq('id', user.id); if (p.error) throw p.error;
        const q = await sb.from('pregnancies').update({ baby_birth_date: b, gdm_treatment: treat }).eq('id', preg.id); if (q.error) throw q.error;
        if (isFirstTest() && currentTest()) {   // R1: first test follows the birth date
          const t = await sb.from('tests').update({ due_date: iso(addDays(parse(b), 42)) }).eq('id', currentTest().id); if (t.error) throw t.error;
        }
      });
      if (ok) { await load(); go('home'); toast('Your details are saved.'); }
    });

    f('consent-form') && (f('consent-form').onsubmit = async e => {
      e.preventDefault();
      showErr('e-adult', ''); showErr('e-consent', '');
      if (!f('f-adult').checked) return showErr('e-adult', UNDER_18);
      if (!f('f-consent').checked) return showErr('e-consent', 'Please tick the box to continue.');
      if (!draft) return go('setup');
      const now = new Date().toISOString();
      const ok = await save(e.submitter, async () => {
        const p = await sb.from('profiles').upsert({ id: user.id, role: 'mother', display_name: draft.name || 'there', adult_confirmed_at: now, consent_at: now }); if (p.error) throw p.error;
        const q = await sb.from('pregnancies').insert({ mother_id: user.id, baby_birth_date: draft.birth, gdm_treatment: draft.treat }).select().single(); if (q.error) throw q.error;
        const t = await sb.from('tests').insert({ pregnancy_id: q.data.id, mother_id: user.id, due_date: iso(addDays(parse(draft.birth), 42)) }); if (t.error) throw t.error;
      });
      if (ok) { draft = null; local.set('nc-cal', 'setup'); track('setup_completed'); await load(); go('home'); toast('Your test plan is ready.'); }
    });

    f('plan-form') && (f('plan-form').onsubmit = async e => {
      e.preventDefault();
      const d = f('f-plan').value;
      if (!d) return showErr('e-plan', 'Choose a test day.');
      if (parse(d) < today()) return showErr('e-plan', 'Choose today or a later day.');
      const ok = await save(e.submitter, async () => { const r = await sb.from('tests').update({ planned_date: d }).eq('id', currentTest().id); if (r.error) throw r.error; });
      if (ok) { track('test_planned'); await load(); go('plan'); toast(`Planned for ${fmt(parse(d))}.`); }
    });

    if (f('log-form')) {
      const next = f('f-next'), tdate = f('f-tdate');
      const suggest = () => {
        const said = (v.querySelector('input[name=said]:checked') || {}).value;
        if (said === 'Normal' && tdate.value) { next.value = iso(addYears(parse(tdate.value), 1)); f('h-next').textContent = 'One year later, as the guideline says. Change it if your doctor gave another date.'; }
        else if (said) { next.value = ''; f('h-next').textContent = 'Add the date your doctor gave you for the next test.'; }
      };
      v.querySelectorAll('input[name=said]').forEach(r => r.onchange = suggest); tdate.onchange = suggest;
      f('log-form').onsubmit = async e => {
        e.preventDefault();
        ['e-tdate', 'e-said', 'e-vals', 'e-next'].forEach(id => showErr(id, ''));
        const said = (v.querySelector('input[name=said]:checked') || {}).value;
        let ok = true;
        if (!tdate.value) { showErr('e-tdate', 'Add the date of your test.'); ok = false; }
        else if (parse(tdate.value) > today()) { showErr('e-tdate', "The test date can't be in the future."); ok = false; }
        if (!said) { showErr('e-said', 'Choose what your doctor said.'); ok = false; }
        const vals = [f('f-fast').value.trim(), f('f-2h').value.trim()];
        if (vals.some(x => x && !/^\d{2,3}$/.test(x))) { showErr('e-vals', 'Type numbers only, as written on your report (for example 92).'); ok = false; }
        if (!next.value) { showErr('e-next', said && said !== 'Normal' ? 'Add the date your doctor gave you.' : 'Add your next test date.'); ok = false; }
        else if (tdate.value && next.value <= tdate.value) { showErr('e-next', 'The next test must be after this one.'); ok = false; }
        if (!ok) return;
        const saved = await save(e.submitter, async () => {
          const r = await sb.from('results').insert({ test_id: currentTest().id, mother_id: user.id, test_date: tdate.value, doctor_said: said,
            fasting_value: vals[0] || null, two_hour_value: vals[1] || null, doctor_note: f('f-note').value.trim() || null, next_test_date: next.value });
          if (r.error) throw r.error;
          const t = await sb.from('tests').insert({ pregnancy_id: preg.id, mother_id: user.id, due_date: next.value, source: said === 'Normal' ? 'guideline' : 'doctor' });
          if (t.error) throw t.error;
        });
        if (saved) { local.set('nc-cal', said === 'Normal' ? 'yearly' : 'setup'); track('result_logged'); await load(); go('saved'); }
      };
    }

    f('invite-form') && (f('invite-form').onsubmit = async e => {
      e.preventDefault();
      const name = f('f-hname').value.trim();
      if (!name) return showErr('e-hname', 'Add a name so you know who is helping.');
      const code = Array.from(crypto.getRandomValues(new Uint8Array(9)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
      const win = window.open('', '_blank');   // opened inside the tap, so the browser allows it
      const ok = await save(e.submitter, async () => {
        const r = await sb.from('helper_links').insert({ mother_id: user.id, relationship: (v.querySelector('input[name=rel]:checked') || {}).value,
          helper_name: name, invite_code: code, invite_expires_at: new Date(Date.now() + 7 * 864e5).toISOString() }).select().single();
        if (r.error) throw r.error; link = r.data;
      });
      if (ok) { if (win) win.location = wa(inviteText()); track('helper_invited'); await load(); go('home'); toast(`Invite ready for ${name}.`); }
      else if (win) win.close();
    });

    f('f-share') && (f('f-share').onchange = async e => {
      const val = e.target.checked;
      const ok = await save(null, async () => { const r = await sb.from('helper_links').update({ share_results: val }).eq('id', link.id); if (r.error) throw r.error; });
      if (ok) { link.share_results = val; toast(val ? 'Results shared.' : 'Results are private again.'); } else e.target.checked = !val;
    });

    f('restart-form') && (f('restart-form').onsubmit = async e => {
      e.preventDefault();
      const b = f('f-newbirth').value;
      if (!b) return showErr('e-newbirth', "Add the new baby's birth date.");
      if (parse(b) > today()) return showErr('e-newbirth', "The birth date can't be in the future.");
      if (b <= preg.baby_birth_date) return showErr('e-newbirth', "This must be after your last baby's birth date.");
      const ok = await save(e.submitter, async () => {
        const c = await sb.from('pregnancies').update({ status: 'closed' }).eq('id', preg.id); if (c.error) throw c.error;
        const q = await sb.from('pregnancies').insert({ mother_id: user.id, baby_birth_date: b, gdm_treatment: preg.gdm_treatment }).select().single(); if (q.error) throw q.error;
        const t = await sb.from('tests').insert({ pregnancy_id: q.data.id, mother_id: user.id, due_date: iso(addDays(parse(b), 42)) }); if (t.error) throw t.error;
      });
      if (ok) { local.set('nc-cal', 'setup'); await load(); go('home'); toast('Your new test plan is ready.'); }
    });
  }

  /* ---------- Taps ---------- */
  document.addEventListener('click', async e => {
    const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); return; }
    const a = e.target.closest('[data-action]'); if (!a) return;
    e.preventDefault();
    const acts = {
      google: async () => {
        const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
        if (error) { const m = document.getElementById('signin-msg'); if (m) { m.hidden = false; m.textContent = 'Sign-in did not start. Try again.'; } }
      },
      'helper-accept': async () => {
        const tick = document.getElementById('f-hadult');
        if (!tick || !tick.checked) return showErr('e-hadult', UNDER_18);
        if (!user) {   // sign in first; the invite code waits in this browser
          const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
          if (error) toast('Sign-in did not start. Try again.');
          return;
        }
        if (profile && profile.role === 'mother') return showErr('e-hadult', "This Google account is a mother's account. Sign out and use another Google account to be a helper.");
        const code = local.get('nc-join');
        const ok = await save(a, async () => {
          if (!profile) {
            const p = await sb.from('profiles').insert({ id: user.id, role: 'helper', display_name: (user.user_metadata && user.user_metadata.full_name) || '', adult_confirmed_at: new Date().toISOString(), consent_at: new Date().toISOString() });
            if (p.error) throw p.error;
          }
          const r = await sb.rpc('accept_invite', { code });
          if (r.error) { const err = new Error(r.error.message); err.invite = true; throw err; }
        }).catch(() => false);
        local.set('nc-join', null);
        if (ok) { track('helper_joined'); await load(); toast("You're now a helper."); }
        else { await load(); showErr('e-hadult', 'This invite has been used or has expired. Ask her to send a new one.'); }
      },
      'cal-add': () => { downloadIcs(dueDate(), 'mother', local.get('nc-cal') === 'yearly'); local.set('nc-cal', null); render(); },
      'cal-dismiss': () => { local.set('nc-cal', null); render(); },
      'ics-mother': () => { const t = currentTest(); downloadIcs(parse(t.planned_date || t.due_date), 'mother', false); },
      'ics-helper': () => downloadIcs(testDay(), 'helper', false),
      'cancel-invite': async () => {
        const ok = await save(a, async () => { const r = await sb.from('helper_links').delete().eq('id', link.id); if (r.error) throw r.error; });
        if (ok) { link = null; await load(); go('home'); toast('Invite cancelled.'); }
      },
      'remove-helper': () => confirmSheet({ title: `Remove ${helperLabel()}?`, body: 'They will lose access to your test dates straight away. You can invite someone again later.', ok: 'Remove helper', danger: true }, async () => {
        const ok = await save(null, async () => { const r = await sb.from('helper_links').update({ status: 'removed' }).eq('id', link.id); if (r.error) throw r.error; });
        if (ok) { link = null; await load(); go('home'); toast('Helper removed.'); }
      }),
      'toggle-cover': async () => {
        const t = currentTest(), val = !t.helper_covering;
        const ok = await save(a, async () => { const r = await sb.rpc('set_helper_covering', { t: t.id, covering: val }); if (r.error) throw r.error; });
        if (ok) { if (val) track('helper_covering'); await load(); toast(val ? `${motherName} will see that you'll look after the baby.` : 'Removed.'); }
      },
      pause: async () => {
        const ok = await save(a, async () => {
          const r = await sb.from('pregnancies').update({ status: 'paused' }).eq('id', preg.id); if (r.error) throw r.error;
          if (currentTest()) { const t = await sb.from('tests').update({ planned_date: null }).eq('id', currentTest().id); if (t.error) throw t.error; }
        });
        if (ok) { await load(); go('home'); toast('Your plan is paused.'); }
      },
      print: () => window.print(),
      signout: async () => { await sb.auth.signOut(); user = profile = preg = link = null; tests = results = []; go('welcome'); },
      delete: () => confirmSheet({ title: 'Delete your account and data?', body: 'Your details, test dates, results and helper link will be deleted. This cannot be undone.', ok: 'Delete everything', danger: true }, async () => {
        const ok = await save(null, async () => { const r = await sb.rpc('delete_my_account'); if (r.error) throw r.error; });
        if (ok) { await sb.auth.signOut(); local.set('nc-cal', null); user = profile = preg = link = null; tests = results = []; go('welcome'); toast('Your data has been deleted.'); }
      })
    };
    if (acts[a.dataset.action]) await acts[a.dataset.action]();
  });

  /* ---------- Start ---------- */
  (async () => {
    const params = new URLSearchParams(location.search);
    if (params.get('join')) { local.set('nc-join', params.get('join')); params.delete('join'); }
    if (!configured) return go('not-configured');
    if (params.get('error_description')) toast('Sign-in was cancelled. Try again when you\'re ready.');
    try {
      // let supabase-js finish the Google sign-in (?code=...), then clean the address bar
      await sb.auth.getSession();
      if (params.has('code') || params.has('error') || location.search.includes('join=')) history.replaceState(null, '', location.pathname);
      await load();
    } catch (e) { console.error(e); go('welcome'); toast('Still loading. Check your internet connection.'); }
    sb.auth.onAuthStateChange((evt) => { if (evt === 'SIGNED_OUT') { user = null; } });
  })();
})();
