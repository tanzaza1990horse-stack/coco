/* 把「五阶段一排」的进化图自动切成 assets/pets/<id>-<0..4>.jpg
   用法：node coco-sheet-crop.mjs <id>=<png 路径> [<id>=<png 路径> ...] */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const WebSocket = require('ws');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9394;
const OUT_DIR = new URL('../web/assets/pets', import.meta.url).pathname;
const jobs = process.argv.slice(2).map(a => { const i = a.indexOf('='); return { id: a.slice(0, i), png: a.slice(i + 1) }; });
if (!jobs.length) { console.log('no jobs'); process.exit(1); }

const p = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/coco-sheet-prof`,
  '--no-first-run', '--window-size=800,600', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, mid = 0, sessionId; const pend = new Map();
function send(method, params = {}, sid) {
  const i = ++mid;
  ws.send(JSON.stringify({ id: i, method, params, ...(sid ? { sessionId: sid } : {}) }));
  return new Promise((res, rej) => pend.set(i, { res, rej }));
}
for (let i = 0; i < 40; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) break; } catch {} await sleep(250); }
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
ws = new WebSocket(list[0].webSocketDebuggerUrl);
await new Promise(r => ws.on('open', r));
ws.on('message', raw => {
  const m = JSON.parse(raw);
  if (m.id && pend.has(m.id)) { const { res, rej } = pend.get(m.id); pend.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
});
const evalExpr = async expression => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result?.value;
};

const CROP = b64 => `(async () => {
  const img = new Image();
  img.src = 'data:image/png;base64,${b64}';
  await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  const px = cx.getImageData(0, 0, W, H).data;
  const at = (x, y) => [px[(y * W + x) * 4], px[(y * W + x) * 4 + 1], px[(y * W + x) * 4 + 2]];
  const cs = [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3]].map(([x, y]) => at(x, y));
  const bg = [0, 1, 2].map(i => Math.round(cs.reduce((a, c) => a + c[i], 0) / cs.length));
  const far = (x, y) => { const c = at(x, y); return Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]) > 70; };
  const SY = Math.max(1, Math.round(H / 220)), SX = Math.max(1, Math.round(W / 1400));
  const colHit = [];
  for (let x = 0; x < W; x++) {
    let n = 0;
    for (let y = 0; y < H; y += SY) if (far(x, y)) n++;
    colHit.push(n >= 2 ? n : 0);
  }
  /* 动态姿势会横向重叠，等分点附近的「最空白列」下刀比连通段更稳 */
  const maxHit = Math.max(1, ...colHit);
  const cuts = [];
  for (let i = 1; i < 5; i++) {
    const nom = Math.round(W * i / 5), rad = Math.round(W * 0.13);
    let m = Infinity;
    for (let x = Math.max(1, nom - rad); x <= Math.min(W - 2, nom + rad); x++) m = Math.min(m, colHit[x]);
    const tol = m + Math.max(1, Math.round(maxHit * 0.02));
    let best = nom, bd = Infinity;
    for (let x = Math.max(1, nom - rad); x <= Math.min(W - 2, nom + rad); x++) {
      if (colHit[x] <= tol) { const d = Math.abs(x - nom); if (d < bd) { bd = d; best = x; } }
    }
    cuts.push(best);
  }
  const boxes = []; let prev = 0;
  for (const c of cuts) { boxes.push([prev, c - 1]); prev = c; }
  boxes.push([prev, W - 1]);
  const fallback = false;
  const out = [];
  for (const [bx0, bx1] of boxes) {
    let x0 = -1, x1 = -1;
    for (let pass = 3; pass >= 1 && x0 < 0; pass--)
      for (let x = bx0; x <= bx1; x++) if (colHit[x] >= pass) { if (x0 < 0) x0 = x; x1 = x; }
    let y0 = -1, y1 = -1, ink = 0;
    if (x0 >= 0) {
      for (let y = 0; y < H; y += SY) {
        let n = 0;
        for (let x = x0; x <= x1; x++) if (far(x, y)) n++;
        ink += n;
        if (n >= 3) { if (y0 < 0) y0 = y; y1 = y; }
      }
    }
    if (x1 - x0 < 8 || y1 < y0) { x0 = bx0; x1 = bx1; y0 = 0; y1 = H - 1; }
    const touch = (x0 <= bx0 + 1 ? 'L' : '') + (x1 >= bx1 - 1 ? 'R' : '');
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const sc = Math.min(296 / bw, 296 / bh);
    const dw = Math.round(bw * sc), dh = Math.round(bh * sc);
    const o = document.createElement('canvas'); o.width = 320; o.height = 320;
    const oc = o.getContext('2d');
    oc.fillStyle = 'rgb(' + bg.join(',') + ')'; oc.fillRect(0, 0, 320, 320);
    oc.drawImage(img, x0, y0, bw, bh, Math.round((320 - dw) / 2), Math.round((320 - dh) / 2), dw, dh);
    out.push({ url: o.toDataURL('image/jpeg', 0.86), box: [x0, y0, bw, bh], bg, touch, ink: +(ink / (bw * bh)).toFixed(3) });
  }
  return { fallback, n: boxes.length, w: W, h: H, cuts: cuts.join(' '), out };
})()`;

try {
  const t = (await send('Target.createTarget', { url: 'about:blank' })).targetId;
  sessionId = (await send('Target.attachToTarget', { targetId: t, flatten: true })).sessionId;
  await send('Runtime.enable', {}, sessionId);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const j of jobs) {
    const b64 = fs.readFileSync(j.png).toString('base64');
    const r = await evalExpr(CROP(b64));
    console.log(`${j.id}: ${r.n} 段 fallback=${r.fallback} 尺寸 ${r.w}x${r.h} bg=${r.out[0].bg} cuts=${r.cuts}`);
    r.out.forEach((cell, i) => {
      const buf = Buffer.from(cell.url.split(',')[1], 'base64');
      fs.writeFileSync(`${OUT_DIR}/${j.id}-${i}.jpg`, buf);
      console.log(`   ${j.id}-${i}.jpg ${(buf.length / 1024).toFixed(1)}KB crop=${cell.box.join(',')} ink=${cell.ink}${cell.touch ? ' TOUCH' + cell.touch : ''}`);
    });
  }
} finally {
  try { ws.close(); } catch {}
  p.kill('SIGKILL');
}
