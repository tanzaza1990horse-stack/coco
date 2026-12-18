/* ============================================================
   CoCo Orange · 神兽图鉴（四凶 + 龙生九子）
   整篇朗读正确度越高，越容易掉落「神兽碎片」；集满 10 片合成一枚蛋，
   破壳后这只瑞兽住进神兽园，可以陪读，但不修魔法（魔法仍是五主角的功课）。
   纯前端，进度只存本机 localStorage，不上传任何信息。
   ============================================================ */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const bridge = () => window.CoCoBridge || null;
  const P = () => window.CoCoPets || null;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const STORE_KEY = 'coco-relics-v1';
  const FRAG_NEED = 10;
  /* 连续 6 次空手，第 7 次必掉：孩子不该一直白读 */
  const PITY = 6;
  /* 阶梯概率，索引即门槛：≥92% 掉 40%，≥85% 掉 28%，≥75% 掉 16%，再低也留 5% 念想 */
  const TIERS = [[92, 40], [85, 28], [75, 16], [0, 5]];
  const rateOf = pct => (TIERS.find(t => pct >= t[0]) || TIERS[TIERS.length - 1])[1];

  /* ---------------- 二十五只瑞兽 ----------------
     13 只上架（四凶 + 龙生九子），12 只隐藏款（山海灵宠 + 镇宅守护）。
     四凶按「被朗读感化」重写设定，只保留调皮的一面，不提食人凶名。 */
  const CATALOG = {
    hundun: {
      name: '混沌', en: 'Hundun', group: '凶兽·已驯', icon: '🌀',
      element: '云', elementEn: 'Cloud',
      stages: ['混沌蛋', '混沌球', '混沌仔', '混沌灵宠', '帝江混沌'],
      pal: { base: '#E0607A', deep: '#A8324F', light: '#FFC5D2', accent: '#FFD166', aura: '224,96,122' },
      base: { curiosity: 60, liveliness: 55, bravery: 40, sociability: 70 },
      blurb: '凶兽里最迷糊的一只，圆滚滚的，五官都藏在绒毛里，却最会跟着节奏晃身体。',
    },
    qiongqi: {
      name: '穷奇', en: 'Qiongqi', group: '凶兽·已驯', icon: '🪽',
      element: '风', elementEn: 'Wind',
      stages: ['穷奇蛋', '穷奇崽', '飞翼虎仔', '穷奇幼兽', '啸风穷奇'],
      pal: { base: '#2FA3B8', deep: '#155F75', light: '#A8E6F0', accent: '#FFB84D', aura: '47,163,184' },
      base: { curiosity: 65, liveliness: 78, bravery: 70, sociability: 45 },
      blurb: '背着小翅膀的虎崽，从前爱恶作剧，现在靠认真朗读交到了朋友。',
    },
    taowu: {
      name: '梼杌', en: 'Taowu', group: '凶兽·已驯', icon: '🐗',
      element: '林', elementEn: 'Forest',
      stages: ['梼杌蛋', '梼杌崽', '长尾小兽', '梼杌幼兽', '镇林梼杌'],
      pal: { base: '#6FA83D', deep: '#3F6B1C', light: '#CDE8A0', accent: '#FFD166', aura: '111,168,61' },
      base: { curiosity: 45, liveliness: 50, bravery: 80, sociability: 35 },
      blurb: '脾气有点倔的小兽，一旦认定目标就不松口，读通课文能开心一整天。',
    },
    taotie: {
      name: '饕餮', en: 'Taotie', group: '凶兽·已驯', icon: '🍽',
      element: '土', elementEn: 'Earth',
      stages: ['饕餮蛋', '饕餮崽', '大嘴团子', '饕餮幼兽', '吞云饕餮'],
      pal: { base: '#D98F2B', deep: '#96590A', light: '#FFDCA8', accent: '#F0603A', aura: '217,143,43' },
      base: { curiosity: 70, liveliness: 62, bravery: 55, sociability: 60 },
      blurb: '嘴巴大大的贪吃鬼，最擅长把生词一口一个吞进肚子里。',
    },

    qiuniu: {
      name: '囚牛', en: 'Qiuniu', group: '龙子', icon: '🎻',
      element: '木', elementEn: 'Wood',
      stages: ['囚牛蛋', '囚牛崽', '琴头小牛', '囚牛幼兽', '鸣弦囚牛'],
      pal: { base: '#3DA465', deep: '#227040', light: '#B6E8C8', accent: '#FFE08A', aura: '61,164,101' },
      base: { curiosity: 68, liveliness: 58, bravery: 42, sociability: 76 },
      blurb: '龙家爱音乐的孩子，琴弦一响就摇尾巴，最喜欢跟着旋律念单词。',
    },
    yazi: {
      name: '睚眦', en: 'Yazi', group: '龙子', icon: '🗡',
      element: '金', elementEn: 'Metal',
      stages: ['睚眦蛋', '睚眦崽', '刀柄小兽', '睚眦幼兽', '锐目睚眦'],
      pal: { base: '#C74B4B', deep: '#8A2424', light: '#FFC0C0', accent: '#F2F2F2', aura: '199,75,75' },
      base: { curiosity: 55, liveliness: 66, bravery: 88, sociability: 40 },
      blurb: '眼神锋利的小龙，最爱帮人把难题一刀劈成两半。',
    },
    chaofeng: {
      name: '嘲风', en: 'Chaofeng', group: '龙子', icon: '🏮',
      element: '风', elementEn: 'Wind',
      stages: ['嘲风蛋', '嘲风崽', '檐角小兽', '嘲风幼兽', '凌风嘲风'],
      pal: { base: '#5B8FD9', deep: '#2E5899', light: '#C4DAFF', accent: '#FFD166', aura: '91,143,217' },
      base: { curiosity: 82, liveliness: 70, bravery: 74, sociability: 50 },
      blurb: '天生爱冒险，喜欢蹲在高高的屋檐上数云朵，听谁读书就往哪儿飞。',
    },
    pulao: {
      name: '蒲牢', en: 'Pulao', group: '龙子', icon: '🔔',
      element: '水', elementEn: 'Water',
      stages: ['蒲牢蛋', '蒲牢崽', '钟纽小兽', '蒲牢幼兽', '长鸣蒲牢'],
      pal: { base: '#4FB8C4', deep: '#1F7A84', light: '#BDEFF5', accent: '#FFF0B0', aura: '79,184,196' },
      base: { curiosity: 60, liveliness: 84, bravery: 52, sociability: 68 },
      blurb: '嗓门特别亮的小龙，一紧张就想大喊一声，声音能传遍整座森林。',
    },
    suanni: {
      name: '狻猊', en: 'Suanni', group: '龙子', icon: '🕯',
      element: '火', elementEn: 'Fire',
      stages: ['狻猊蛋', '狻猊崽', '香炉小兽', '狻猊幼兽', '烟霞狻猊'],
      pal: { base: '#E8763A', deep: '#A94814', light: '#FFCFA8', accent: '#FFE9A8', aura: '232,118,58' },
      base: { curiosity: 50, liveliness: 38, bravery: 60, sociability: 55 },
      blurb: '安安静静爱闻烟火气，常蹲在香炉上打盹，醒来先听你读两句。',
    },
    bixi: {
      name: '霸下', en: 'Bixi', group: '龙子', icon: '🐢',
      element: '土', elementEn: 'Earth',
      stages: ['霸下蛋', '霸下崽', '负重小龟', '霸下幼兽', '镇碑霸下'],
      pal: { base: '#8A7B5C', deep: '#574B32', light: '#D8CBA8', accent: '#5BC8D8', aura: '138,123,92' },
      base: { curiosity: 44, liveliness: 34, bravery: 72, sociability: 48 },
      blurb: '力气最大的小龟，背着沉甸甸的石碑散步，从不喊累。',
    },
    bian: {
      name: '狴犴', en: 'Bian', group: '龙子', icon: '⚖',
      element: '木', elementEn: 'Wood',
      stages: ['狴犴蛋', '狴犴崽', '门环小兽', '狴犴幼兽', '明辨狴犴'],
      pal: { base: '#5F7FA8', deep: '#37507A', light: '#BFD2EA', accent: '#FFD166', aura: '95,127,168' },
      base: { curiosity: 62, liveliness: 46, bravery: 78, sociability: 52 },
      blurb: '最讲道理的小兽，谁吵架都想请它评一评，判完还顺手检查作业。',
    },
    fuxi: {
      name: '负屃', en: 'Fuxi', group: '龙子', icon: '📜',
      element: '水', elementEn: 'Water',
      stages: ['负屃蛋', '负屃崽', '碑文小龙', '负屃幼兽', '华章负屃'],
      pal: { base: '#7A6FD0', deep: '#4B4197', light: '#D2CBFF', accent: '#FFE9A8', aura: '122,111,208' },
      base: { curiosity: 76, liveliness: 42, bravery: 46, sociability: 60 },
      blurb: '喜欢漂亮文字的小龙，最爱趴在石碑上一笔一画抄生词。',
    },
    chiwen: {
      name: '螭吻', en: 'Chiwen', group: '龙子', icon: '🌊',
      element: '水', elementEn: 'Water',
      stages: ['螭吻蛋', '螭吻崽', '脊兽小龙', '螭吻幼兽', '喷浪螭吻'],
      pal: { base: '#2E9BB5', deep: '#166A80', light: '#A9E6F5', accent: '#FF8A3D', aura: '46,155,181' },
      base: { curiosity: 66, liveliness: 64, bravery: 70, sociability: 58 },
      blurb: '住在屋脊上的小龙，张开嘴就能喷出浪花，把冒烟的烦恼都浇灭。',
    },

    /* ---------------- 隐藏款十二只（山海·灵宠 / 镇宅·守护） ----------------
       数据与立绘先入库，默认不进图鉴、不进掉落池；reveal(true) 或 ?hidden=1 才现身。 */
    baize: {
      name: '白泽', en: 'Baize', group: '镇宅·守护', icon: '👁', hidden: true,
      element: '光', elementEn: 'Light',
      stages: ['白泽蛋', '白泽崽', '多目小白', '白泽幼兽', '知微白泽'],
      pal: { base: '#C7CBD6', deep: '#8A93A6', light: '#F2F4F9', accent: '#E8B84B', aura: '199,203,214' },
      base: { curiosity: 92, liveliness: 44, bravery: 58, sociability: 66 },
      blurb: '据说天下所有奇怪的名字它都记得，最喜欢帮人把生词查个明白。',
    },
    jiaotu: {
      name: '椒图', en: 'Jiaotu', group: '镇宅·守护', icon: '🔒', hidden: true,
      element: '金', elementEn: 'Metal',
      stages: ['椒图蛋', '椒图崽', '门环小螺', '椒图幼兽', '严关椒图'],
      pal: { base: '#4E8F9E', deep: '#265E6C', light: '#C0E2EA', accent: '#E0503A', aura: '78,143,158' },
      base: { curiosity: 40, liveliness: 36, bravery: 74, sociability: 30 },
      blurb: '成天挂在门环上的小守门兽，最会替你把秘密和进度锁得好好的。',
    },
    xuangui: {
      name: '旋龟', en: 'Xuangui', group: '山海·灵宠', icon: '🐚', hidden: true,
      element: '水', elementEn: 'Water',
      stages: ['旋龟蛋', '旋龟崽', '判木小龟', '旋龟幼兽', '聪听旋龟'],
      pal: { base: '#46618C', deep: '#26395E', light: '#B9C9E8', accent: '#FFD166', aura: '70,97,140' },
      base: { curiosity: 64, liveliness: 40, bravery: 62, sociability: 44 },
      blurb: '叫声像劈木头的玄色小龟，传说戴着它耳朵会变灵，轻音也听得清。',
    },
    boshi: {
      name: '猼訑', en: 'Boshi', group: '山海·灵宠', icon: '🐏', hidden: true,
      element: '木', elementEn: 'Wood',
      stages: ['猼訑蛋', '猼訑崽', '九尾小羊', '猼訑幼兽', '无畏猼訑'],
      pal: { base: '#9BB86A', deep: '#5F7A34', light: '#E7F2CC', accent: '#FF7FA8', aura: '155,184,106' },
      base: { curiosity: 70, liveliness: 66, bravery: 90, sociability: 52 },
      blurb: '九条尾巴、四只耳朵，眼睛还长在背上——陪着它念书的人一点都不怕开口。',
    },
    lushu: {
      name: '鹿蜀', en: 'Lushu', group: '山海·灵宠', icon: '🥁', hidden: true,
      element: '风', elementEn: 'Wind',
      stages: ['鹿蜀蛋', '鹿蜀崽', '鼓尾小马', '鹿蜀幼兽', '和鸣鹿蜀'],
      pal: { base: '#D9B36C', deep: '#9A7420', light: '#FFF2D6', accent: '#4A4A55', aura: '217,179,108' },
      base: { curiosity: 62, liveliness: 82, bravery: 56, sociability: 70 },
      blurb: '叫起来像打鼓的白身小马，最会带你把一句话的节奏念准。',
    },
    kui: {
      name: '夔', en: 'Kui', group: '山海·灵宠', icon: '⚡', hidden: true,
      element: '雷', elementEn: 'Thunder',
      stages: ['夔蛋', '夔崽', '一足小牛', '夔幼兽', '震雷夔'],
      pal: { base: '#3D5A80', deep: '#1F3557', light: '#AFC6E0', accent: '#FFE066', aura: '61,90,128' },
      base: { curiosity: 58, liveliness: 74, bravery: 86, sociability: 40 },
      blurb: '只有一只脚的青色小牛，一跺脚就像打雷，念书的声音立刻大起来。',
    },
    dangkang: {
      name: '当康', en: 'Dangkang', group: '山海·灵宠', icon: '🌾', hidden: true,
      element: '土', elementEn: 'Earth',
      stages: ['当康蛋', '当康崽', '拱土小猪', '当康幼兽', '丰年当康'],
      pal: { base: '#A8763F', deep: '#6E4715', light: '#EBD2AE', accent: '#7FC24A', aura: '168,118,63' },
      base: { curiosity: 66, liveliness: 78, bravery: 48, sociability: 80 },
      blurb: '一喊自己名字就预示丰收的小猪，陪你把每天的小进步收进粮仓。',
    },
    wenyao: {
      name: '文鳐鱼', en: 'Wenyao', group: '山海·灵宠', icon: '🐟', hidden: true,
      element: '水', elementEn: 'Water',
      stages: ['文鳐蛋', '文鳐崽', '夜飞小鱼', '文鳐幼灵', '星澜文鳐'],
      pal: { base: '#4A5FB0', deep: '#2A3878', light: '#C8CEF5', accent: '#7FE8D8', aura: '74,95,176' },
      base: { curiosity: 74, liveliness: 80, bravery: 50, sociability: 64 },
      blurb: '夜里飞出水面的小鱼，翅膀闪着星光，最爱陪你晚读十分钟。',
    },
    luanniao: {
      name: '鸾鸟', en: 'Luanniao', group: '山海·灵宠', icon: '🕊', hidden: true,
      element: '风', elementEn: 'Wind',
      stages: ['鸾鸟蛋', '鸾雏', '五彩小鸾', '鸾鸟幼禽', '安宁鸾鸟'],
      pal: { base: '#2F9E8F', deep: '#176B60', light: '#B4E8DE', accent: '#FFB84D', aura: '47,158,143' },
      base: { curiosity: 68, liveliness: 56, bravery: 52, sociability: 84 },
      blurb: '羽毛五彩的安静小鸟，它一落下周围就静了，正好专心听写。',
    },
    zouwu: {
      name: '驺吾', en: 'Zouwu', group: '山海·灵宠', icon: '🐯', hidden: true,
      element: '木', elementEn: 'Wood',
      stages: ['驺吾蛋', '驺吾崽', '长尾小虎', '驺吾幼兽', '千里驺吾'],
      pal: { base: '#5FA88F', deep: '#2F6B57', light: '#C6E6D6', accent: '#FFD166', aura: '95,168,143' },
      base: { curiosity: 60, liveliness: 70, bravery: 76, sociability: 58 },
      blurb: '尾巴比身子还长的仁兽，走得飞快却不踩伤一根草，复习效率一流。',
    },
    yingzhao: {
      name: '英招', en: 'Yingzhao', group: '山海·灵宠', icon: '🧭', hidden: true,
      element: '云', elementEn: 'Cloud',
      stages: ['英招蛋', '英招崽', '圃中小马', '英招幼兽', '巡海英招'],
      pal: { base: '#8FB6C9', deep: '#4F7A8C', light: '#DCEEF5', accent: '#FFC15E', aura: '143,182,201' },
      base: { curiosity: 80, liveliness: 72, bravery: 64, sociability: 62 },
      blurb: '替天帝巡视花园的马身小鸟，谁在地图里迷了路它就过来带路。',
    },
    zhuyin: {
      name: '烛阴', en: 'Zhuyin', group: '山海·灵宠', icon: '🌗', hidden: true,
      element: '光', elementEn: 'Light',
      stages: ['烛阴蛋', '烛阴崽', '衔光小龙', '烛阴幼兽', '照夜烛阴'],
      pal: { base: '#C05A3E', deep: '#7E2F1C', light: '#F5C4AE', accent: '#6FE0D8', aura: '192,90,62' },
      base: { curiosity: 84, liveliness: 46, bravery: 82, sociability: 38 },
      blurb: '睁眼是白天、闭眼是黑夜的钟山小龙，把四季藏在一呼一吸里。',
    },
  };
  const ORDER = ['hundun', 'qiongqi', 'taowu', 'taotie', 'qiuniu', 'yazi', 'chaofeng', 'pulao', 'suanni', 'bixi', 'bian', 'fuxi', 'chiwen',
    'baize', 'jiaotu', 'xuangui', 'boshi', 'lushu', 'kui', 'dangkang', 'wenyao', 'luanniao', 'zouwu', 'yingzhao', 'zhuyin'];
  const SHOW_KEY = 'coco-relics-hidden';
  const isHidden = id => !!CATALOG[id].hidden;
  /* 隐藏款默认既不上架也不掉落，等教材量够了再开放 */
  let showHidden = (() => {
    try { if (localStorage.getItem(SHOW_KEY) === '1') return true; } catch { /* 忽略 */ }
    return /[?&#]hidden=1/.test(location.search + location.hash);
  })();
  const poolIds = () => (showHidden ? ORDER : ORDER.filter(id => !isHidden(id)));

  /* ---------------- 存档 ---------------- */
  /* frags 必须为每只瑞兽预置 0：否则新存档下碎片池为空，一次都掉不出来 */
  function seed() {
    const frags = {};
    for (const id of ORDER) frags[id] = 0;
    return { frags, pity: 0, rolls: 0, drops: 0, merged: 0, hatched: [], last: null };
  }
  function load() {
    const out = seed();
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch { raw = null; }
    if (!raw || typeof raw !== 'object') return out;
    const src = raw.frags && typeof raw.frags === 'object' ? raw.frags : {};
    for (const id of ORDER) {
      const n = Math.round(Number(src[id]));
      out.frags[id] = isFinite(n) ? clamp(n, 0, FRAG_NEED) : 0;
    }
    const done = Array.isArray(raw.hatched) ? raw.hatched : [];
    out.hatched = done.filter((id, i) => ORDER.indexOf(id) >= 0 && done.indexOf(id) === i);
    for (const id of out.hatched) out.frags[id] = FRAG_NEED;
    out.pity = clamp(Math.round(Number(raw.pity)) || 0, 0, PITY + 3);
    out.rolls = Math.max(0, Math.round(Number(raw.rolls)) || 0);
    out.drops = Math.max(0, Math.round(Number(raw.drops)) || 0);
    out.merged = Math.max(0, Math.round(Number(raw.merged)) || 0);
    out.last = raw.last && CATALOG[raw.last.id] ? { id: raw.last.id, pct: clamp(Math.round(Number(raw.last.pct)) || 0, 0, 100), src: String(raw.last.src || 'read') } : null;
    return out;
  }
  let st = load();
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch { /* 隐私模式静默降级 */ } }

  /* 越接近集齐越容易再掉：一次专攻一只，收集感更强 */
  function pickId() {
    const pool = poolIds().filter(id => st.frags[id] < FRAG_NEED);
    if (!pool.length) return null;
    let total = 0;
    const w = pool.map(id => { const v = 1 + st.frags[id] * 0.6; total += v; return v; });
    let r = Math.random() * total;
    for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; }
    return pool[pool.length - 1];
  }

  /* ---------------- 掉落与合成 ---------------- */
  function roll(pct, src) {
    const p = clamp(Math.round(Number(pct) || 0), 0, 100);
    const pool = poolIds().filter(id => st.frags[id] < FRAG_NEED);
    st.rolls += 1;
    if (!pool.length) { st.pity = 0; save(); render(); return { ok: false, why: 'done', pct: p }; }
    const rate = rateOf(p);
    const forced = st.pity >= PITY;
    if (!forced && Math.random() * 100 >= rate) {
      st.pity += 1; save(); render();
      return { ok: false, rate, pity: st.pity, pct: p, pool: pool.length };
    }
    const id = pickId();
    const from = st.frags[id];
    st.frags[id] = Math.min(FRAG_NEED, from + 1);
    st.drops += 1; st.pity = 0;
    st.last = { id, pct: p, src: src || 'read' };
    save(); render();
    return { ok: true, id, name: CATALOG[id].name, icon: CATALOG[id].icon, from, to: st.frags[id], rate, forced, pct: p, ready: st.frags[id] >= FRAG_NEED };
  }

  /* 调用方统一走 drop：掷一次 + 播报，避免每处重写一遍文案 */
  function drop(pct, src) {
    const r = roll(pct, src);
    const br = bridge();
    if (r.ok) {
      if (br) { br.sfx && br.sfx.win(); br.confetti && br.confetti(r.ready ? 90 : 34); }
      if (br) br.toast(`🧩 掉落「${r.name}」碎片 ×1（${r.to}/${FRAG_NEED}）${r.forced ? ' · 保底送的' : ''}`);
    } else if (r.pity && br) {
      br.toast(`🧩 这次没掉碎片，正确度 ${r.pct}% 约有 ${r.rate}% 概率 · 再读 ${Math.max(1, PITY - r.pity + 1)} 次必掉`);
    }
    return r;
  }

  function merge(id) {
    if (!CATALOG[id]) return { ok: false, why: 'no-such' };
    if (isHidden(id) && !showHidden) return { ok: false, why: 'hidden' };
    if (st.hatched.indexOf(id) >= 0) return { ok: false, why: 'already' };
    if (st.frags[id] < FRAG_NEED) return { ok: false, why: 'lack', have: st.frags[id], need: FRAG_NEED };
    st.hatched.push(id);
    st.merged += 1;
    save();
    const pet = P();
    const adopted = pet && pet.adopt ? pet.adopt(id) : false;
    render();
    const br = bridge();
    if (br) { br.sfx && br.sfx.win(); br.confetti && br.confetti(120); br.toast(`🥚 ${FRAG_NEED} 片碎片合成了一枚「${CATALOG[id].name}」蛋，住进神兽园啦！`); }
    return { ok: true, id, adopted, name: CATALOG[id].name };
  }

  /* ---------------- 图鉴渲染 ---------------- */
  const list = () => poolIds().map(id => {
    const c = CATALOG[id], frags = st.frags[id];
    return { id, ...c, frags, left: Math.max(0, FRAG_NEED - frags), hatched: st.hatched.indexOf(id) >= 0, ready: frags >= FRAG_NEED };
  });
  const totals = () => {
    const ids = poolIds();
    return {
      hatched: st.hatched.filter(id => ids.indexOf(id) >= 0).length, all: ids.length,
      frags: ids.reduce((a, id) => a + st.frags[id], 0),
      cap: ids.length * FRAG_NEED, rolls: st.rolls, drops: st.drops, merged: st.merged, pity: st.pity,
      hidden: showHidden ? 0 : ORDER.length - ids.length,
    };
  };

  function cardHtml(m) {
    const stage = m.hatched && P() && P().stage ? P().stage(m.id) : 0;
    const art = m.hatched
      ? `<img src="assets/pets/${m.id}-${stage}.jpg" alt="${m.name}·${m.stages[stage]}" loading="lazy" onerror="this.closest('.rl-card').classList.add('no-art')">`
      : `<img src="assets/pets/${m.id}-0.jpg" alt="" aria-hidden="true" loading="lazy" onerror="this.closest('.rl-card').classList.add('no-art')">`;
    const pips = Array.from({ length: FRAG_NEED }, (_, i) => `<i class="rl-pip${i < m.frags ? ' is-on' : ''}"></i>`).join('');
    const foot = m.hatched
      ? `<button type="button" class="rl-btn is-open" data-rlpet="${m.id}">🐾 进小屋</button>`
      : m.ready
        ? `<button type="button" class="rl-btn is-merge" data-rlmerge="${m.id}">🥚 合成神兽蛋</button>`
        : `<span class="rl-lack">还差 <strong>${m.left}</strong> 片</span>`;
    return `<li class="rl-card${m.hatched ? ' is-hatched' : ''}${m.ready && !m.hatched ? ' is-ready' : ''}" style="--rl-base:${m.pal.base};--rl-deep:${m.pal.deep};--rl-light:${m.pal.light}">
      <button type="button" class="rl-face" data-rlinfo="${m.id}" aria-label="${m.name}，${m.group}，碎片 ${m.frags}/${FRAG_NEED}${m.hatched ? '，已破壳' : ''}">
        <span class="rl-art">${art}<span class="rl-ghost" aria-hidden="true">${m.frags ? '' : m.icon}</span></span>
        <span class="rl-name">${m.name}<em>${m.group}</em></span>
        <span class="rl-en">${m.en} · ${m.element}属性${m.hidden ? ' · 隐藏款' : ''}</span>
        <span class="rl-pips" aria-hidden="true">${pips}</span>
        <span class="rl-frac">${m.hatched ? '已入册' : `碎片 ${m.frags}/${FRAG_NEED}`}</span>
      </button>
      <span class="rl-foot">${foot}</span>
    </li>`;
  }

  function render() {
    const wrap = $('#relicAlbum'); if (!wrap) return;
    const t = totals();
    const head = $('#relicSummary');
    if (head) {
      const next = st.last ? `上次 ${st.last.pct}% → 掉率 ${rateOf(st.last.pct)}%` : '读完一篇课文就能掷碎片';
      head.innerHTML = `已入册 <strong>${t.hatched}</strong>/${t.all} 只 · 碎片 <strong>${t.frags}</strong>/${t.cap} 片 · 掷了 ${t.rolls} 次中 ${t.drops} 次 · ${next}`
        + (st.pity >= 3 ? `<span class="rl-pity"> 已连续 ${st.pity} 次空手，第 ${PITY - st.pity + 1} 次必掉</span>` : '')
        + (t.hidden ? `<span class="rl-tease"> 🔮 另有 ${t.hidden} 只山海灵宠与镇宅守护尚未现身</span>` : '');
    }
    wrap.innerHTML = list().map(cardHtml).join('');
    const bar = $('#relicFill');
    if (bar) bar.style.width = Math.round(t.frags / t.cap * 100) + '%';
  }

  function info(id) {
    const m = list().find(x => x.id === id); if (!m) return;
    const br = bridge();
    if (br) br.toast(m.hatched ? `🐾 ${m.name} 已经住进神兽园，${m.blurb}` : `🧩 ${m.name}（${m.en}）还差 ${m.left} 片碎片。${m.blurb}`);
  }

  /* 隐藏款开关：本机记忆 + ?hidden=1，方便验收素材，不影响正式玩法 */
  function reveal(on) {
    showHidden = !!on;
    try { localStorage.setItem(SHOW_KEY, showHidden ? '1' : '0'); } catch { /* 隐私模式静默降级 */ }
    render();
    const pet = P();
    if (pet) {
      if (pet.ensure) st.hatched.forEach(id => pet.ensure(id));
      pet.refresh && pet.refresh();
    }
    return { shown: showHidden, hidden: ORDER.filter(isHidden).length, cards: list().length };
  }

  document.addEventListener('click', e => {
    const mg = e.target.closest('[data-rlmerge]');
    if (mg) { merge(mg.dataset.rlmerge); return; }
    const op = e.target.closest('[data-rlpet]');
    if (op) { const pet = P(); if (pet && pet.openDetail) pet.openDetail(op.dataset.rlpet); return; }
    const nf = e.target.closest('[data-rlinfo]');
    if (nf) info(nf.dataset.rlinfo);
  });

  window.addEventListener('coco:reset', () => { st = seed(); save(); render(); });

  window.CoCoRelics = {
    catalog: CATALOG, order: ORDER, need: FRAG_NEED, pity: PITY, tiers: TIERS, rateOf,
    list, totals, roll, drop, merge, render,
    hiddenIds: () => ORDER.filter(isHidden), isHidden, reveal, revealed: () => showHidden,
    frags: id => st.frags[id] || 0,
    hatched: () => st.hatched.slice(),
    isHatched: id => st.hatched.indexOf(id) >= 0,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
})();
