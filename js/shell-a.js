/* Version A: "Dashboard". Bottom tabs (Today, Guide, History); Today is a dashboard of stat cards
   (from the Stitch Patient Dashboard), with Test plan and Get ready as cards. */
(() => {
  const { t, esc, ms, stat, pill } = NC;
  const tabs = r => `${[['home', 'today', 'nav_today'], ['guide', 'menu_book', 'nav_guide'], ['history', 'history', 'nav_history']].map(([go, icon, k]) =>
    `<button data-go="${go}" ${r === go ? 'aria-current="page"' : ''}><span class="ico" aria-hidden="true"><span class="ms">${icon}</span></span>${t(k)}</button>`).join('')}`;

  function home() {
    const m = NC.M(), st = NC.statusOf(m), day = NC.dayOf(m), t0 = NC.today(), left = NC.diffDays(t0, day), nv = NC.vaxOf(m), lr = NC.lastOf(m);
    const planned = m.plannedDate && NC.parse(m.plannedDate) >= t0, done = NC.prepDone(m).length;
    const banner = st === 'paused' ? `<div class="banner banner-info"><span class="icon">${ms('pause_circle')}</span><span>${t('paused_banner')}</span></div>`
      : st === 'due' ? `<div class="banner banner-caution"><span class="icon">${ms('schedule')}</span><span>${t('rem_due')}</span></div>`
      : st === 'overdue' ? `<div class="banner banner-caution"><span class="icon">${ms('schedule')}</span><span>${t('rem_over')}</span></div>`
      : left <= 14 ? `<div class="banner banner-caution"><span class="icon">${ms('schedule')}</span><span>${t('rem_upcoming', { n: left })}</span></div>` : '';
    const first = NC.firstOf(m) ? t('first_name') : t('yearly');
    const big = st === 'paused' ? `<span class="hm-word">${t('st_paused')}</span>`
      : left > 0 ? `<b class="hm-num">${left}</b><span class="hm-unit">${t('days_to_go')}</span>`
      : `<span class="hm-word">${left === 0 ? t('today') : t('now')}</span>`;
    const lines = st === 'paused' ? `<p class="hm-line">${t('your_plan')} · ${t('restarts')}</p>`
      : `<p class="hm-line"><b>${t('next_test')}:</b> ${NC.fmtShort(day)} · ${first}</p><p class="hm-line muted">${planned ? t('you_picked') : t('guideline_date')}</p>`
        + (nv ? `<p class="hm-line"><b>${t('vax')}:</b> ${NC.fmtShort(nv.date)} · ${t('vax_sub', { w: nv.weeks })}</p>` : lr ? `<p class="hm-line"><b>${t('last_result')}:</b> ${NC.saidWord(lr.doctorSaid)} · ${NC.fmtShort(NC.parse(lr.testDate))}</p>` : '');
    const row = (go, icon, title, sub) => `<button class="hm-row" data-go="${go}"><span class="hm-ri" aria-hidden="true">${ms(icon)}</span><span><b>${title}</b><small>${sub}</small></span><span class="hm-chev" aria-hidden="true">${ms('chevron_right')}</span></button>`;
    return `<section class="hm-head"><div><h1 class="hm-h">${NC.greet()}, ${esc(m.name)}</h1><p class="hm-pill">${t('baby_is', { a: NC.babyAge(m.birthDate) })} · ${NC.treatWord(m.treatment)}</p></div>
        <button class="fl-avatar" data-go="settings" aria-label="${t('settings')}">${esc(m.name).charAt(0)}</button></section>
      ${banner}
      <article class="hm-hero"><header>${st === 'paused' ? t('your_plan') : t('next_test')}${st === 'paused' ? '' : pill(st)}</header><div class="hm-body"><p class="hm-big">${big}</p>${lines}</div></article>
      <h2 class="hm-sec">${t('hm_quick')}</h2>
      <div class="hm-acts${st === 'paused' ? '' : ' two'}">${st === 'paused'
        ? `<button class="hm-act" data-go="pregnant"><span class="hm-ai" aria-hidden="true">${ms('child_friendly')}</span>${t('restart')}</button>`
        : `<button class="hm-act" data-go="prep"><span class="hm-ai" aria-hidden="true">${ms('checklist')}</span>${t('prep_card')}</button>
           <button class="hm-act" data-go="result"><span class="hm-ai" aria-hidden="true">${ms('add')}</span>${t('add_result')}</button>`}</div>
      ${st === 'paused' ? '' : `<h2 class="hm-sec">${t('hm_ask')}</h2><div class="hm-qs">${['as_s1', 'as_s2', 'as_s3', 'as_s4', 'as_s5'].map(k => `<button type="button" class="hm-q" data-action="ask" data-q="${esc(t(k))}">${ms('chat_bubble')}<span>${t(k)}</span></button>`).join('')}</div>
      <h2 class="hm-sec">${t('hm_plan')}</h2><div class="hm-list">
        ${row('plan', 'clinical_notes', t('plan_card'), t('plan_card_sub'))}${row('prep', 'checklist', t('prep_card'), t('prep_card_sub', { n: done, m: NC.PREP.length }))}${row('assistant', 'chat', t('as_title'), t('as_cta_b'))}</div>
      <section class="card card-accent stack hm-share"><div class="sec-head"><div><h2 class="h-card">${t('share_wa')}</h2><p class="small">${t('share_wa_sub')}</p></div>${ms('family_restroom').replace('class="ms"', 'class="ms sec-ic"')}</div>${NC.waShareBtn()}</section>`}`;
  }

  NC.start({
    key: 'nc3-a', isRoot: r => r === 'guide' || r === 'history',
    bottomnav: r => ['home', 'guide', 'history'].includes(r) ? tabs(r) : '',
    screens: { home: { bare: true, html: home } }
  });
})();
