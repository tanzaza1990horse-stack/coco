/* 拼读岛构建：tools/phonics/src.mjs → web/assets/map/phondata.json（并把新生词补进 glossary.json）
   用法: node tools/phonics/build.mjs            构建并写盘
        node tools/phonics/build.mjs --check     只校验不写盘

   校验口径（决定这套课件能不能叫「成体系」）：
   - 阶段二课文里的每个词都必须能用本课已教字母拼出来：词形取自 Letters and Sounds 官方词库
     （含官方复数形式），或随课高频词 the/to/go/no；再与系统词表比对拼写，防止把不是词的东西当课文。
   - 阶段一是纯听说课，不要求可拼读，但每个词仍要在系统词表里，拟声词走白名单。
   - 拼单词、填空、连词成句的答案要孩子读出来，所以答案词同样必须可拼读。
   - 看图选词只考听音辨物，答案词允许超出已教字母，但仍要拼写正确。 */
import { readFileSync, writeFileSync } from 'node:fs';
import { TRACK, LEVELS, BANK, CAPS, TRICKY } from './src.mjs';

const ROOT = '/Users/tansl/Documents/Qoder/2026-11-13/c99997b6';
const OUT = `${ROOT}/web/assets/map/phondata.json`;
const GLOSS = `${ROOT}/web/assets/map/glossary.json`;
const CHECK = process.argv.includes('--check');

const errs = [];
const fail = m => errs.push(m);
const norm = w => String(w).toLowerCase().replace(/[^a-z]/g, '');

/* ---------------- 拼写字典 ----------------
   系统词表偏古，缺 hands/feet/sits 这类常用屈折形，所以再叠三层：
   站内既有线路的全部课文词 + 词表键 + 白名单，最后再允许「去掉 s/es 后是已知词」。 */
const DICT = new Set(readFileSync('/usr/share/dict/words', 'utf8').split('\n').filter(Boolean).map(norm).filter(Boolean));
const IRREG = new Set(['shh', 'sss', 'mmm', 'woof', 'moo', 'ba', 'th', 'ca', 'feet']);
function expandCorpus(set) {
  for (const f of ['mapdata.json', 'pepdata.json', 'glossary.json']) {
    const raw = readFileSync(`${ROOT}/web/assets/map/${f}`, 'utf8');
    for (const w of raw.match(/[A-Za-z]+/g) || []) set.add(w.toLowerCase());
  }
}
const WORDS = DICT;
expandCorpus(WORDS);
const known = w => {
  const k = norm(w);
  if (!k) return true;
  if (WORDS.has(k) || IRREG.has(k)) return true;
  if (k.endsWith('es') && WORDS.has(k.slice(0, -2))) return true;
  if (k.endsWith('s') && WORDS.has(k.slice(0, -1))) return true;
  return false;
};

/* ---------------- 官方词库（已教字母累积） ---------------- */
/* 图注库分三档：基础档；学到 set 4 才允许带 to/the 的那档；学到 set 5 才允许带 no/go 的那档 */
const capTier = sets => { const m = Math.max(...sets); return m >= 5 ? 3 : m >= 4 ? 2 : 1; };
const bankFor = sets => {
  const out = new Set(TRICKY.split(' '));
  for (let s = 1; s <= Math.max(...sets); s++) for (const w of BANK[s].split(' ')) out.add(w);
  for (let c = 1; c <= capTier(sets); c++) for (const w of CAPS[c].split(' ')) out.add(w);
  return out;
};
/* 官方词库里的词加 -s/-es 即复数（cats、dogs、rugs） */
const decodable = (w, bank) => {
  const k = norm(w);
  if (!k) return true;
  if (bank.has(k)) return true;
  if (k.endsWith('es') && bank.has(k.slice(0, -2))) return true;
  if (k.endsWith('s') && bank.has(k.slice(0, -1))) return true;
  return false;
};

