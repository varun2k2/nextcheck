const { JSDOM } = require('jsdom'); const fs = require('fs'), path = require('path'); const root = process.argv[2];
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
async function open(lang, opts = {}) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link[^>]*>/g, '');
  const w = new JSDOM(html, { url: 'https://nextcheck.test/', runScripts: 'outside-only', pretendToBeVisual: true }).window;
  if (!opts.noIO) w.IntersectionObserver = class { constructor(cb) { this.cb = cb; w.__io = this; w.__els = []; } observe(el) { w.__els.push(el); } unobserve() {} disconnect() {} };
  w.scrollTo = () => {}; w.localStorage.setItem('nc3-a', JSON.stringify({ lang }));
  w.NCDB = { load: async () => ({ kind: 'none' }), onAuth: () => {}, log: async () => {}, session: async () => null };
  for (const f of ['js/art.js', 'js/i18n.js', 'js/faq.js', 'js/core.js', 'js/shell-a.js']) w.eval(fs.readFileSync(path.join(root, f), 'utf8'));
  await wait(80); return w;
}
(async () => {
  const w = await open('en'), d = w.document, txt = d.body.textContent;
  ok(d.body.dataset.route === 'welcome' && !!d.querySelector('.lp'), 'signed-out visitors land on the landing page');
  ok(d.querySelectorAll('.lp-shots .lp-shot').length === 4 && [...d.querySelectorAll('.lp-shots .lp-shot')].every(e => e.getAttribute('role') === 'img' && e.getAttribute('aria-label').length > 20) && !d.querySelector('.lp-roles'), 'four real design screens in a row, each described; the Who is with you section is gone');
  { const im = d.querySelector('.lp-hero-vis img.lp-hmb'); ok(im && im.alt.length > 20 && /img\/mother-baby\.jpg$/.test(im.getAttribute('src')) && fs.existsSync(path.join(root, 'img/mother-baby.jpg')), 'the mother-and-baby picture is in the hero, with a description, and the file exists'); }
  ok(d.querySelectorAll('.lp-sec').length === 4 && d.querySelector('.lp-hero') && d.querySelector('.lp-foot'), 'hero, 4 sections and footer are there');
  ok(d.querySelectorAll('.lp-checks li').length === 4, '4 privacy points');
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
  ok(/आपका डेटा, आपका/.test(ht) && /आपकी 6 हफ़्ते की जाँच/.test(ht) && h.document.documentElement.lang === 'hi', 'Hindi landing page shows Hindi words');
  const enLeft = ['Why this test matters', 'How NextCheck helps', 'Everything for test day', 'For doctors and nurses', 'Start your plan today'].filter(s => ht.includes(s));
  ok(enLeft.length === 0, 'no English section titles left in Hindi' + (enLeft.length ? ': ' + enLeft : ''));
  const css = fs.readFileSync(path.join(root, 'css/v3.css'), 'utf8');
  ok(/body\[data-route="welcome"\] \.app \{ max-width: none; \}/.test(css) && /@media \(min-width: 720px\)/.test(css), 'wide on desktop, single column on phones (CSS rules present)');
  // Motion: sections fade in as they scroll into view; nothing stays hidden if the browser cannot observe scrolling
  { const w = await open('en'), els = w.document.querySelectorAll('.lp-reveal');
    ok(els.length >= 8 && [...els].every(e => !e.classList.contains('in')), 'landing: sections wait to be revealed (' + els.length + ' elements)');
    ok(!w.document.querySelector('.lp-hero .lp-reveal'), 'landing: the hero is not hidden waiting for a scroll');
    w.__io.cb(w.__els.map(el => ({ target: el, isIntersecting: true })), w.__io);
    ok([...els].every(e => e.classList.contains('in')), 'landing: scrolling into view reveals them');
    const w2 = await open('en', { noIO: true }); ok(w2.document.querySelectorAll('.lp-reveal').length === 0, 'landing: without scroll observing, everything stays visible'); }
  ok(/@keyframes lp-rise/.test(css) && /\.lp-reveal\.in/.test(css) && /prefers-reduced-motion/.test(fs.readFileSync(path.join(root, 'css/components.css'), 'utf8')), 'landing: animation CSS present, and "reduce motion" switches animations off');
  // Luma look: hero with an arch, a phone mock-up and chips (no photo, no cartoon); nav links scroll to real sections; no cartoon drawings left on the page
  { for (const lang of ['en', 'hi']) { const w = await open(lang), d = w.document, vis = d.querySelector('.lp-hero-vis');
      ok(vis && vis.querySelector('.lp-arch') && vis.querySelector('.lp-hshot') && vis.querySelector('.lp-hshot').getAttribute('role') === 'img' && vis.querySelector('.lp-hshot').getAttribute('aria-label').length > 20 && vis.querySelectorAll('.lp-chips > span').length === 3, 'landing (' + lang + '): hero shows an arch, a real design screen (described for screen readers) and 3 chips');
      const links = [...d.querySelectorAll('.lp-nav button')];
      ok(links.length === 3 && links.every(b => b.textContent.trim().length > 3 && d.getElementById(b.dataset.target)), 'landing (' + lang + '): the 3 nav links point at sections that exist');
      ok(d.querySelectorAll('svg.art').length === 0 && !d.querySelector('.lp-feat') && !d.querySelector('.lp-steps'), 'landing (' + lang + '): no cartoon drawings on the page');
      if (lang === 'hi') ok(/[ऀ-ॿ]/.test(links[0].textContent), 'landing: nav links are in Hindi on the Hindi page'); } }
  ok(/@keyframes a-wave/.test(css) && /@keyframes a-bob/.test(css) && /@keyframes a-heartup/.test(css), 'landing: drawing animation CSS present');
  ok(/^images\/\s*$/m.test(fs.readFileSync(path.join(root, '.gitignore'), 'utf8')), 'landing: the images/ folder (design references) is git-ignored so it is never published');
  console.log(`\n${pass} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
})();
