/* 神兽 × 5 阶段总览拼图截图：node tools/montage-check.mjs [输出 png]，IDS= 指定名单，COCO_SITE= 指定站点 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const WebSocket = require('ws');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9396;
const OUT = process.argv[2] || new URL('out/montage.png', import.meta.url).pathname;
const RELIC = 'hundun,qiongqi,taowu,taotie,qiuniu,yazi,chaofeng,pulao,suanni,bixi,bian,fuxi,chiwen';
const HIDDEN = 'baize,jiaotu,xuangui,boshi,lushu,kui,dangkang,wenyao,luanniao,zouwu,yingzhao,zhuyin';
const IDS = (process.env.IDS || `${RELIC},${HIDDEN}`).split(',');
const BASE = (process.env.COCO_SITE || 'http://127.0.0.1:8137') + '/assets/pets/';
const html = `<!doctype html><meta charset=utf-8><style>
body{margin:0;background:#241f1a;font:12px/1.3 system-ui;color:#eee}
.row{display:flex;align-items:center;border-bottom:1px solid #444;padding:4px}
.tag{width:70px;flex:none;color:#ffd166}
img{width:118px;height:118px;object-fit:contain;background:#fbf3e6;border-radius:8px;margin-right:6px}
</style>${IDS.map(id => `<div class=row><div class=tag>${id}</div>${[0, 1, 2, 3, 4].map(i => `<img src=${BASE}${id}-${i}.jpg>`).join('')}</div>`).join('')}`;
const HTML = '/tmp/coco-montage.html';
fs.writeFileSync(HTML, html);

const p = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/coco-montage-prof',
  '--no-first-run', '--window-size=1700,1660', 'about:blank'], { stdio: 'ignore' });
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
try {
  const t = (await send('Target.createTarget', { url: 'about:blank' })).targetId;
  sessionId = (await send('Target.attachToTarget', { targetId: t, flatten: true })).sessionId;
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);
  await send('Page.navigate', { url: 'file://' + HTML }, sessionId);
  await sleep(2500);
  const broken = await (await send('Runtime.evaluate', {
    expression: `[...document.images].filter(i=>!i.complete||i.naturalWidth<10).map(i=>i.src.split('/').pop()).join(',')`,
    returnByValue: true
  }, sessionId)).result.value;
  const shot = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
  fs.mkdirSync(new URL('.', import.meta.url).pathname + 'out', { recursive: true });
  fs.writeFileSync(OUT, Buffer.from(shot.data, 'base64'));
  console.log('缺失/损坏图片:', broken || '无');
  console.log('已写出', OUT);
} finally {
  try { ws.close(); } catch {}
  p.kill('SIGKILL');
}