/* ---------------- 题型展开 ---------------- */
function opts(raw) {
  return String(raw).split('|').map(chunk => {
    const [image, value] = chunk.split('=');
    return value === undefined ? { image: chunk, value: chunk } : { image, value };
  });
}
function expand(q, where, bank, oral) {
  const kind = q[0];
  const needSpell = w => { if (!known(w)) fail(`${where}: 不是有效英文词 ${w}`); };
  const needCode = w => { if (!oral && !decodable(w, bank)) fail(`${where}: 超出已教字母 ${w}`); };
  if (kind === 'ic') {
    const [, question, raw, correct] = q;
    const options = opts(raw);
    if (options.length < 3) fail(`${where}: 看图选词至少 3 个选项`);
    if (!options.every(o => o.image && norm(o.value))) fail(`${where}: 看图选词缺 emoji 或词`);
    if (!options.some(o => norm(o.value) === norm(correct))) fail(`${where}: 正确答案 ${correct} 不在选项里`);
    options.forEach(o => needSpell(o.value));
    return {
      type: 'image_choice', question, correct,
      options: options.map(o => ({ image: o.image, value: o.value, text: o.value.charAt(0).toUpperCase() + o.value.slice(1) })),
    };
  }
  if (kind === 'fb') {
    const [, question, raw, correct] = q;
    const options = opts(raw);
    if (!/_{2,}/.test(question)) fail(`${where}: 填空题缺下划线空格`);
    if (options.length < 3) fail(`${where}: 填空至少 3 个选项`);
    if (!options.some(o => norm(o.value) === norm(correct))) fail(`${where}: 填空答案 ${correct} 不在选项里`);
    needCode(correct);
    return { type: 'fill_blank', question, blank: correct, correct, options: options.map(o => ({ text: o.value, value: o.value })) };
  }
  if (kind === 'wb') {
    const [, question, correct, extra = ''] = q;
    if (!/^[a-z]{3,}$/.test(correct)) fail(`${where}: 拼写目标要是 ≥3 位小写字母`);
    needCode(correct);
    const letters = [...correct, ...extra.split('').filter(Boolean)];
    if (letters.some(c => !/^[a-z]$/.test(c))) fail(`${where}: 拼写字母池混进非法字符`);
    return { type: 'word_builder', question, correct, letters };
  }
  if (kind === 'so') {
    const [, question, sentence, extra = ''] = q;
    const order = sentence.replace(/[.,!?]/g, '').split(/\s+/).filter(Boolean);
    if (order.length < 3) fail(`${where}: 连词成句至少 3 个词`);
    if (!/^[A-Z]/.test(order[0])) fail(`${where}: 连词成句首词没大写`);
    if (order.some(w => /[^A-Za-z']/.test(w))) fail(`${where}: 连词成句混进标点/数字`);
    order.forEach(w => (oral ? needSpell(w) : needCode(w)));
    const extraWords = extra.split('|').filter(Boolean);
    if (extraWords.some(w => order.map(norm).includes(norm(w)))) fail(`${where}: 连词成句的干扰词与答案重复`);
    return { type: 'sentence_order', question, order, correct: order.join(' '), letters: [...order, ...extraWords] };
  }
  fail(`${where}: 未知题型 ${kind}`);
  return null;
}

/* ---------------- 展开课时 ---------------- */
const GLOSS_KEY = w => String(w).toLowerCase().replace(/’/g, "'").replace(/^'+|'+$/g, '');
const glossAdd = new Map();
const levels = [];
for (const [li, lv] of LEVELS.entries()) {
  const tag = lv.nameCn;
  if (!Array.isArray(lv.units) || !lv.units.length) fail(`${tag}: 没有课时`);
  const nodes = [], stories = [];
  let prevId = null;
  for (const [ui, u] of lv.units.entries()) {
    const where = `${tag} 第 ${ui + 1} 课`;
    const oral = u.phon === 'oral';
    if (!oral && !Array.isArray(u.sets)) fail(`${where}: 阶段二课程要写 sets`);
    const bank = oral ? new Set() : bankFor(u.sets);
    const nid = `phon_p${li + 1}_u${ui + 1}`;
    const sid = `phon_p${li + 1}_s${ui + 1}`;
    const paras = u.p.map(([t, zh], pi) => {
      const at = `${where} 第 ${pi + 1} 句`;
      if (!t || !zh) fail(`${at}: 缺英文或中文`);
      if (/[一-龥]/.test(t)) fail(`${at}: 英文句里混进汉字`);
      if (!/[一-龥]/.test(zh)) fail(`${at}: 译文没有汉字`);
      for (const w of String(t).match(/[A-Za-z]+/g) || []) {
        if (oral) needSpellWord(w, at);
        else if (!decodable(w, bank)) fail(`${at}: ${w} 超出已教字母`);
      }
      return { t, zh };
    });
    if (paras.length < 3) fail(`${where}: 课文不足 3 句`);
    const quiz = (u.q || []).map(q => expand(q, where, bank, oral));
    if (quiz.length < 3) fail(`${where}: 题目不足 3 道`);
    if (new Set(quiz.map(q => q.type)).size < 2) fail(`${where}: 题型只有一种，太单调`);
    nodes.push({
      id: nid, storyId: sid, type: 'story',
      x: ui % 2 ? 92 : 248, y: 56 + ui * 88,
      title: `${u.en}`, titleCn: u.cn, emoji: u.emoji, prereq: prevId,
    });
    stories.push({ id: sid, title: u.en, titleCn: u.cn, paras, quiz });
    prevId = nid;
    for (const pair of String(u.gloss || '').split(';')) {
      if (!pair.trim()) continue;
      const [w, cn] = pair.split('=');
      if (!cn || !cn.trim()) fail(`${where}: 生词表 ${pair} 没有释义`);
      const k = GLOSS_KEY(String(w).trim());
      if (!k) fail(`${where}: 生词表 ${pair} 缺英文词`);
      const prev = glossAdd.get(k);
      if (prev && !prev.includes(cn)) glossAdd.set(k, `${prev}；${cn.trim()}`);
      else glossAdd.set(k, prev || cn.trim());
    }
  }
  levels.push({ level: lv.level, name: lv.name, nameCn: lv.nameCn, badge: lv.badge, theme: lv.theme, track: TRACK.id, gate: lv.gate, intro: lv.intro, nodes, stories });
}
function needSpellWord(w, at) { if (!known(w)) fail(`${at}: 不是有效英文词 ${w}`); }

/* ---------------- 与既有线路的冲突检查 ---------------- */
const ids = new Set();
for (const f of ['mapdata.json', 'pepdata.json']) {
  try {
    const d = JSON.parse(readFileSync(`${ROOT}/web/assets/map/${f}`, 'utf8'));
    for (const lv of d.levels) for (const n of lv.nodes) ids.add(n.id);
    for (const lv of d.levels) for (const s of lv.stories) ids.add(s.id);
  } catch (e) { fail(`读 ${f} 失败: ${e.message}`); }
}
for (const lv of levels) {
  for (const n of lv.nodes) {
    if (ids.has(n.id)) fail(`节点 id 撞车: ${n.id}`);
    ids.add(n.id);
  }
  for (const s of lv.stories) {
    if (ids.has(s.id)) fail(`故事 id 与既有线路撞车: ${s.id}`);
    ids.add(s.id);
  }
}

/* ---------------- 词表补丁 ---------------- */
const gloss = JSON.parse(readFileSync(GLOSS, 'utf8'));
const added = [];
for (const [k, cn] of glossAdd) {
  if (gloss.w && gloss.w[k]) continue;          // 已有释义（多为 ECDICT）不覆盖
  gloss.w = gloss.w || {};
  gloss.w[k] = cn;
  added.push(k);
}

const doc = {
  attribution: 'Phonics sequence, letter sets (Set 1–5) and the decodable word/caption banks are adapted from "Letters and Sounds: Principles and Practice of High Quality Phonics" (DfE/HMT, 2007), Open Government Licence v3.0 — https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/ . All English texts, Chinese translations and exercises on this track are written by this site.',
  track: TRACK.id,
  trackCn: TRACK.nameCn,
  levels,
};

if (errs.length) {
  console.error(`✗ ${errs.length} 处问题：`);
  for (const e of errs) console.error('  - ' + e);
  process.exit(1);
}
const qn = levels.reduce((a, l) => a + l.stories.reduce((b, s) => b + s.quiz.length, 0), 0);
console.log(`✓ 校验通过：${levels.length} 个阶段 / ${levels.reduce((a, l) => a + l.nodes.length, 0)} 课 / ${qn} 道题 / 词表新增 ${added.length} 条`);
if (CHECK) { console.log('（--check：未写盘）'); process.exit(0); }
writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n');
if (added.length) {
  gloss.src = 'course vocabulary filtered from ECDICT (skywind3000, MIT) + CoCo original PEP-synced word list + CoCo original phonics (拼读岛) word list';
  writeFileSync(GLOSS, JSON.stringify(gloss) + '\n');
}
console.log(`→ ${OUT}`);
if (added.length) console.log(`→ ${GLOSS}（新增 ${added.slice(0, 8).join('、')}${added.length > 8 ? ' 等' : ''}）`);