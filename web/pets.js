/* ============================================================
   CoCo Orange · 神兽养成 (P1)
   五种中国神兽 · 五阶段进化 · 照顾属性 · 性格养成 · 学习联动
   纯前端，进度仅存本机 localStorage，不上传任何信息。
   ============================================================ */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
  const bridge = () => window.CoCoBridge || null;
  const STORE_KEY = 'coco-pets-v1';
  const now = () => Date.now();

  /* ---------------- 进化与经验 ---------------- */
  const STAGE_LEVELS = [1, 2, 4, 7, 11];
  const needForLevel = l => 40 + (l - 1) * 25;
  const stageForLevel = l => { let s = 0; for (let i = 0; i < STAGE_LEVELS.length; i++) if (l >= STAGE_LEVELS[i]) s = i; return s; };

  /* ---------------- 魔法修行 ----------------
     每只神兽各自一条能量槽（上限 100），施法一次消耗 50。
     能量靠朗读《魔法苹果》积累：读准一词 +1，读准一句 +10，四句全读通即学会一级魔法并补满。 */
  const MAGIC_MAX = 100, MAGIC_CAST = 50, MAGIC_WORD_PT = 1, MAGIC_LINE_PT = 10, MAGIC_LEVEL = 1, MAGIC_LINES = 4;
  const seedMagic = () => ({ level: 0, energy: 0, casts: 0, lines: [false, false, false, false] });

  /* ---------------- 神兽数据 ---------------- */
  const BEASTS = {
    azure: {
      name: '青龙', en: 'Azure Dragon', element: '木', elementEn: 'Wood',
      stages: ['龙蛋', '幼龙', '青龙仔', '苍龙', '应龙'],
      pal: { base: '#2FA36B', deep: '#176B45', light: '#A9E8C8', accent: '#FFD166', aura: '47,163,107' },
      base: { curiosity: 70, liveliness: 50, bravery: 55, sociability: 50 },
      blurb: '东方木之神兽，温润聪慧，司春生之气。',
    },
    vermilion: {
      name: '朱雀', en: 'Vermilion Bird', element: '火', elementEn: 'Fire',
      stages: ['火蛋', '雏雀', '朱雀仔', '炎雀', '凤凰'],
      pal: { base: '#F0603A', deep: '#C23A1E', light: '#FFC9A8', accent: '#FFD166', aura: '240,96,58' },
      base: { curiosity: 55, liveliness: 75, bravery: 70, sociability: 60 },
      blurb: '南方火之神鸟，热烈勇敢，振翅则流火漫天。',
    },
    tiger: {
      name: '白虎', en: 'White Tiger', element: '金', elementEn: 'Metal',
      stages: ['虎蛋', '幼虎', '白虎仔', '金睛虎', '啸天虎'],
      pal: { base: '#F3EDE0', deep: '#B7A98C', light: '#FFFFFF', accent: '#FFB84D', aura: '255,184,77', mark: '#3A2E39' },
      base: { curiosity: 45, liveliness: 55, bravery: 75, sociability: 45 },
      blurb: '西方金之猛兽，威严果敢，啸声震谷。',
    },
    tortoise: {
      name: '玄武', en: 'Black Tortoise', element: '水', elementEn: 'Water',
      stages: ['玄蛋', '幼龟', '玄武仔', '灵龟', '镇海玄武'],
      pal: { base: '#3A5A8C', deep: '#22375C', light: '#9FB8E0', accent: '#5BC8D8', aura: '58,90,140' },
      base: { curiosity: 50, liveliness: 30, bravery: 35, sociability: 45 },
      blurb: '北方水之灵龟，沉稳坚韧，龟蛇相合，镇守安宁。',
    },
    qilin: {
      name: '麒麟', en: 'Qilin', element: '土', elementEn: 'Earth',
      stages: ['麟蛋', '幼麟', '麒麟仔', '瑞麟', '圣麒麟'],
      pal: { base: '#FFC93C', deep: '#E09A1E', light: '#FFE9B8', accent: '#F0603A', aura: '255,201,60' },
      base: { curiosity: 55, liveliness: 50, bravery: 50, sociability: 75 },
      blurb: '中央土之仁兽，温和祥瑞，踏火而行，不伤生灵。',
    },
  };
  const ORDER = ['azure', 'vermilion', 'tiger', 'tortoise', 'qilin'];

  const CARE = {
    feed: { icon: '🍙', label: '喂食', cost: 6, fx: { fullness: 18, mood: 4, bond: 2 }, xp: 4, persona: { sociability: 1 }, msg: '吃得饱饱的，谢谢你！🍙' },
    play: { icon: '🎾', label: '玩耍', cost: 8, fx: { mood: 14, bond: 6, energy: -10, fullness: -6 }, xp: 6, persona: { liveliness: 2, bravery: 1 }, msg: '玩得好开心呀！🎾' },
    study: { icon: '📖', label: '学习', cost: 12, fx: { knowledge: 10, energy: -8, mood: -3 }, xp: 10, persona: { curiosity: 2 }, msg: '又学到了新知识！📖' },
    rest: { icon: '💤', label: '休息', cost: 4, fx: { energy: 22, mood: 4, fullness: -3 }, xp: 2, persona: { liveliness: -1, curiosity: -1 }, msg: '睡了个好觉，精神多啦～💤' },
    pet: { icon: '🤗', label: '抚摸', cost: 5, fx: { bond: 8, mood: 8 }, xp: 3, persona: { sociability: 2 }, msg: '好喜欢你，再摸摸嘛～🤗' },
  };

  const STAT_META = {
    fullness: { label: '饱食', c1: '#FFC93C', c2: '#FF8A3D' },
    energy: { label: '活力', c1: '#5BC8D8', c2: '#2FA3B8' },
    mood: { label: '心情', c1: '#F79BB0', c2: '#E8639C' },
    knowledge: { label: '知识', c1: '#8F6BE0', c2: '#6A48C0' },
    bond: { label: '亲密', c1: '#3DA465', c2: '#277A47' },
  };
  const PERSONA_SPEC = [
    { k: 'curiosity', lo: '沉稳', hi: '好奇' },
    { k: 'liveliness', lo: '安静', hi: '活泼' },
    { k: 'bravery', lo: '谨慎', hi: '勇敢' },
    { k: 'sociability', lo: '独立', hi: '亲近' },
  ];

  /* ---------------- 本地状态 ---------------- */
  const seedPet = id => ({
    level: 1, xp: 0,
    stats: { fullness: 75, energy: 75, mood: 75, knowledge: 5, bond: 15 },
    personality: { ...BEASTS[id].base },
    learned: [], review: [], lastSeen: now(), born: now(),
    magic: seedMagic(),
  });
  const seed = () => ({ active: 'azure', pets: Object.fromEntries(ORDER.map(id => [id, seedPet(id)])) });

  let state = load();
  let openId = null;
  let transientMood = null;
  let careLock = false;

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return seed();
      const p = JSON.parse(raw); const base = seed(); const pets = {};
      for (const id of ORDER) {
        const sp = (p.pets && p.pets[id]) || {}; const b = base.pets[id];
        const sm = sp.magic || {};
        pets[id] = {
          ...b, ...sp,
          stats: { ...b.stats, ...(sp.stats || {}) },
          personality: { ...b.personality, ...(sp.personality || {}) },
          learned: Array.isArray(sp.learned) ? sp.learned : [],
          review: Array.isArray(sp.review) ? sp.review : [],
          magic: {
            ...b.magic, ...sm,
            lines: Array.isArray(sm.lines) && sm.lines.length === MAGIC_LINES ? sm.lines.map(Boolean) : b.magic.lines,
          },
        };
      }
      const st = { active: ORDER.includes(p.active) ? p.active : 'azure', pets };
      for (const id of ORDER) decay(st.pets[id]);
      return st;
    } catch { return seed(); }
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* 隐私模式静默降级 */ } }
  function decay(pet) {
    const hrs = (now() - (pet.lastSeen || now())) / 3600000;
    if (hrs <= 0) return;
    const d = Math.min(30, Math.floor(hrs * 2));
    if (d > 0) for (const k of ['fullness', 'energy', 'mood']) pet.stats[k] = clamp(Math.max(25, pet.stats[k] - d));
    pet.lastSeen = now();
  }

  /* ---------------- 神兽形象（3D 模型贴图） ---------------- */
  function drawBeast(id, stage) {
    const b = BEASTS[id];
    return `<img class="pet-sprite" src="assets/pets/${id}-${stage}.jpg" alt="${b.name}·${b.stages[stage]}" decoding="async">`;
  }

  /* ---------------- 性格与心情 ---------------- */
  function traits(pet) {
    const P = pet.personality, t = [];
    if (P.curiosity >= 62) t.push('好奇宝宝'); else if (P.curiosity <= 38) t.push('沉稳学者');
    if (P.liveliness >= 62) t.push('活泼好动'); else if (P.liveliness <= 38) t.push('安静乖巧');
    if (P.bravery >= 62) t.push('勇敢冒险'); else if (P.bravery <= 38) t.push('谨慎小心');
    if (P.sociability >= 62) t.push('黏人亲近'); else if (P.sociability <= 38) t.push('独立自主');
    return t;
  }
  function personaText(id, pet) {
    const t = traits(pet), b = BEASTS[id];
    const lead = t.length ? t.slice(0, 2).join('、') : '性格均衡';
    return `它是一只${lead}的${b.name}。${b.blurb}随着你的照顾与陪伴，它的性格还会慢慢变化（本地演示，后续可接入 AI 记忆）。`;
  }
  function moodEmoji(pet) {
    const s = pet.stats;
    if (s.energy < 35) return '💤';
    if (s.fullness < 35) return '🍙';
    if (s.mood >= 70) return '😄';
    if (s.mood >= 45) return '🙂';
    return '🥺';
  }
  function moodLine(id, pet) {
    const s = pet.stats, P = pet.personality;
    if (s.energy < 35) return '有点困了，想休息一下…💤';
    if (s.fullness < 35) return '肚子咕咕叫，想吃点东西～🍙';
    if (s.mood < 40) return '有点没精神，抱抱我好吗？🥺';
    if (P.curiosity >= 62 && s.mood >= 60) return '我想知道更多新单词！带我去学习吧～';
    if (P.liveliness >= 62 && s.mood >= 60) return '精力充沛！要不要一起玩呀？🎾';
    if (P.sociability >= 62 && s.mood >= 60) return '和你在一起真开心，再摸摸我嘛～';
    if (s.mood >= 70) return '今天精神满满，我们一起冒险吧！';
    return '慢慢来，我会一直陪着你。';
  }

  /* ---------------- 成长逻辑 ---------------- */
  function gainXp(id, amount) {
    const pet = state.pets[id]; const oldStage = stageForLevel(pet.level);
    pet.xp += amount; let leveled = false;
    while (pet.xp >= needForLevel(pet.level)) { pet.xp -= needForLevel(pet.level); pet.level++; leveled = true; }
    const newStage = stageForLevel(pet.level);
    if (newStage > oldStage) celebrateEvolution(id, newStage);
    else if (leveled) { const br = bridge(); if (br) { br.sfx.star(); br.toast(`⬆️ ${BEASTS[id].name} 升到了 Lv.${pet.level}！`); } }
    return { leveled, evolved: newStage > oldStage };
  }
  function celebrateEvolution(id, newStage) {
    const b = BEASTS[id], br = bridge();
    if (br) { br.confetti(90); br.sfx.win(); br.toast(`🎉 ${b.name} 进化为 ${b.stages[newStage]}！`); }
    if (openId === id) { const art = $('#pdArt'); if (art) { art.classList.remove('is-evolving'); void art.offsetWidth; art.classList.add('is-evolving'); } }
  }
  function applyCare(id, action) {
    if (careLock || !id) return;
    const c = CARE[action]; if (!c) return;
    const br = bridge();
    if (br && !br.spendCoins(c.cost)) {
      br.sfx.wrong(); br.toast('🪙 金币不够啦，去冒险或课程里答对题目赚金币吧！');
      floatReaction('金币不足', '#C23A1E');
      const btn = $(`#pdCare [data-care="${action}"]`);
      if (btn) { btn.classList.remove('shake'); void btn.offsetWidth; btn.classList.add('shake'); }
      return;
    }
    careLock = true; setTimeout(() => { careLock = false; }, 420);
    const pet = state.pets[id];
    for (const [k, v] of Object.entries(c.fx)) pet.stats[k] = clamp(pet.stats[k] + v);
    for (const [k, v] of Object.entries(c.persona || {})) pet.personality[k] = clamp(pet.personality[k] + v);
    pet.lastSeen = now();
    gainXp(id, c.xp);
    transientMood = c.msg;
    save(); updateDetail(id); renderRoster(); renderCompanion();
    if (br) br.sfx.click();
    floatReaction(`-${c.cost}🪙 +${c.xp}经验`, '#9A5B00');
    setTimeout(() => { transientMood = null; if (openId === id) updateDetail(id); }, 1700);
    /* 学习时顺带教它魔法：朗读《魔法苹果》积累能量 */
    if (action === 'study' && window.CoCoBeastMagic) window.CoCoBeastMagic.open(id);
  }
  function setActive(id) {
    state.active = id; save();
    renderCompanion(); renderRoster(); if (openId) updateDetail(openId);
    const br = bridge(); if (br) { br.sfx.click(); br.toast(`🐾 ${BEASTS[id].name} 现在陪着你学习！`); }
  }

  /* ---------------- 魔法能量：积累与施法 ---------------- */
  function grantEnergy(id, hitWords, lineIdx) {
    const pet = state.pets[id];
    if (!pet) return null;
    const m = pet.magic;
    let gain = Math.max(0, hitWords | 0) * MAGIC_WORD_PT;
    const lineOK = lineIdx != null && m.lines[lineIdx] !== undefined;
    if (lineOK) { m.lines[lineIdx] = true; gain += MAGIC_LINE_PT; }
    const learned = m.lines.every(Boolean) && m.level < MAGIC_LEVEL;
    if (learned) { m.level = MAGIC_LEVEL; m.energy = MAGIC_MAX; }
    else {
      if (m.lines.every(Boolean)) m.level = Math.max(m.level, MAGIC_LEVEL);
      const before = m.energy;
      m.energy = clamp(m.energy + gain, 0, MAGIC_MAX);
      gain = m.energy - before;
    }
    pet.lastSeen = now();
    save(); renderRoster(); renderCompanion(); if (openId === id) updateDetail(id);
    return { gain, learned, magic: m };
  }
  function castMagic(id) {
    const pet = state.pets[id];
    if (!pet) return { ok: false, why: '这只神兽还没孵化' };
    const m = pet.magic, b = BEASTS[id], br = bridge();
    if (m.level < MAGIC_LEVEL) return { ok: false, why: `还没学会魔法，先把《魔法苹果》四句完整读出来` };
    if (m.energy < MAGIC_CAST) return { ok: false, why: `能量不够，还差 ${MAGIC_CAST - m.energy}⚡，再读一遍课文就能补满` };
    m.energy -= MAGIC_CAST;
    m.casts += 1;
    pet.lastSeen = now();
    save(); renderRoster(); renderCompanion(); if (openId === id) updateDetail(id);
    /* 弹窗在 top layer，会盖住 body 上的 canvas，先关掉再放全屏特效 */
    for (const sel of ['#beastMagicDialog', '#petDialog']) { const d = $(sel); if (d && d.open) d.close(); }
    const spell = window.BeastFX ? window.BeastFX.name(id) : '神兽魔法';
    const art = id === state.active ? $('#companionArt') : null;
    const r = art ? art.getBoundingClientRect() : null;
    /* 陪伴徽章在页头，滚到神兽区就出屏了。anchor 一出屏，全屏 canvas 会把神兽本尊画到屏幕外，
       视口里只剩飘进来的刃风——看着像「只有黄丝带，没有白虎」。所以把锚点夹进画面中部安全区。 */
    let anchor = null;
    if (r && r.width) anchor = { x: clamp(r.left + r.width / 2, innerWidth * 0.34, innerWidth * 0.70), y: clamp(r.top + r.height / 2, innerHeight * 0.40, innerHeight * 0.70) };
    if (window.BeastFX) window.BeastFX.cast(id, { anchor, stage: stageForLevel(pet.level) });
    if (br) { br.sfx.win(); br.confetti(60); br.toast(`🪄 ${b.name} 施展「${spell}」！-${MAGIC_CAST}⚡，剩余 ${m.energy}⚡`); }
    floatReaction(`-${MAGIC_CAST}⚡`, '#8F6BE0');
    return { ok: true, magic: m };
  }

  /* 供 beastmagic.js 复用的接口，不暴露内部状态 */
  window.CoCoPets = {
    ids: () => ORDER,
    active: () => state.active,
    beast: id => BEASTS[id],
    magic: id => (state.pets[id] || {}).magic || seedMagic(),
    grantEnergy, castMagic, openDetail,
    refresh: id => { renderRoster(); renderCompanion(); if (openId === id) updateDetail(id); },
    max: MAGIC_MAX, castCost: MAGIC_CAST, wordPt: MAGIC_WORD_PT, linePt: MAGIC_LINE_PT, magicLevel: MAGIC_LEVEL,
  };
  function addWord(list, word, zh, cap) {
    if (!word) return;
    const i = list.findIndex(x => x.word === word);
    if (i >= 0) list.splice(i, 1);
    list.unshift({ word, zh: zh || '' });
    if (list.length > cap) list.length = cap;
  }

  /* ---------------- 学习联动 ---------------- */
  window.addEventListener('coco:answer', e => {
    const { correct, word, zh } = e.detail || {};
    const id = state.active, pet = state.pets[id];
    if (correct) {
      pet.stats.knowledge = clamp(pet.stats.knowledge + 4);
      pet.stats.mood = clamp(pet.stats.mood + 3);
      pet.personality.curiosity = clamp(pet.personality.curiosity + 1);
      addWord(pet.learned, word, zh, 12);
      pet.review = pet.review.filter(x => x.word !== word);
      gainXp(id, 8);
      floatReaction('+5🪙 +8经验', '#2E8B52');
    } else {
      pet.stats.mood = clamp(pet.stats.mood - 1);
      addWord(pet.review, word, zh, 8);
      floatReaction('再试试', '#E09A1E');
    }
    pet.lastSeen = now(); save();
    renderCompanion(); renderRoster(); if (openId === id) updateDetail(id);
  });
  window.addEventListener('coco:quiz', e => {
    const { earned = 0, total = 0 } = e.detail || {};
    const id = state.active, pet = state.pets[id];
    pet.stats.bond = clamp(pet.stats.bond + earned);
    if (total > 0 && earned === total) {
      pet.stats.mood = clamp(pet.stats.mood + 8);
      pet.personality.bravery = clamp(pet.personality.bravery + 2);
      gainXp(id, 15);
      const br = bridge(); if (br) br.toast(`🏅 ${BEASTS[id].name} 为你完美通关感到骄傲！`);
    }
    pet.lastSeen = now(); save();
    renderCompanion(); renderRoster(); if (openId === id) updateDetail(id);
  });
  window.addEventListener('coco:reset', () => {
    state = seed(); save();
    renderCompanion(); renderRoster(); if (openId) updateDetail(openId);
  });
  window.addEventListener('coco:coins', e => {
    updateCareAffordability();
    const d = (e.detail && e.detail.delta) || 0;
    const w = $('#pdCoins');
    if (w && d > 0) { const p = w.closest('.pd-wallet'); if (p) { p.classList.remove('gain'); void p.offsetWidth; p.classList.add('gain'); } }
  });

  /* ---------------- 浮动反馈 ---------------- */
  function floatReaction(text, color) {
    const anchor = $('#companion');
    if (!anchor || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = anchor.getBoundingClientRect();
    const el = document.createElement('span');
    el.className = 'float-reaction'; el.textContent = text;
    el.style.color = color || '#9A5B00';
    el.style.left = (r.left + r.width / 2 - 22) + 'px';
    el.style.top = (r.top - 4) + 'px';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1200);
  }

  /* ---------------- 渲染：陪伴 / 神兽园 ---------------- */
  function renderCompanion() {
    const id = state.active, pet = state.pets[id], b = BEASTS[id], stage = stageForLevel(pet.level);
    const art = $('#companionArt'); if (art) art.innerHTML = drawBeast(id, stage);
    const nm = $('#companionName'); if (nm) nm.textContent = b.name;
    const sub = $('#companionSub'); if (sub) sub.textContent = `Lv.${pet.level} · ${b.stages[stage]}`;
    const md = $('#companionMood'); if (md) md.textContent = moodEmoji(pet);
    const btn = $('#companion'); if (btn) btn.setAttribute('aria-label', `陪伴神兽 ${b.name}，Lv.${pet.level} ${b.stages[stage]}，点击查看神兽小屋`);
  }
  function renderRoster() {
    const wrap = $('#petRoster'); if (!wrap) return;
    wrap.innerHTML = '';
    for (const id of ORDER) {
      const pet = state.pets[id], b = BEASTS[id], stage = stageForLevel(pet.level);
      const need = needForLevel(pet.level), active = id === state.active;
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'pet-card' + (active ? ' is-active' : ''); btn.dataset.pet = id;
      btn.style.setProperty('--pet-accent', b.pal.accent);
      btn.style.setProperty('--pet-aura', b.pal.aura);
      btn.setAttribute('aria-label', `${b.name}，${b.element}属性，Lv.${pet.level} ${b.stages[stage]}${active ? '，陪伴中' : ''}，${pet.magic.level >= MAGIC_LEVEL ? '已学会一级魔法' : '还没学会魔法'}，魔法能量 ${pet.magic.energy}，点击查看神兽小屋`);
      btn.innerHTML = `${active ? `<span class="pet-active-badge" style="background:${b.pal.deep}">陪伴中</span>` : ''}`
        + `<span class="pet-card-art">${drawBeast(id, stage)}</span>`
        + `<span class="pet-card-name">${b.name}<span class="pet-element" style="background:${b.pal.deep}">${b.element}</span></span>`
        + `<span class="pet-card-stage">${b.stages[stage]} · Lv.${pet.level}</span>`
        + `<span class="pet-card-xp pet-bar"><span class="pet-bar-fill" style="width:${Math.round(pet.xp / need * 100)}%"></span></span>`
        + `<span class="pet-card-foot"><span>${moodEmoji(pet)} 心情 ${pet.stats.mood}</span><span>亲密 ${pet.stats.bond}</span><span class="pet-card-magic">${pet.magic.level >= MAGIC_LEVEL ? '🪄' : '⚡'} ${pet.magic.energy}</span></span>`;
      li.appendChild(btn); wrap.appendChild(li);
    }
  }

  /* ---------------- 渲染：神兽小屋 ---------------- */
  const SKELETON = `
    <div class="pd-top">
      <div class="pd-art" id="pdArt"></div>
      <div>
        <div class="pd-headline"><h3 id="pdName"></h3><span class="pet-element" id="pdElement"></span></div>
        <p class="pd-stage-line" id="pdStage"></p>
        <p class="pd-blurb" id="pdBlurb"></p>
        <div class="pd-xp">
          <div class="pd-xp-row"><span id="pdLevel"></span><span id="pdXpText"></span></div>
          <span class="pet-bar"><span class="pet-bar-fill" id="pdXpFill"></span></span>
          <p class="pd-next" id="pdNext"></p>
        </div>
        <div class="pd-mood" id="pdMood"></div>
      </div>
    </div>
    <div>
      <div class="pd-care-head">
        <p class="pd-section-title">照顾 · Care</p>
        <span class="pd-wallet" title="金币余额">🪙 <strong id="pdCoins">0</strong></span>
      </div>
      <div class="care-grid" id="pdCare"></div>
      <p class="care-hint" id="careHint"></p>
    </div>
    <div>
      <p class="pd-section-title">魔法修行 · Beast Magic</p>
      <div class="pm-box" id="pdMagic"></div>
    </div>
    <div>
      <p class="pd-section-title">状态 · Stats</p>
      <div class="stat-list" id="pdStats"></div>
    </div>
    <div>
      <p class="pd-section-title">性格 · Personality</p>
      <div class="persona-list" id="pdPersona"></div>
      <div class="trait-row" id="pdTraits"></div>
      <p class="persona-text" id="pdPersonaText"></p>
    </div>
    <div>
      <p class="pd-section-title">学习足迹 · Learning</p>
      <div class="footprint" id="pdFootprint"></div>
    </div>
    <div class="pd-actions">
      <button class="btn btn-plum" type="button" id="pdActiveBtn"></button>
      <button class="btn btn-ghost" type="button" data-close>关闭</button>
    </div>`;

  function updateCareAffordability() {
    const grid = $('#pdCare'); if (!grid) return;
    const br = bridge();
    const coins = br ? br.getCoins() : Infinity;
    let anyPoor = false;
    for (const btn of grid.querySelectorAll('.care-btn')) {
      const c = CARE[btn.dataset.care]; if (!c) continue;
      const poor = coins < c.cost;
      btn.disabled = poor;
      btn.classList.toggle('is-poor', poor);
      btn.setAttribute('aria-label', `${c.label}，花费 ${c.cost} 金币${poor ? '，金币不足' : ''}`);
      if (poor) anyPoor = true;
    }
    const w = $('#pdCoins'); if (w) w.textContent = coins === Infinity ? '—' : coins;
    const hint = $('#careHint');
    if (hint) hint.textContent = anyPoor
      ? '🪙 金币不够啦——去冒险或课程里答对题目就能赚金币！'
      : '答对题目赚金币，再用金币照顾神兽～';
  }

  function magicBoxHtml(id) {
    const m = state.pets[id].magic;
    const spell = window.BeastFX ? window.BeastFX.name(id) : '神兽魔法';
    const done = m.lines.filter(Boolean).length;
    const canCast = m.level >= MAGIC_LEVEL && m.energy >= MAGIC_CAST;
    return `<p class="pm-spell">一级魔法「<strong>${spell}</strong>」${m.level >= MAGIC_LEVEL ? '<span class="pm-got">已学会</span>' : '<span class="pm-todo">未学会</span>'}</p>
      <div class="pm-energy-row"><span class="pm-energy-label">魔法能量</span><strong class="pm-energy-val">${m.energy} / ${MAGIC_MAX} ⚡</strong></div>
      <span class="pet-bar pm-bar"><span class="pet-bar-fill" style="width:${m.energy}%"></span></span>
      <p class="pm-hint">${m.level >= MAGIC_LEVEL
        ? `施法一次消耗 ${MAGIC_CAST}⚡ · 已施展 <strong>${m.casts}</strong> 次 · 能量不够时再读一遍课文就能补满`
        : `完整读出课文《魔法苹果》四句就学会：读准一词 +${MAGIC_WORD_PT}⚡，读准一句 +${MAGIC_LINE_PT}⚡，全文读通补满 ${MAGIC_MAX}⚡ · 已读准 <strong>${done}</strong>/${MAGIC_LINES} 句`}</p>
      <div class="pm-actions">
        <button class="btn btn-plum" type="button" id="pmLearn">📖 朗读《魔法苹果》</button>
        <button class="btn btn-yellow" type="button" id="pmCast" ${canCast ? '' : 'disabled'}>🪄 施展魔法（-${MAGIC_CAST}⚡）</button>
      </div>
      ${m.level >= MAGIC_LEVEL && m.energy < MAGIC_CAST ? `<p class="pm-block">⚡ 能量还差 ${MAGIC_CAST - m.energy} 点，再读一遍课文就能补满。</p>` : ''}`;
  }

  function openDetail(id) {
    openId = id; transientMood = null;
    const b = BEASTS[id];
    const detail = $('#petDetail');
    detail.style.setProperty('--pet-accent', b.pal.accent);
    detail.style.setProperty('--pet-aura', b.pal.aura);
    detail.innerHTML = SKELETON;
    $('#pdCare').innerHTML = Object.entries(CARE).map(([k, c]) =>
      `<button class="care-btn" type="button" data-care="${k}"><span class="care-ico" aria-hidden="true">${c.icon}</span>${c.label}<span class="care-cost">🪙${c.cost}</span></button>`).join('');
    $('#petDialogKicker').textContent = b.en;
    $('#petDialogTitle').textContent = `${b.name} 的神兽小屋`;
    updateDetail(id);
    const dlg = $('#petDialog'); if (!dlg.open) dlg.showModal();
  }
  function updateDetail(id) {
    if (openId !== id || !$('#pdArt')) return;
    const pet = state.pets[id], b = BEASTS[id], stage = stageForLevel(pet.level), need = needForLevel(pet.level);
    $('#pdArt').innerHTML = drawBeast(id, stage);
    $('#pdName').textContent = b.name;
    const el = $('#pdElement'); el.textContent = `${b.element} · ${b.elementEn}`; el.style.background = b.pal.deep;
    $('#pdStage').textContent = `${b.stages[stage]} · 第 ${stage + 1} / 5 阶段`;
    $('#pdBlurb').textContent = b.blurb;
    $('#pdLevel').textContent = `Lv.${pet.level}`;
    $('#pdXpText').textContent = `${pet.xp} / ${need} XP`;
    $('#pdXpFill').style.width = Math.round(pet.xp / need * 100) + '%';
    $('#pdNext').textContent = stage < 4 ? `再升到 Lv.${STAGE_LEVELS[stage + 1]} 即可进化为 ${b.stages[stage + 1]}` : '已是究极形态，继续陪伴它吧！';
    $('#pdMood').textContent = transientMood || moodLine(id, pet);
    $('#pdStats').innerHTML = Object.entries(STAT_META).map(([k, m]) =>
      `<div class="stat-row" style="--stat-c1:${m.c1};--stat-c2:${m.c2}"><span class="stat-label">${m.label}</span><span class="pet-bar"><span class="pet-bar-fill" style="width:${pet.stats[k]}%"></span></span><span class="stat-val">${pet.stats[k]}</span></div>`).join('');
    $('#pdPersona').innerHTML = PERSONA_SPEC.map(sp =>
      `<div class="persona-row"><span class="persona-lo">${sp.lo}</span><div class="persona-track"><span class="persona-dot" style="left:${pet.personality[sp.k]}%"></span></div><span class="persona-hi">${sp.hi}</span></div>`).join('');
    const t = traits(pet);
    $('#pdTraits').innerHTML = t.length ? t.map(x => `<span class="trait-tag">${x}</span>`).join('') : '<span class="trait-tag">性格均衡</span>';
    $('#pdPersonaText').textContent = personaText(id, pet);
    const learned = pet.learned.slice(0, 12), review = pet.review.slice(0, 8);
    let fp = '';
    if (!learned.length && !review.length) fp = '<span class="footprint-empty">还没有学习记录，去冒险或课程里答题，它就会记下你学会的单词！</span>';
    else {
      if (learned.length) fp += `<div class="footprint-group"><span class="footprint-label">已学会</span>${learned.map(w => `<span class="word-chip">${w.word}${w.zh ? ' · ' + w.zh : ''}</span>`).join('')}</div>`;
      if (review.length) fp += `<div class="footprint-group"><span class="footprint-label">待复习</span>${review.map(w => `<span class="word-chip review">${w.word}${w.zh ? ' · ' + w.zh : ''}</span>`).join('')}</div>`;
    }
    $('#pdFootprint').innerHTML = fp;
    $('#pdMagic').innerHTML = magicBoxHtml(id);
    const ab = $('#pdActiveBtn');
    if (id === state.active) { ab.textContent = '陪伴中 ✓'; ab.disabled = true; }
    else { ab.textContent = '设为陪伴神兽'; ab.disabled = false; }
    updateCareAffordability();
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    if (!$('#petRoster')) return;
    renderCompanion(); renderRoster();
    const comp = $('#companion'); if (comp) comp.addEventListener('click', () => openDetail(state.active));
    $('#petRoster').addEventListener('click', e => { const card = e.target.closest('[data-pet]'); if (card) openDetail(card.dataset.pet); });
    $('#petDetail').addEventListener('click', e => {
      const cb = e.target.closest('[data-care]'); if (cb) { applyCare(openId, cb.dataset.care); return; }
      if (e.target.closest('#pmLearn')) { if (window.CoCoBeastMagic) window.CoCoBeastMagic.open(openId); return; }
      const castBtn = e.target.closest('#pmCast');
      if (castBtn) {
        if (castBtn.disabled) return;
        const r = castMagic(openId);
        if (!r.ok) { const br = bridge(); if (br) { br.sfx.wrong(); br.toast('🪄 ' + r.why); } }
        return;
      }
      if (e.target.closest('#pdActiveBtn')) setActive(openId);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();