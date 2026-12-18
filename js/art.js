/* Landing page illustrations: two animated SVG drawings (a mother holding her baby, and a mother lifting her baby into the sky).
   They are inline SVG, so there is nothing to download. The motion is CSS (see the end of css/v3.css) and is switched off by "reduce motion".
   Each function takes the words a screen reader should say. */
(() => {
  const q = s => String(s || '').replace(/"/g, '&quot;');

  const hero = label => `<svg class="art art-hero" viewBox="0 0 300 450" role="img" aria-label="${q(label)}" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="lpBg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9e8e0"/><stop offset="1" stop-color="#f1fbf8"/></linearGradient></defs>
<rect width="300" height="450" fill="url(#lpBg1)"/>
<g class="a-sun"><circle cx="236" cy="92" r="54" fill="#ffd27a" opacity=".3"/><circle cx="236" cy="92" r="34" fill="#ffc45e"/></g>
<path class="a-leaf a-leaf-l" d="M-14 450 C4 384 38 346 78 334 C80 384 56 424 22 450 Z" fill="#5bbd97"/>
<path class="a-leaf a-leaf-l" d="M-6 450 C10 410 30 388 52 376 C50 408 34 430 14 450 Z" fill="#3fa27d"/>
<path class="a-leaf a-leaf-r" d="M314 450 C296 384 262 346 222 334 C220 384 244 424 278 450 Z" fill="#5bbd97"/>
<g class="a-mom">
<path d="M70 212 C60 122 110 96 142 96 C186 96 224 130 213 218 C216 272 224 304 200 336 L82 336 C60 304 72 264 70 212 Z" fill="#2a1913"/>
<path d="M30 450 L30 354 C30 314 66 294 104 290 L180 290 C220 294 258 314 258 354 L258 450 Z" fill="#e0518f"/>
<path d="M50 326 C82 298 132 294 170 314 L152 450 L42 450 C38 402 38 362 50 326 Z" fill="#f4a6c8"/>
<g fill="#e0518f" opacity=".75"><circle cx="76" cy="352" r="5"/><circle cx="112" cy="332" r="5"/><circle cx="92" cy="398" r="5"/><circle cx="128" cy="376" r="5"/></g>
<rect x="124" y="250" width="34" height="48" rx="14" fill="#c4875f"/>
<ellipse cx="141" cy="206" rx="54" ry="62" fill="#d39b72"/>
<path d="M86 198 C84 130 130 120 142 122 C158 120 200 130 197 198 C186 162 168 152 142 152 C116 152 98 164 86 198 Z" fill="#2a1913"/>
<rect x="139" y="124" width="6" height="22" rx="3" fill="#d6312f"/>
<circle cx="141" cy="184" r="3.4" fill="#c4161c"/>
<path d="M118 206 Q126 197 134 206 M148 206 Q156 197 164 206" stroke="#2a1913" stroke-width="3.2" fill="none" stroke-linecap="round"/>
<circle class="a-cheek" cx="110" cy="224" r="9" fill="#f08a8a" opacity=".5"/><circle class="a-cheek" cx="172" cy="224" r="9" fill="#f08a8a" opacity=".5"/>
<path d="M126 230 Q141 246 156 230" stroke="#8a2f2f" stroke-width="3.4" fill="none" stroke-linecap="round"/>
<circle cx="88" cy="226" r="4.5" fill="#ffc45e"/><circle cx="194" cy="226" r="4.5" fill="#ffc45e"/>
</g>
<g class="a-baby">
<path d="M48 392 C48 346 88 326 128 332 C178 334 216 362 214 412 L214 450 L48 450 Z" fill="#fff1cf"/>
<path d="M62 398 C104 374 164 376 206 402" stroke="#f2c97a" stroke-width="6" fill="none" stroke-linecap="round"/>
<g class="a-wave"><path d="M176 354 L208 312" stroke="#e2a982" stroke-width="16" stroke-linecap="round"/><circle cx="210" cy="308" r="11" fill="#e2a982"/></g>
<circle cx="80" cy="306" r="8" fill="#e2a982"/><circle cx="158" cy="306" r="8" fill="#e2a982"/>
<circle cx="119" cy="304" r="40" fill="#e2a982"/>
<path d="M100 268 C108 250 128 252 136 270 C126 262 110 262 100 268 Z" fill="#2a1913"/>
<g class="a-blink"><circle cx="105" cy="306" r="5" fill="#2a1913"/><circle cx="133" cy="306" r="5" fill="#2a1913"/><circle cx="106.6" cy="304.4" r="1.7" fill="#fff"/><circle cx="134.6" cy="304.4" r="1.7" fill="#fff"/></g>
<circle class="a-cheek" cx="96" cy="322" r="7" fill="#f08a8a" opacity=".55"/><circle class="a-cheek" cx="142" cy="322" r="7" fill="#f08a8a" opacity=".55"/>
<path d="M109 323 Q119 334 129 323" stroke="#8a2f2f" stroke-width="3" fill="none" stroke-linecap="round"/>
</g>
<path d="M40 410 C92 446 196 446 246 402 L256 440 C204 480 80 482 30 442 Z" fill="#e0518f"/>
<g transform="translate(196 262)"><path class="a-heart a-h1" d="M0 9 C-14 -2 -11 -15 0 -8 C11 -15 14 -2 0 9 Z" fill="#ff7aa8"/></g>
<g transform="translate(222 284)"><path class="a-heart a-h2" d="M0 7 C-11 -2 -9 -12 0 -6 C9 -12 11 -2 0 7 Z" fill="#ff9ec0"/></g>
<g transform="translate(46 118)"><path class="a-spark" d="M0 -9 L2.4 -2.4 L9 0 L2.4 2.4 L0 9 L-2.4 2.4 L-9 0 L-2.4 -2.4 Z" fill="#fff"/></g>
<g transform="translate(262 196)"><path class="a-spark a-s2" d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2 Z" fill="#fff"/></g>
</svg>`;

  const why = label => `<svg class="art art-why" viewBox="0 0 320 400" role="img" aria-label="${q(label)}" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="lpBg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd3ee"/><stop offset="1" stop-color="#e9f8fc"/></linearGradient></defs>
<rect width="320" height="400" fill="url(#lpBg2)"/>
<g class="a-sun"><circle cx="68" cy="70" r="48" fill="#ffe29a" opacity=".4"/><circle cx="68" cy="70" r="30" fill="#ffc45e"/></g>
<g class="a-cloud a-c1"><ellipse cx="236" cy="78" rx="44" ry="15" fill="#fff"/><ellipse cx="214" cy="68" rx="22" ry="16" fill="#fff"/><ellipse cx="254" cy="66" rx="24" ry="18" fill="#fff"/></g>
<g class="a-cloud a-c2"><ellipse cx="96" cy="188" rx="34" ry="12" fill="#fff" opacity=".9"/><ellipse cx="82" cy="180" rx="16" ry="12" fill="#fff" opacity=".9"/><ellipse cx="112" cy="179" rx="18" ry="14" fill="#fff" opacity=".9"/></g>
<g class="a-mom2">
<path d="M70 400 L70 374 C70 348 104 338 136 338 L184 338 C216 338 250 348 250 374 L250 400 Z" fill="#1f8a83"/>
<path d="M118 352 C84 318 96 256 128 214" stroke="#c98f66" stroke-width="19" fill="none" stroke-linecap="round"/>
<path d="M202 352 C236 318 224 256 192 214" stroke="#c98f66" stroke-width="19" fill="none" stroke-linecap="round"/>
<path d="M118 352 C100 332 98 312 102 296" stroke="#1f8a83" stroke-width="22" fill="none" stroke-linecap="round"/>
<path d="M202 352 C220 332 222 312 218 296" stroke="#1f8a83" stroke-width="22" fill="none" stroke-linecap="round"/>
<ellipse cx="160" cy="294" rx="48" ry="54" fill="#2a1913"/>
<rect x="146" y="322" width="28" height="28" rx="10" fill="#b57a54"/>
<ellipse cx="160" cy="300" rx="40" ry="46" fill="#c98f66"/>
<path d="M118 292 C116 252 142 246 160 246 C182 246 206 252 202 292 C194 270 180 264 160 264 C140 264 126 272 118 292 Z" fill="#2a1913"/>
<circle cx="160" cy="238" r="18" fill="#2a1913"/>
<path d="M141 298 Q148 291 155 298 M165 298 Q172 291 179 298" stroke="#2a1913" stroke-width="3" fill="none" stroke-linecap="round"/>
<circle cx="132" cy="312" r="8" fill="#f08a8a" opacity=".5"/><circle cx="188" cy="312" r="8" fill="#f08a8a" opacity=".5"/>
<path d="M146 314 Q160 330 174 314 Z" fill="#8a2f2f"/>
<circle cx="160" cy="278" r="3" fill="#c4161c"/>
<circle cx="130" cy="214" r="11" fill="#c98f66"/><circle cx="190" cy="214" r="11" fill="#c98f66"/>
</g>
<g class="a-bob">
<ellipse class="a-leg" cx="146" cy="230" rx="9" ry="16" fill="#e2a982"/><ellipse class="a-leg a-leg2" cx="174" cy="230" rx="9" ry="16" fill="#e2a982"/>
<ellipse cx="160" cy="190" rx="36" ry="38" fill="#fff1cf"/>
<path d="M130 196 C146 206 174 206 190 196" stroke="#f2c97a" stroke-width="5" fill="none" stroke-linecap="round"/>
<circle cx="160" cy="132" r="32" fill="#e2a982"/>
<circle cx="128" cy="134" r="7" fill="#e2a982"/><circle cx="192" cy="134" r="7" fill="#e2a982"/>
<path d="M146 104 C152 92 168 92 174 106 C166 100 154 100 146 104 Z" fill="#2a1913"/>
<g class="a-blink"><circle cx="149" cy="134" r="4.4" fill="#2a1913"/><circle cx="171" cy="134" r="4.4" fill="#2a1913"/><circle cx="150.4" cy="132.6" r="1.5" fill="#fff"/><circle cx="172.4" cy="132.6" r="1.5" fill="#fff"/></g>
<circle cx="140" cy="146" r="6" fill="#f08a8a" opacity=".55"/><circle cx="180" cy="146" r="6" fill="#f08a8a" opacity=".55"/>
<path d="M150 148 Q160 159 170 148 Z" fill="#8a2f2f"/>
</g>
<g transform="translate(262 170)"><path class="a-spark" d="M0 -9 L2.4 -2.4 L9 0 L2.4 2.4 L0 9 L-2.4 2.4 L-9 0 L-2.4 -2.4 Z" fill="#fff"/></g>
<g transform="translate(58 250)"><path class="a-spark a-s2" d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2 Z" fill="#fff"/></g>
<g transform="translate(228 120)"><path class="a-heart a-h1" d="M0 8 C-12 -2 -10 -13 0 -7 C10 -13 12 -2 0 8 Z" fill="#ff7aa8"/></g>
</svg>`;

  // ---- Banner: mothers with their babies, a hospital, a doctor greeting a mother (one wide scene) ----
  // mom(): a mother holding her baby. x = centre; the figures stand on the ground line y = 340.
  const mom = (x, o) => `<g transform="translate(${x} 0)"><g class="a-p" style="animation-delay:${o.d}s">
<path d="M-36 340 L-30 262 Q0 244 30 262 L36 340 Z" fill="${o.dress}"/>
<path d="M-30 266 Q0 252 30 266 L30 276 Q0 264 -30 276 Z" fill="${o.trim}"/>
<rect x="-8" y="236" width="16" height="24" rx="7" fill="${o.skin}"/>
<circle cx="0" cy="214" r="27" fill="${o.skin}"/>
<path d="M-29 214 C-30 182 -8 178 0 178 C16 178 31 184 28 214 C22 198 10 192 0 192 C-12 192 -22 198 -29 214 Z" fill="${o.hair}"/>
${o.bun ? `<circle cx="0" cy="174" r="12" fill="${o.hair}"/>` : ''}
<path d="M-13 215 q5 -6 10 0 M3 215 q5 -6 10 0" stroke="#2a1913" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<circle cx="-17" cy="225" r="5" fill="#f08a8a" opacity=".5"/><circle cx="17" cy="225" r="5" fill="#f08a8a" opacity=".5"/>
<path d="M-8 226 q8 8 16 0" stroke="#8a2f2f" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<path d="M-36 340 L-34 296 Q0 318 40 292 L42 316 Q0 346 -36 340 Z" fill="${o.dress}" opacity=".0"/>
<g class="a-baby2" style="animation-delay:${o.d + .4}s">
<ellipse cx="26" cy="298" rx="23" ry="21" fill="#fff1cf"/>
<circle cx="26" cy="268" r="16" fill="${o.baby}"/>
<path d="M16 256 C21 247 31 248 36 258 C30 254 22 254 16 256 Z" fill="#2a1913"/>
<circle cx="21" cy="269" r="2.4" fill="#2a1913"/><circle cx="32" cy="269" r="2.4" fill="#2a1913"/>
<path d="M22 276 q4 4 8 0" stroke="#8a2f2f" stroke-width="2" fill="none" stroke-linecap="round"/>
<g class="a-wave"><path d="M44 290 L56 270" stroke="${o.baby}" stroke-width="7" stroke-linecap="round"/><circle cx="57" cy="268" r="5" fill="${o.baby}"/></g>
</g>
<path d="M-34 300 Q4 326 44 296 L46 318 Q4 352 -34 324 Z" fill="${o.dress}"/>
</g></g>`;

  const doctor = x => `<g transform="translate(${x} 0)"><g class="a-p" style="animation-delay:-1.2s">
<path d="M-40 340 L-34 262 Q0 242 34 262 L40 340 Z" fill="#fff" stroke="#cfe8e3" stroke-width="2"/>
<path d="M-13 256 L0 292 L13 256 Z" fill="#7fd0c5"/>
<path d="M-17 262 Q-24 304 0 308 Q24 304 17 262" stroke="#3a4a4d" stroke-width="3" fill="none"/><circle cx="0" cy="310" r="5" fill="#c9d4d6"/>
<rect x="-26" y="290" width="14" height="9" rx="2" fill="#e8f5f2" stroke="#cfe8e3"/>
<rect x="-8" y="236" width="16" height="24" rx="7" fill="#b9815b"/>
<circle cx="0" cy="214" r="27" fill="#c99169"/>
<path d="M-28 212 C-30 184 -6 180 2 180 C18 180 30 188 27 212 C22 200 12 194 0 194 C-12 194 -22 200 -28 212 Z" fill="#2a1913"/>
<path d="M-13 215 q5 -6 10 0 M3 215 q5 -6 10 0" stroke="#2a1913" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<circle cx="-17" cy="225" r="5" fill="#f08a8a" opacity=".45"/><circle cx="17" cy="225" r="5" fill="#f08a8a" opacity=".45"/>
<path d="M-9 226 q9 9 18 0" stroke="#8a2f2f" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<g class="a-wave"><path d="M34 272 L58 236" stroke="#fff" stroke-width="15" stroke-linecap="round"/><path d="M34 272 L58 236" stroke="#cfe8e3" stroke-width="15" stroke-linecap="round" opacity=".35"/><circle cx="60" cy="231" r="9" fill="#c99169"/></g>
</g></g>`;

  const banner = label => {
    let win = '';
    for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) win += `<rect class="a-win a-w${(r * 6 + c) % 4}" x="${468 + c * 46}" y="${176 + r * 44}" width="28" height="26" rx="4" fill="#b9e8e0"/>`;
    return `<svg class="art art-banner" viewBox="0 0 1200 400" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${q(label)}" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="lpBg3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9e8e0"/><stop offset="1" stop-color="#f1fbf8"/></linearGradient></defs>
<rect width="1200" height="400" fill="url(#lpBg3)"/>
<g class="a-sun"><circle cx="1090" cy="76" r="52" fill="#ffd27a" opacity=".3"/><circle cx="1090" cy="76" r="32" fill="#ffc45e"/></g>
<g class="a-cloud a-c1"><ellipse cx="250" cy="80" rx="54" ry="17" fill="#fff"/><ellipse cx="226" cy="68" rx="26" ry="18" fill="#fff"/><ellipse cx="274" cy="66" rx="28" ry="20" fill="#fff"/></g>
<g class="a-cloud a-c2"><ellipse cx="760" cy="58" rx="46" ry="14" fill="#fff" opacity=".9"/><ellipse cx="742" cy="48" rx="22" ry="15" fill="#fff" opacity=".9"/><ellipse cx="782" cy="47" rx="24" ry="17" fill="#fff" opacity=".9"/></g>
<path d="M0 340 L1200 340 L1200 400 L0 400 Z" fill="#cdeee3"/>
<path d="M520 340 L680 340 L760 400 L440 400 Z" fill="#e7f6f1"/>
<g><rect x="46" y="272" width="12" height="68" rx="5" fill="#8a6a4a"/><circle class="a-leaf a-leaf-l" cx="52" cy="256" r="40" fill="#5bbd97"/><circle class="a-leaf a-leaf-r" cx="76" cy="276" r="26" fill="#3fa27d"/></g>
<g><rect x="1142" y="272" width="12" height="68" rx="5" fill="#8a6a4a"/><circle class="a-leaf a-leaf-r" cx="1148" cy="256" r="40" fill="#5bbd97"/><circle class="a-leaf a-leaf-l" cx="1124" cy="278" r="24" fill="#3fa27d"/></g>
<rect x="404" y="214" width="76" height="126" fill="#fff" stroke="#cfe8e3" stroke-width="2"/><rect x="720" y="214" width="76" height="126" fill="#fff" stroke="#cfe8e3" stroke-width="2"/>
<rect x="450" y="158" width="300" height="182" fill="#fff" stroke="#cfe8e3" stroke-width="2"/>
<rect x="440" y="146" width="320" height="16" rx="6" fill="#0b5a5e"/>
<rect x="396" y="206" width="92" height="12" rx="5" fill="#0b5a5e"/><rect x="712" y="206" width="92" height="12" rx="5" fill="#0b5a5e"/>
${win}
<rect x="418" y="236" width="20" height="22" rx="3" fill="#b9e8e0"/><rect x="446" y="236" width="20" height="22" rx="3" fill="#b9e8e0"/><rect x="734" y="236" width="20" height="22" rx="3" fill="#b9e8e0"/><rect x="762" y="236" width="20" height="22" rx="3" fill="#b9e8e0"/>
<rect x="574" y="268" width="52" height="72" rx="6" fill="#0b5a5e"/><rect x="580" y="274" width="19" height="62" rx="3" fill="#b9e8e0"/><rect x="601" y="274" width="19" height="62" rx="3" fill="#b9e8e0"/>
<g class="a-cross"><circle cx="600" cy="112" r="34" fill="#fff" stroke="#0b5a5e" stroke-width="5"/><rect x="592" y="94" width="16" height="36" rx="3" fill="#e0405f"/><rect x="582" y="104" width="36" height="16" rx="3" fill="#e0405f"/></g>
<rect x="598" y="146" width="4" height="4" fill="#0b5a5e"/>
<rect x="736" y="96" width="4" height="52" fill="#8a9a9c"/><path class="a-flag" d="M740 98 L790 108 L740 122 Z" fill="#e0518f"/>
${mom(150, { dress: '#e0518f', trim: '#f4a6c8', skin: '#d39b72', baby: '#e2a982', hair: '#2a1913', bun: true, d: 0 })}
${mom(296, { dress: '#f2a33a', trim: '#ffd27a', skin: '#c4875f', baby: '#d99a72', hair: '#2a1913', bun: false, d: -1.5 })}
${doctor(930)}
${mom(1040, { dress: '#1f8a83', trim: '#7fd0c5', skin: '#cf9468', baby: '#e2a982', hair: '#2a1913', bun: true, d: -2.4 })}
<g transform="translate(986 190)"><path class="a-heart a-h1" d="M0 9 C-14 -2 -11 -15 0 -8 C11 -15 14 -2 0 9 Z" fill="#ff7aa8"/></g>
<g transform="translate(226 196)"><path class="a-heart a-h2" d="M0 8 C-12 -2 -10 -13 0 -7 C10 -13 12 -2 0 8 Z" fill="#ff9ec0"/></g>
<g transform="translate(360 150)"><path class="a-spark" d="M0 -8 L2.2 -2.2 L8 0 L2.2 2.2 L0 8 L-2.2 2.2 L-8 0 L-2.2 -2.2 Z" fill="#fff"/></g>
<g transform="translate(850 140)"><path class="a-spark a-s2" d="M0 -8 L2.2 -2.2 L8 0 L2.2 2.2 L0 8 L-2.2 2.2 L-8 0 L-2.2 -2.2 Z" fill="#fff"/></g>
</svg>`;
  };

  window.NCART = { hero, why, banner };
})();
