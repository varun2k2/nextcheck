/* Scannable discharge QR: draws the sign-up link as an SVG with qrcode-generator.
   The library is only needed by the care team, so it is NOT in index.html: it loads the first time a care team
   screen opens (NCQR.load) or a QR is drawn. Until it is ready NCQR returns null and the screen shows a waiting box.
   Error correction M, 4-module quiet zone so phone cameras read it from paper. */
(() => {
  const LIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
  let state = typeof window.qrcode === 'function' ? 'ready' : 'idle';   // idle | loading | ready | failed
  function load() {
    if (state !== 'idle') return;
    state = 'loading';
    const s = document.createElement('script'); s.src = LIB; s.async = true;
    s.onload = () => { state = 'ready'; if (window.NC && window.NC.render) window.NC.render(); };   // redraw the screen that was waiting
    s.onerror = () => { state = 'failed'; if (window.NC && window.NC.render) window.NC.render(); };
    document.head.appendChild(s);
  }
  window.NCQR = link => {
    if (typeof window.qrcode !== 'function') { load(); return null; }
    const q = window.qrcode(0, 'M');
    q.addData(link); q.make();
    const n = q.getModuleCount(), pad = 4;
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + pad} ${r + pad}h1v1h-1z`;
    const s = n + pad * 2;
    return `<svg class="qr" viewBox="0 0 ${s} ${s}" role="img" aria-label="QR code for the sign-up link" shape-rendering="crispEdges"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  };
  window.NCQR.load = load;
  window.NCQR.failed = () => state === 'failed';
})();
