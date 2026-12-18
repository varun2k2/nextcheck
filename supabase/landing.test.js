const { JSDOM } = require('jsdom'); const fs = require('fs'), path = require('path'); const root = process.argv[2];
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
async function open(lang, opts = {}) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link[^>]*>/g, '');
  const w = new JSDOM(html, { url: 'https://nextcheck.test/', runScripts: 'outside-only', pretendToBeVisual: true }).window;
  if (!opts.noIO) w.IntersectionObserver = class { constructor(cb) { this.cb = cb; w.__io = this; w.__els = []; } observe(el) { w.__els.push(el); } unobserve() {} disconnect() {} };
  w.scrollTo = () => {}; w.localStorage.setItem('nc3-a', JSON.stringify({ lang }));
  w.NCDB = { load: async () => ({ kind: 'none' }), onAuth: () => {}, log: async () => {}, session: async () => null };
  for (const f of ['js/art.js', 'js/i18n.js', 'js/core.js', 'js/shell-a.js']) w.eval(fs.readFileSync(path.join(root, f), 'utf8'));
  await wait(80); return w;
}
(async () => {
  const w = await open('en'), d = w.document, txt = d.body.textContent;
  ok(d.body.dataset.route === 'welcome' && !!d.querySelector('.lp'), 'signed-out visitors land on the landing page');
  ok(d.querySelectorAll('.lp-sec').length === 6 && d.querySelector('.lp-hero') && d.querySelector('.lp-foot'), 'hero, banner, 5 more sections and footer are there');
  ok(d.querySelectorAll('.lp-steps li').length === 3 && d.querySelectorAll('.lp-feat').length === 5 && d.querySelectorAll('.lp-checks li').length === 4, '3 steps, 5 features, 4 privacy points');
  ok(!/pregnant again/i.test(d.body.textContent), 'no "Pregnant again" on the landing page');
  ok(!/test reminders here by SMS/.test(d.body.textContent), 'landing page makes no reminder promise');
  ok(!/reminds? you|and reminds/i.test(d.body.textContent), 'landing page does not say NextCheck reminds her');
  ok(/2018 guideline/.test(txt) && /19 to 54/.test(txt) && /does not diagnose/.test(txt), 'facts and the not-a-diagnosis note show');
  ok(!/lp_[a-z0-9_]+/.test(txt), 'no raw word keys on the page');
  ok(d.querySelectorAll('h1').length === 1, 'exactly one main heading');
  const go = async (sel, want, role) => { const w2 = await open('en'); w2.document.querySelector(sel).click(); await wait(); return w2.document.body.dataset.route === want && (!role || w2.NC.S.authRole === role); };
  ok(await go('.lp-hero [data-action="start-signup"]', 'signup'), 'Create an account opens sign-up');
  ok(await go('.lp-top [data-action="to-login"]', 'login', 'mother'), 'top Log in opens mother log-in');
  ok(await go('.lp-qr', 'qr-pick'), 'QR button opens the code screen');
  ok(await go('.lp-split [data-action="to-login"]', 'login', 'clinician'), 'care team button opens care team log-in');
  ok(await go('.lp-end [data-action="start-signup"]', 'signup'), 'bottom Create an account opens sign-up');
  ok(await go('.lp-foot [data-page="page-privacy"]', 'page-privacy'), 'footer Privacy link works');
  const h = await open('hi'), ht = h.document.querySelector('.lp').textContent;
  ok(/आपका डेटा, आपका/.test(ht) && /अंग्रेज़ी और हिन्दी/.test(ht) && h.document.documentElement.lang === 'hi', 'Hindi landing page shows Hindi words');
  const enLeft = ['Why this test matters', 'How NextCheck helps', 'Everything for test day', 'For doctors and nurses', 'Start your plan today'].filter(s => ht.includes(s));
  ok(enLeft.length === 0, 'no English section titles left in Hindi' + (enLeft.length ? ': ' + enLeft : ''));
  const css = fs.readFileSync(path.join(root, 'css/v3.css'), 'utf8');
  ok(/body\[data-route="welcome"\] \.app \{ max-width: none; \}/.test(css) && /@media \(min-width: 720px\)/.test(css), 'wide on desktop, single column on phones (CSS rules present)');
  // Motion: sections fade in as they scroll into view; nothing stays hidden if the browser cannot observe scrolling
  { const w = await open('en'), els = w.document.querySelectorAll('.lp-reveal');
    ok(els.length >= 10 && [...els].every(e => !e.classList.contains('in')), 'landing: sections wait to be revealed (' + els.length + ' elements)');
    ok(!w.document.querySelector('.lp-hero .lp-reveal'), 'landing: the hero is not hidden waiting for a scroll');
    w.__io.cb(w.__els.map(el => ({ target: el, isIntersecting: true })), w.__io);
    ok([...els].every(e => e.classList.contains('in')), 'landing: scrolling into view reveals them');
    const w2 = await open('en', { noIO: true }); ok(w2.document.querySelectorAll('.lp-reveal').length === 0, 'landing: without scroll observing, everything stays visible'); }
  ok(/@keyframes lp-rise/.test(css) && /\.lp-reveal\.in/.test(css) && /prefers-reduced-motion/.test(fs.readFileSync(path.join(root, 'css/components.css'), 'utf8')), 'landing: animation CSS present, and "reduce motion" switches animations off');
  // Drawings: an animated mother-and-baby in the hero and a second one lower down, inline SVG (nothing to download), with words for screen readers in both languages
  { const w = await open('en'), d = w.document, h = d.querySelector('.lp-hero svg.art-hero'), sec = d.querySelector('.lp-why-grid svg.art-why');
    ok(h && h.getAttribute('role') === 'img' && h.getAttribute('aria-label').length > 10 && d.querySelectorAll('.lp-hero img, .lp-why-grid img').length === 0, 'landing: the hero shows the mother-and-baby drawing (inline, described for screen readers, no image files)');
    ok(sec && sec.getAttribute('role') === 'img' && sec.getAttribute('aria-label').length > 10, 'landing: the second drawing sits beside "Why this test matters"');
    ok(/42 days/.test(d.querySelector('.lp-hero').textContent), 'landing: the "42 days" badge is still on the hero');
    ok(h.querySelector('.a-wave') && h.querySelector('.a-blink') && h.querySelector('.a-heart') && sec.querySelector('.a-bob') && sec.querySelector('.a-cloud'), 'landing: the drawings have their moving parts (wave, blink, hearts, bobbing baby, clouds)');
    const wh = await open('hi'), hl = wh.document.querySelector('.lp-hero svg.art-hero').getAttribute('aria-label'); ok(hl !== h.getAttribute('aria-label') && /[ऀ-ॿ]/.test(hl), 'landing: the drawing description is in Hindi on the Hindi page'); }
  // Banner: mothers and babies, a hospital, a doctor greeting a mother (one wide drawing under the hero)
  { for (const lang of ['en', 'hi']) { const w = await open(lang), d = w.document, sec = d.querySelector('.lp-banner-sec'), svg = sec && sec.querySelector('svg.art-banner');
      ok(sec && sec.previousElementSibling === d.querySelector('.lp-hero') && sec.querySelector('h2') && sec.querySelector('h2').textContent.trim().length > 5, 'landing (' + lang + '): a banner section with a heading sits right under the hero');
      ok(svg && svg.getAttribute('role') === 'img' && svg.getAttribute('aria-label').length > 20 && sec.querySelectorAll('img').length === 0, 'landing (' + lang + '): the banner is an inline drawing with a description for screen readers');
      if (lang === 'en') ok(svg.querySelector('.a-win') && svg.querySelector('.a-cross') && svg.querySelectorAll('.a-p').length >= 4 && svg.querySelector('.a-cloud') && svg.querySelector('.a-flag'), 'landing: the banner has its moving parts (windows, cross, people, clouds, flag)'); } }
  ok(/@keyframes a-wave/.test(css) && /@keyframes a-bob/.test(css) && /@keyframes a-heartup/.test(css), 'landing: drawing animation CSS present');
  ok(!fs.existsSync(path.join(root, 'images')), 'landing: no photo files in the project');
  console.log(`\n${pass} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
})();
