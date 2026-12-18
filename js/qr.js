/* Scannable discharge QR: draws the sign-up link as an SVG with qrcode-generator (loaded in index.html).
   Error correction M, 4-module quiet zone so phone cameras read it from paper. */
window.NCQR = link => {
  if (typeof window.qrcode !== 'function') return null;
  const q = window.qrcode(0, 'M');
  q.addData(link); q.make();
  const n = q.getModuleCount(), pad = 4;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + pad} ${r + pad}h1v1h-1z`;
  const s = n + pad * 2;
  return `<svg class="qr" viewBox="0 0 ${s} ${s}" role="img" aria-label="QR code for the sign-up link" shape-rendering="crispEdges"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
};
