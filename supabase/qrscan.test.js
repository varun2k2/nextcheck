// Run with jsqr installed and qrcode.min.js (qrcode-generator@1.4.4) beside it: node qrscan.test.js <repo>/js/qr.js
// Draw QR codes with js/qr.js + qrcode-generator, then read them back with jsQR (a separate decoder).
const fs = require('fs'), vm = require('vm'), jsQR = require('jsqr');
const win = {}; const ctx = vm.createContext({ window: win });
vm.runInContext(fs.readFileSync('qrcode.min.js', 'utf8') + '\nwindow.qrcode = qrcode;', ctx);
vm.runInContext(fs.readFileSync(process.argv[2], 'utf8'), ctx);
let pass = 0, fail = 0;
for (const link of ['https://nextcheck-xi.vercel.app/?qr=NC-1A2B3C4D5E', 'https://nextcheck-xi.vercel.app/?qr=NC-FFFFFFFFFF', 'https://nextcheck-xi.vercel.app/?qr=NC-0000000000']) {
  const svg = win.NCQR(link), s = Number(svg.match(/viewBox="0 0 (\d+)/)[1]), K = 8, W = s * K;
  const px = new Uint8ClampedArray(W * W * 4).fill(255);
  for (const m of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) { const x = +m[1], y = +m[2];
    for (let dy = 0; dy < K; dy++) for (let dx = 0; dx < K; dx++) { const i = ((y * K + dy) * W + x * K + dx) * 4; px[i] = px[i + 1] = px[i + 2] = 0; } }
  const r = jsQR(px, W, W), good = r && r.data === link;
  good ? pass++ : fail++; console.log((good ? 'PASS' : 'FAIL') + ' scans back to ' + (r ? r.data : 'nothing') + ` (${s - 8}x${s - 8} modules)`);
}
console.log(`${pass} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0);
