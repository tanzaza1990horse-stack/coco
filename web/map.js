/* ============================================================
   魔法地图 · Magic Map
   课程数据源自 magic-english-buddy（作者 xckevin，CC BY-NC-SA 4.0）
   人教 PEP 同步线路（assets/map/pepdata.json）：单元顺序对齐人教版（三年级起点）教材，
   课文、译文、题目全部由本站原创撰写，不复用教材原文、录音与插图；该线路各册不设 Boss 门槛
   拼读岛线路（assets/map/phondata.json）：课程骨架取自 Letters and Sounds（DfE/HMT，OGL v3.0）
   的阶段一听说训练与阶段二 Set 1–5 字母顺序，选词只用官方词库与图注库里已教字母拼得出的词
   点词释义表由 ECDICT（作者 skywind3000，MIT）离线构建，运行时不再请求外部接口
   课堂作答：题目自动朗读，答案要念对才算通过（CoCoASR）；无麦克风/模型不可用时自动退回点选
   仅本机演示数据：进度存 localStorage，不上传、无登录、无付费。
   ============================================================ */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const MAP_KEY = 'coco-map-v1';
  const emit = (name, detail) => { try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch { /* noop */ } };
  const br = () => window.CoCoBridge || {};
  const asr = () => window.CoCoASR || null;

  let data = null;   // 冒险线路
  let pep = null;    // 人教 PEP 同步线路（缺失时自动隐藏开关）
  let phon = null;   // 拼读岛线路（缺失时自动隐藏开关）
  let track = 'adv';
  let activeLv = 0;
  let query = '';

  const levelsOf = tk => (tk === 'phon' ? (phon ? phon.levels : []) : tk === 'pep' ? (pep ? pep.levels : []) : data ? data.levels : []);
  const allLevels = () => levelsOf('adv').concat(levelsOf('pep'), levelsOf('phon'));
  const viewOf = tk => levelsOf(tk);
  const view = () => viewOf(track);
  const badgeOf = lv => lv.badge || `L${lv.level}`;

  /* ---------------- 词表（构建期离线生成，点词时查） ---------------- */
  let gloss = null;
  const GLOSS_KEY = w => String(w).toLowerCase().replace(/’/g, "'").replace(/^'+|'+$/g, '');
  function lookup(word) {
    if (!gloss) return '';
    const k = GLOSS_KEY(word);
    return gloss[k] || gloss[k.replace(/'s$/, '')] || '';
  }
  fetch('assets/map/glossary.json?v=20261220-2')
    .then(r => { if (!r.ok) throw new Error('gloss http ' + r.status); return r.json(); })
    .then(j => { gloss = (j && j.w) || null; })
    .catch(e => console.warn('[coco] 词表加载失败（点词只朗读不释义）:', e));

  /* ---------------- 本地进度（只记最好成绩） ---------------- */
  function loadStore() {
    try {
      const raw = JSON.parse(localStorage.getItem(MAP_KEY) || '{}');
      if (!raw.best || typeof raw.best !== 'object') raw.best = {};
      return raw;
    } catch { return { best: {} }; }
  }
  const ms = loadStore();
  function saveStore() { try { localStorage.setItem(MAP_KEY, JSON.stringify(ms)); } catch { /* 隐私模式静默 */ } }
  const best = id => ms.best[id] || 0;

  function nodeById(id) {
    for (const lv of allLevels()) {
      const n = lv.nodes.find(x => x.id === id);
      if (n) return n;
    }
    return null;
  }
  function bossOf(lv) { return lv ? lv.nodes.find(n => n.type === 'boss') || null : null; }
  /* 跨册门槛：冒险线路认 Boss，人教线路没有 Boss 即不设门槛，拼读岛认上一阶段的最后一课 */
  function gateNode(lv) { return lv && lv.gate === 'last' ? lv.nodes[lv.nodes.length - 1] || null : bossOf(lv); }
  function unlocked(node, lvIdx) {
    if (node.prereq) {
      const p = nodeById(node.prereq);
      return p ? best(p.id) >= 1 : true;
    }
    if (lvIdx === 0) return true;
    const prev = gateNode(view()[lvIdx - 1]);
    return prev ? best(prev.id) >= 1 : true;
  }
  function storyOf(lv, id) { return lv.stories.find(s => s.id === id) || null; }
  function levelStars(lv) { return lv.nodes.reduce((a, n) => a + best(n.id), 0); }
  function levelDone(lv) { return lv.nodes.filter(n => best(n.id) >= 1).length; }
  // 区域解锁 = 上一区域的门槛课已通关（L2 首节点无跨区域 prereq，L3+ 首节点 prereq 即上区 Boss，两者同规则）
  // 人教同步线路每册独立，不设门槛，随时可从任意一课开始；拼读岛按上一阶段最后一课设门槛
  function lvUnlockedFallback(lvIdx, tk) {
    const prev = lvIdx > 0 ? gateNode(viewOf(tk || track)[lvIdx - 1]) : null;
    return prev ? best(prev.id) >= 1 : true;
  }

  /* ---------------- 布局归一化（横图自动转竖版蜿蜒路径） ---------------- */
  const PAD = 42, CANVAS_W = 340;
  function layout(lv) {
    const pts = lv.nodes;
    const xs = pts.map(n => n.x), ys = pts.map(n => n.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const spanX = Math.max(1, maxX - minX), spanY = Math.max(1, maxY - minY);
    const portrait = spanY >= spanX; // 数据本身纵向就纵向；横向路径（如 L2）交换两轴
    const nSpan = portrait ? spanX : spanY;
    const dSpan = portrait ? spanY : spanX;
    const scale = Math.min((CANVAS_W - PAD * 2) / nSpan, 1600 / dSpan);
    const W = Math.round(nSpan * scale) + PAD * 2;
    const H = Math.round(dSpan * scale) + PAD * 2;
    const out = {};
    for (const n of pts) {
      const dn = portrait ? n.x : n.y;
      const dd = portrait ? n.y : n.x;
      out[n.id] = { x: Math.round((dn - (portrait ? minX : minY)) * scale) + PAD, y: Math.round((dd - (portrait ? minY : minX)) * scale) + PAD };
    }
    return { W: Math.max(W, 220), H, pos: out };
  }

  /* ---------------- 地图渲染 ---------------- */
  const tracksEl = $('#mapTracks');
  const tabsEl = $('#mapTabs');
  const canvasEl = $('#mapCanvas');
  const extrasEl = $('#mapExtras');
  const emptyEl = $('#mapEmpty');

  const TRACKS = [
    { id: 'adv', emoji: '🏰', name: '冒险乐园', nameCn: '冒险乐园', short: '冒险', sub: '七大区域 · 故事闯关' },
    { id: 'pep', emoji: '📚', name: 'PEP Sync', nameCn: '人教 PEP 同步', short: '人教', sub: '教材同步 · 一课一单元' },
    { id: 'phon', emoji: '🔤', name: 'Phonics', nameCn: '拼读岛', short: '拼读', sub: '自然拼读 · 阶段一二试点' },
  ];

  function renderTracks() {
    if (!tracksEl) return;
    const list = TRACKS.filter(t => levelsOf(t.id).length);
    if (list.length < 2) { tracksEl.hidden = true; tracksEl.innerHTML = ''; return; }
    tracksEl.hidden = false;
    tracksEl.innerHTML = '';
    for (const t of list) {
      const levels = levelsOf(t.id);
      const nodes = levels.reduce((a, l) => a + l.nodes.length, 0);
      const done = levels.reduce((a, l) => a + levelDone(l), 0);
      const b = document.createElement('button');
      b.type = 'button';
      b.role = 'tab';
      b.className = 'map-track' + (track === t.id ? ' is-active' : '');
      b.setAttribute('aria-selected', String(track === t.id));
      b.dataset.track = t.id;
      b.innerHTML = `<span class="mtk-name">${t.emoji} ${t.nameCn}</span><span class="mtk-sub">${t.sub} · 已闯 ${done}/${nodes}</span>`;
      b.addEventListener('click', () => {
        if (track === t.id) return;
        br().sfx && br().sfx.click();
        track = t.id;
        pickFrontier();
        render();
      });
      tracksEl.appendChild(b);
    }
  }

  function renderTabs() {
    tabsEl.innerHTML = '';
    view().forEach((lv, i) => {
      const open = lvUnlockedFallback(i);
      const b = document.createElement('button');
      b.type = 'button';
      b.role = 'tab';
      b.className = 'map-tab' + (i === activeLv ? ' is-active' : '') + (open ? '' : ' is-locked');
      b.setAttribute('aria-selected', String(i === activeLv));
      b.innerHTML = `<span class="mt-name">${open ? '' : '🔒 '}${badgeOf(lv)} ${lv.nameCn}</span><span class="mt-stars">★${levelStars(lv)}/${lv.nodes.length * 3}</span>`;
      b.addEventListener('click', () => {
        if (!open) {
          const prev = view()[i - 1];
          const last = prev && prev.nodes[prev.nodes.length - 1];
          const what = prev && prev.gate === 'last' ? `最后一课（${(last && last.titleCn) || ''}）` : '守护 Boss（👑）';
          br().toast && br().toast(`🔒 先通关 ${badgeOf(prev)} 的${what}，${lv.nameCn}才会开放`);
          return;
        }
        activeLv = i; render();
      });
      tabsEl.appendChild(b);
    });
  }

  function nodeMatches(node, lv, q) {
    if (!q) return true;
    const hay = [node.title, node.titleCn, node.storyId || '', lv.name, lv.nameCn].join(' ').toLowerCase();
    return hay.includes(q);
  }

  function renderCanvas() {
    const lv = view()[activeLv];
    if (!lv) return;
    const lay = layout(lv);
    const q = query.trim().toLowerCase();
    canvasEl.innerHTML = '';
    canvasEl.dataset.track = track;
    canvasEl.style.setProperty('--map-w', lay.W + 'px');
    canvasEl.style.height = lay.H + 'px';

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'map-lines');
    svg.setAttribute('viewBox', `0 0 ${lay.W} ${lay.H}`);
    for (const n of lv.nodes) {
      if (!n.prereq || !lay.pos[n.prereq]) continue;
      const a = lay.pos[n.prereq], b = lay.pos[n.id];
      const midY = (a.y + b.y) / 2, dx = b.x - a.x;
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', `M ${a.x} ${a.y} C ${a.x + dx * .3} ${midY}, ${a.x + dx * .7} ${midY}, ${b.x} ${b.y}`);
      p.setAttribute('class', 'map-line' + (best(n.id) >= 1 ? ' is-done' : ''));
      svg.appendChild(p);
    }
    canvasEl.appendChild(svg);

    const byId = {};
    lv.nodes.forEach(n => { byId[n.id] = n; });
    for (const n of lv.nodes) {
      const open = unlocked(n, activeLv);
      const tier = best(n.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'map-node'
        + (n.type === 'boss' ? ' is-boss' : n.type === 'challenge' ? ' is-challenge' : n.type === 'bonus' ? ' is-bonus' : n.type === 'treasure' || n.type === 'branch' ? ' is-bonus' : '')
        + (tier >= 1 ? ' is-done' : open ? ' is-ready' : ' is-locked')
        + (q && !nodeMatches(n, lv, q) ? ' is-dim' : '');
      const p = lay.pos[n.id];
      b.style.left = (p.x / lay.W * 100) + '%';
      b.style.top = p.y + 'px';
      b.setAttribute('aria-label', `${n.titleCn} ${n.title}${tier ? `，已获得 ${tier} 颗星` : open ? '，可挑战' : '，未解锁'}`);
      b.innerHTML = `<span class="mn-face">${n.emoji || '📖'}</span>
        <span class="mn-stars" aria-hidden="true">${[1, 2, 3].map(i => `<i class="${i <= tier ? 'on' : ''}">★</i>`).join('')}</span>
        <span class="mn-cap">${n.titleCn || n.title}</span>`;
      b.addEventListener('click', () => {
        if (!open) { br().toast && br().toast('🔒 先完成前面的关卡吧'); return; }
        br().sfx && br().sfx.click();
        if (!n.storyId) openTreasure(n);
        else openLesson(lv, n);
      });
      canvasEl.appendChild(b);
    }
  }

  function renderExtras() {
    const lv = view()[activeLv];
    if (!lv) { extrasEl.hidden = true; extrasEl.innerHTML = ''; return; }
    const placed = new Set(lv.nodes.map(n => n.storyId).filter(Boolean));
    const extras = lv.stories.filter(s => !placed.has(s.id));
    extrasEl.innerHTML = '';
    if (!extras.length) { extrasEl.hidden = true; return; }
    extrasEl.hidden = false;
    const t = document.createElement('p');
    t.className = 'mx-title';
    t.textContent = `📚 ${lv.nameCn}番外故事 · 自由阅读（不计星星）`;
    extrasEl.appendChild(t);
    const row = document.createElement('div');
    row.className = 'mx-row';
    for (const s of extras) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mx-chip';
      b.textContent = s.titleCn || s.title;
      b.addEventListener('click', () => { br().sfx && br().sfx.click(); openReader(null, s, true); });
      row.appendChild(b);
    }
    extrasEl.appendChild(row);
  }

  function renderProgress() {
    const lvs = view();
    const total = lvs.reduce((a, l) => a + l.nodes.length, 0);
    const done = lvs.reduce((a, l) => a + levelDone(l), 0);
    const stars = lvs.reduce((a, l) => a + levelStars(l), 0);
    const others = TRACKS.filter(t => t.id !== track && levelsOf(t.id).length).map(t => {
      const ls = levelsOf(t.id);
      return `${t.short}线路 ${ls.reduce((a, l) => a + levelDone(l), 0)}/${ls.reduce((a, l) => a + l.nodes.length, 0)}`;
    }).join(' · ');
    $('#mapProgress').innerHTML = `已闯 <strong>${done}</strong>/${total} 关 · 累计 <strong>★${stars}</strong>/${total * 3}`
      + (others ? ` · ${others}` : '');
  }

  function render() {
    if (!data) return;
    renderTracks();
    renderTabs();
    renderCanvas();
    renderExtras();
    renderProgress();
    const q = query.trim().toLowerCase();
    const hits = q ? view().reduce((a, l, i) => a + (lvUnlockedFallback(i) ? l.nodes.filter(n => nodeMatches(n, l, q)).length : 0), 0) : 0;
    if (emptyEl) emptyEl.hidden = !q || hits > 0;
  }

  /* ---------------- 课堂弹窗（动态构建） ---------------- */
  const dlg = document.createElement('dialog');
  dlg.className = 'modal modal-lesson';
  dlg.id = 'lessonDialog';
  dlg.setAttribute('aria-labelledby', 'lessonTitle');
  dlg.innerHTML = `
    <div class="modal-head">
      <span class="modal-mascot" id="lessonBadge" aria-hidden="true">📖</span>
      <div class="modal-heading">
        <p class="eyebrow" id="lessonKicker">Magic Map</p>
        <h2 id="lessonTitle">关卡</h2>
      </div>
      <button class="icon-btn modal-close" type="button" id="lessonClose" aria-label="关闭课堂">✕</button>
    </div>
    <div class="ls-phase" id="lsPhaseRead">
      <p class="ls-tip">💡 点一下英文单词：听读音、看中文意思</p>
      <div class="ls-story" id="lsStory"></div>
      <div class="ls-gloss" id="lsGloss" hidden></div>
      <div class="ls-actions">
        <button class="btn btn-ghost" id="lsReadAll" type="button">🔊 朗读全文</button>
        <button class="btn btn-ghost" id="lsStop" type="button" hidden>■ 停止</button>
        <button class="btn btn-plum" id="lsStartQuiz" type="button">开始练习 →</button>
      </div>
    </div>
    <div class="ls-phase" id="lsPhaseQuiz" hidden>
      <div class="ls-dots" id="lsDots" aria-hidden="true"></div>
      <p class="quiz-prompt" id="lsPrompt"></p>
      <div class="quiz-visual" id="lsVisual"></div>
      <div class="quiz-options" id="lsOptions"></div>
      <div class="ls-voicebar">
        <button class="btn btn-mic" id="lsMic" type="button">🎙 读出答案</button>
        <button class="btn btn-ghost btn-mini" id="lsQS" type="button">🔊 重听题目</button>
        <button class="btn btn-ghost btn-mini" id="lsClick" type="button" hidden>🔘 改用点选</button>
        <span class="ls-meter" id="lsMeter" aria-hidden="true"><i id="lsMeterBar"></i></span>
      </div>
      <p class="quiz-feedback" id="lsFeedback" role="status" aria-live="polite"></p>
      <div class="ls-heard" id="lsHeard" hidden></div>
    </div>
    <div class="ls-phase" id="lsPhaseChest" hidden>
      <div class="ls-chest">
        <span class="ls-chest-art" id="lsChestArt" aria-hidden="true">🎁</span>
        <p id="lsChestText"></p>
        <div class="ls-actions">
          <button class="btn btn-yellow" id="lsChestOpen" type="button">打开宝箱！</button>
          <button class="btn btn-ghost" id="lsChestBack" type="button">返回地图</button>
        </div>
      </div>
    </div>
    <div class="ls-phase" id="lsPhaseResult" hidden>
      <div class="ls-result">
        <div class="ls-tier" id="lsTier" role="img"></div>
        <h3 id="lsResultTitle"></h3>
        <p id="lsResultText"></p>
        <div class="result-actions">
          <button class="btn btn-ghost" id="lsRetry" type="button">再挑战 ↺</button>
          <button class="btn btn-plum" id="lsDone" type="button">返回地图 ✓</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(dlg);

  let lesson = null; // { lv, node, story, phase, qi, firstTry, tried, built }

  function phase(name) {
    $('#lsPhaseRead').hidden = name !== 'read';
    $('#lsPhaseQuiz').hidden = name !== 'quiz';
    $('#lsPhaseChest').hidden = name !== 'chest';
    $('#lsPhaseResult').hidden = name !== 'result';
  }
  function stopVoice() { if (window.CoCoVoice) window.CoCoVoice.stop(); }

  function openTreasure(node) {
    lesson = { lv: view()[activeLv], node, story: null };
    $('#lessonBadge').textContent = node.emoji || '🎁';
    $('#lessonKicker').textContent = `${badgeOf(lesson.lv)} ${lesson.lv.nameCn} · 惊喜站`;
    $('#lessonTitle').textContent = `${node.titleCn || node.title} ${node.title || ''}`;
    const done = best(node.id) >= 1;
    $('#lsChestArt').textContent = done ? '🎉' : (node.emoji || '🎁');
    $('#lsChestText').textContent = done ? '这个宝箱已经开过啦——奖励只发一次，放心回去复习前面的故事。' : '这里没有题目，点开宝箱领 1 颗路标星，继续前进！';
    $('#lsChestOpen').hidden = done;
    phase('chest');
    dlg.showModal();
  }
  $('#lsChestOpen').addEventListener('click', () => {
    const node = lesson.node;
    const delta = Math.max(0, 1 - best(node.id));
    ms.best[node.id] = Math.max(best(node.id), 1);
    saveStore();
    if (delta > 0 && br().awardStars) br().awardStars(delta, $('#lsChestArt'));
    br().confetti && br().confetti(50);
    emit('coco:quiz', { earned: delta, total: 1 });
    $('#lsChestArt').textContent = '🎉';
    $('#lsChestText').textContent = delta > 0 ? '宝箱开启！★×1 与 🪙×5 已存进本机钱包。' : '宝箱已开启过，这次不再重复发放。';
    $('#lsChestOpen').hidden = true;
    render();
  });
  $('#lsChestBack').addEventListener('click', () => dlg.close());

  function openLesson(lv, node) {
    const story = storyOf(lv, node.storyId);
    if (!story) { br().toast && br().toast('这一关的故事数据缺失，已跳过'); return; }
    openReader(lv, story, false, node);
  }

  function openReader(lv, story, readOnly, node) {
    lesson = { lv, node, story, readOnly, qi: 0, firstTry: 0, tried: [] };
    $('#lessonBadge').textContent = node ? (node.emoji || '📖') : '📚';
    $('#lessonKicker').textContent = lv
      ? `${badgeOf(lv)} ${lv.nameCn} · ${node ? (node.type === 'boss' ? 'Boss 关' : node.type === 'challenge' ? '挑战' : node.type === 'bonus' ? '彩蛋' : '故事') : '阅读'}`
      : '番外阅读';
    $('#lessonTitle').textContent = `${story.titleCn || ''} ${story.title || ''}`;
    const box = $('#lsStory');
    box.innerHTML = '';
    $('#lsGloss').hidden = true;
    $('#lsGloss').innerHTML = '';
    (story.paras || []).forEach((p, i) => {
      const en = document.createElement('p');
      en.className = 'ls-para';
      const txt = document.createElement('span');
      txt.setAttribute('lang', 'en');
      /* 英文单词做成可点按钮，标点与空格保留为文本，读整句时 textContent 仍是原句 */
      (String(p.t).match(/[A-Za-z][A-Za-z'’]*|[^A-Za-z]+/g) || []).forEach(chunk => {
        if (!/^[A-Za-z]/.test(chunk)) { txt.appendChild(document.createTextNode(chunk)); return; }
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ls-word';
        b.dataset.w = chunk;
        b.textContent = chunk;
        b.setAttribute('aria-label', `朗读并解释 ${chunk}`);
        b.addEventListener('click', () => tapWord(b, p, i + 1));
        txt.appendChild(b);
      });
      const sp = document.createElement('button');
      sp.type = 'button';
      sp.className = 'ls-speak';
      sp.textContent = '🔊';
      sp.setAttribute('aria-label', `朗读第 ${i + 1} 句`);
      sp.addEventListener('click', () => speakPara(p.t, sp));
      en.appendChild(sp); en.appendChild(txt);
      const zh = document.createElement('p');
      zh.className = 'ls-para-zh';
      zh.textContent = p.zh || '';
      box.appendChild(en); box.appendChild(zh);
    });
    $('#lsStartQuiz').textContent = readOnly ? '读完啦，关闭 ✓' : '开始练习 →';
    phase('read');
    if (!dlg.open) dlg.showModal();
  }
  function tapWord(btn, para, idx) {
    const word = btn.dataset.w;
    $$('#lsStory .ls-word.is-picked, #lsOptions .quiz-opt.is-picked').forEach(x => x.classList.remove('is-picked'));
    btn.classList.add('is-picked');
    showGloss(word, lookup(word), para, idx);
    speakWord(word);
  }
  function speakWord(word) {
    if (!br().soundOn || !br().soundOn() || !window.CoCoVoice) { br().toast && br().toast('🔇 音效已关闭，请直接看释义'); return; }
    const ok = window.CoCoVoice.speak(word, { context: 'word', onEnd: warnDead });
    if (!ok) br().toast && br().toast('当前设备不支持语音，请直接看释义');
  }
  function showGloss(word, cn, para, idx) {
    const box = $('#lsGloss');
    let html = `<span class="lg-word">${esc(word)}</span><button class="lg-say" type="button" aria-label="再读一遍这个词">🔊</button>`;
    html += cn ? `<span class="lg-cn">${esc(cn)}</span>` : `<span class="lg-cn lg-none">词表里还没有它</span>`;
    if (para && para.zh) html += `<span class="lg-zh">第 ${idx} 句：${esc(para.zh)}</span>`;
    if (!cn && para && para.t) html += `<button class="lg-line" type="button">🔊 读整句</button>`;
    box.innerHTML = html;
    box.hidden = false;
    const again = box.querySelector('.lg-say');
    if (again) again.addEventListener('click', () => speakWord(word));
    const line = box.querySelector('.lg-line');
    if (line) line.addEventListener('click', () => speakPara(para.t, null));
    try { box.scrollIntoView({ block: 'nearest' }); } catch { /* noop */ }
  }
  function speakPara(t, btn) {
    if (!br().soundOn || !br().soundOn() || !window.CoCoVoice) { stopVoice(); br().toast && br().toast('🔇 音效已关闭，请直接阅读文字'); return; }
    btn && btn.classList.add('is-speaking');
    /* 不再在这里额外 stop：CoCoVoice.speak 内部只做一次 cancel，并留出与下一条的安全间隔 */
    const ok = window.CoCoVoice.speak(t, { context: 'story', onEnd: err => { btn && btn.classList.remove('is-speaking'); warnDead(err); } });
    if (!ok) { btn && btn.classList.remove('is-speaking'); br().toast && br().toast('当前设备不支持语音，请阅读文字'); }
  }
  function warnDead(err) {
    if (err && window.CoCoVoice.engine && window.CoCoVoice.engine() === 'off') br().toast && br().toast('设备语音引擎没有响应，已切换为文字朗读');
  }
  $('#lsReadAll').addEventListener('click', () => {
    if (!br().soundOn || !br().soundOn() || !window.CoCoVoice) { br().toast && br().toast('🔇 音效已关闭，请直接阅读文字'); return; }
    $('#lsReadAll').hidden = true; $('#lsStop').hidden = false;
    const paras = $$('#lsStory .ls-para span[lang]');
    let i = 0;
    const reset = () => { $('#lsReadAll').hidden = false; $('#lsStop').hidden = true; };
    const next = () => {
      if (!dlg.open || i >= paras.length) { reset(); return; }
      const btn = paras[i].previousElementSibling;
      const ok = window.CoCoVoice.speak(paras[i].textContent, {
        context: 'story',
        onEnd: err => { btn && btn.classList.remove('is-speaking'); if (err || !dlg.open) { warnDead(err); reset(); return; } i++; setTimeout(next, 260); },
      });
      if (!ok) { reset(); return; }
      btn && btn.classList.add('is-speaking');
    };
    next();
  });
  $('#lsStop').addEventListener('click', () => { stopVoice(); $('#lsReadAll').hidden = false; $('#lsStop').hidden = true; });
  $('#lsStartQuiz').addEventListener('click', () => {
    if (lesson.readOnly) { dlg.close(); return; }
    if (!(lesson.story.quiz || []).length) { finish(3); return; }
    lesson.qi = 0; lesson.firstTry = 0; lesson.tried = lesson.story.quiz.map(() => false);
    newVoice();
    phase('quiz');
    renderQuestion();
  });
  $('#lessonClose').addEventListener('click', () => { stopVoice(); dlg.close(); });
  dlg.addEventListener('click', e => { if (e.target === dlg) { stopVoice(); dlg.close(); } });
  dlg.addEventListener('close', () => {
    stopVoice();
    meter(false);
    if (lesson && lesson.v) { lesson.v.busy = false; lesson.v.ready = false; }
    $('#lsReadAll').hidden = false; $('#lsStop').hidden = true;
  });

  /* ---------------- 语音作答：题目朗读 + 念对才算通过 ---------------- */
  let forceClick = false;                       // 演示/测试用：关掉语音作答走点选
  const voiceCapable = () => !!asr() && asr().canMic() && !asr().failed && asr().heavy().ok
    && !forceClick;
  const isBuild = q => q.type === 'word_builder' || q.type === 'sentence_order';
  const answerWords = q => q.type === 'sentence_order'
    ? (q.order || String(q.correct || '').split(/\s+/))
    : [String(q.type === 'fill_blank' ? (q.blank || q.correct) : q.correct)];
  /* 题干朗读文本：填空题把空格念成 blank，中文指令换成等值的英文指令 */
  function promptSpeech(q) {
    if (q.type === 'fill_blank') return String(q.question).replace(/_{2,}/, 'blank');
    if (q.type === 'word_builder') return 'Spell the word.';
    if (q.type === 'sentence_order') return 'Put the words in order.';
    return String(q.question || '');
  }
  function newVoice() {
    const A = asr();
    lesson.v = { click: !voiceCapable(), busy: false, ready: false, miss: 0 };
    if (lesson.v.click) {
      /* 被门控挡下时得说清为什么没有 🎙，不然家长以为站点坏了 */
      const gate = A && A.heavy && A.heavy();
      if (gate && !gate.ok && A.canMic()) lesson.v.tip = gate.why + '（朗读照常）';
      return;
    }
    if (A.promise) return;
    /* 开场朗读和地图重绘正占着内存与主线程，此时再拉 51MB 模型是华为上最容易被杀的一下，挪到空闲帧 */
    const warm = () => A.init().catch(() => setClickMode('听取模型没能加载，改用点选作答'));
    (window.requestIdleCallback || (cb => setTimeout(cb, 1500)))(warm, { timeout: 6000 });
  }
  function askQuestion(q) {
    const t = promptSpeech(q);
    if (!t || !br().soundOn || !br().soundOn() || !window.CoCoVoice) return;
    window.CoCoVoice.speak(t, { context: 'talk', onEnd: warnDead });
  }
  /* 切成点选作答后，把「大声读」的提示和标记一并撤掉，别留着误导孩子 */
  function stripVoiceHints(q) {
    $('#lsOptions').classList.remove('is-voice');
    const sm = $('#lsPrompt small');
    if (!sm) return;
    sm.textContent = q.type === 'fill_blank' ? '选出能填进空格的单词'
      : q.type === 'image_choice' ? '点一点正确的选项'
      : q.type === 'word_builder' ? '按顺序点字母，拼出英文单词'
      : '按顺序点单词，连成完整句子';
  }
  function setClickMode(msg) {
    if (!lesson || !lesson.v || lesson.v.click) return;
    lesson.v.click = true;
    lesson.v.ready = false;
    const q = (lesson.story.quiz || [])[lesson.qi];
    if (q) { stripVoiceHints(q); say(msg, 'tip'); syncVoiceBar(q); if (isBuild(q)) checkBuild(q); }
  }
  function say(msg, kind) {
    const fb = $('#lsFeedback');
    fb.textContent = msg;
    fb.className = 'quiz-feedback' + (kind ? ' ' + kind : '');
  }
  function syncVoiceBar(q) {
    const A = asr(), mic = $('#lsMic'), skip = $('#lsClick');
    if (lesson.v.click) { mic.hidden = true; skip.hidden = true; return; }
    mic.hidden = false;
    skip.hidden = lesson.v.miss < 2;
    mic.disabled = !!lesson.v.busy;
    const wait = isBuild(q) && !lesson.v.ready;
    mic.classList.toggle('is-ready', !wait && !lesson.v.busy);
    mic.textContent = lesson.v.busy ? (A.promise && !A.failed ? '🤔 正在听…' : '🎙 正在听…')
      : wait ? '🎙 先拼好再读' : '🎙 读出答案';
  }
  function meter(v) {
    const wrap = $('#lsMeter'), bar = $('#lsMeterBar');
    if (v === false) { wrap.hidden = true; bar.style.width = '0%'; return; }
    wrap.hidden = false;
    bar.style.width = Math.min(100, Math.round(12 + v * 320)) + '%';
  }
  function paintHeard(q, r) {
    const A = asr(), box = $('#lsHeard'), chips = answerWords(q);
    const near = chips.filter((w, i) => r.per[i] > 0 && r.per[i] < A.FULL);
    const gone = chips.filter((w, i) => !r.per[i]);
    box.innerHTML = `<span class="lh-label">🎧 我听到：</span><b>${esc(r.transcript)}</b><span class="lh-pct">${r.pct}%</span>`
      + (near.length ? `<span class="lh-note">${esc(near.join('、'))} 按近音计分</span>` : '')
      + (gone.length ? `<span class="lh-miss">没听到：${esc(gone.join('、'))}</span>` : '');
    box.hidden = false;
  }
  function optBtn(q, value) {
    const i = (q.options || []).findIndex(o => String(o.value) === String(value));
    return i < 0 ? null : $$('#lsOptions .quiz-opt')[i];
  }
  async function sayCheck(q) {
    const A = asr();
    if (lesson.v.busy || lesson.v.click || !A) return;
    if (isBuild(q) && !lesson.v.ready) { say('✍️ 先把上面的词按顺序点好，再来读答案', 'tip'); return; }
    lesson.v.busy = true;
    stopVoice();
    syncVoiceBar(q);
    meter(0.02);
    let blob = null, why = '';
    try { blob = await A.capture({ maxMs: 7000, onLevel: v => dlg.open && meter(v) }); }
    catch (e) { why = e && e.name === 'NotAllowedError' ? '麦克风权限没开' : '没录到声音'; }
    meter(false);
    if (!dlg.open) { lesson.v.busy = false; return; }
    if (!blob) {
      lesson.v.busy = false;
      say('🎙 ' + (why || '没录到声音') + '，再点一次试试', 'tip');
      if (why.indexOf('权限') >= 0) setClickMode('没有麦克风权限，改用点选作答');
      else syncVoiceBar(q);
      return;
    }
    syncVoiceBar(q);
    const r = await A.hear(blob, answerWords(q));
    lesson.v.busy = false;
    if (!dlg.open) return;
    if (!r) { say('😶 没听清，凑近麦克风再读一次', 'tip'); syncVoiceBar(q); return; }
    paintHeard(q, r);
    const chips = answerWords(q);
    if (r.pct >= A.PASS) {
      lesson.v.miss = 0;
      if (!isBuild(q)) { const b = optBtn(q, q.correct); return afterAnswer(true, q, b || undefined); }
      return afterAnswer(true, q);
    }
    lesson.v.miss += 1;
    lesson.tried[lesson.qi] = true;
    br().sfx && br().sfx.wrong();
    const picked = A.closest((q.options || []).map(o => ({ text: String(o.value), ref: o })), r.said);
    if (picked.ref && picked.sc >= 0.8 && String(picked.ref.value) !== String(q.correct)) {
      const b = optBtn(q, picked.ref.value);
      if (b) { b.classList.add('is-wrong'); b.disabled = true; }
      say(`✗ 你念的是 “${picked.ref.text || picked.ref.value}”，再看看题目问的是什么`, 'bad');
    } else {
      const hard = chips.filter((w, i) => r.per[i] < A.FULL);
      say(`✗ 正确度 ${r.pct}%，把 ${hard.join('、') || chips.join(' ')} 再读清楚一点`, 'bad');
    }
    if (lesson.v.miss >= 2) $('#lsClick').hidden = false;
    syncVoiceBar(q);
  }
  $('#lsMic').addEventListener('click', () => {
    const q = lesson && lesson.story && (lesson.story.quiz || [])[lesson.qi];
    if (q) sayCheck(q);
  });
  $('#lsQS').addEventListener('click', () => {
    const q = lesson && lesson.story && (lesson.story.quiz || [])[lesson.qi];
    if (q) askQuestion(q);
  });
  $('#lsClick').addEventListener('click', () => setClickMode('好，先点选作答 ✓ 等会儿再回来练朗读 🎙'));

  /* ---------------- 题目渲染 ---------------- */
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function renderDots() {
    const dots = $('#lsDots');
    dots.innerHTML = '';
    lesson.story.quiz.forEach((_, i) => {
      const d = document.createElement('span');
      d.className = 'quiz-dot' + (i < lesson.qi ? ' is-done' : i === lesson.qi ? ' is-current' : '');
      dots.appendChild(d);
    });
  }

  function renderQuestion() {
    const q = lesson.story.quiz[lesson.qi];
    $('#lsFeedback').textContent = '';
    $('#lsFeedback').className = 'quiz-feedback';
    lesson.v = lesson.v || { click: !voiceCapable(), busy: false, ready: false, miss: 0 };
    lesson.v.ready = false;
    lesson.v.miss = 0;
    $('#lsHeard').hidden = true;
    $('#lsHeard').innerHTML = '';
    meter(false);
    const vis = $('#lsVisual');
    const opts = $('#lsOptions');
    vis.innerHTML = ''; opts.innerHTML = '';
    opts.className = 'quiz-options';

    if (q.type === 'image_choice' || q.type === 'fill_blank') {
      const byVoice = !lesson.v.click;
      if (q.type === 'fill_blank') {
        $('#lsPrompt').innerHTML = `${esc(q.question).replace(/_{2,}/, '<span class="ls-blankword" id="lsBlankSlot">◄►</span>')}<small>${byVoice ? '大声读出能填进空格的单词' : '选出能填进空格的单词'}</small>`;
      } else {
        $('#lsPrompt').innerHTML = `${esc(q.question)}<small>${byVoice ? '大声读出你的答案' : '点一点正确的选项'}</small>`;
      }
      if (q.type === 'image_choice') opts.classList.add('options-img');
      if (!lesson.v.click) opts.classList.add('is-voice');
      (q.options || []).forEach(o => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'quiz-opt';
        b.innerHTML = q.type === 'image_choice'
          ? `<span class="oi-emoji" aria-hidden="true">${o.image || ''}</span><span>${esc(o.text || o.value)}</span>`
          : esc(o.text || o.value);
        b.addEventListener('click', () => {
          /* 语音作答时点选项＝听一遍这个单词的读音和意思，不作答 */
          if (lesson.v.click) return pickOption(b, o.value, q);
          $$('#lsOptions .quiz-opt').forEach(x => x.classList.remove('is-picked'));
          b.classList.add('is-picked');
          speakWord(String(o.text || o.value));
          const cn = lookup(String(o.value));
          $('#lsHeard').innerHTML = `<span class="lh-label">🔊 ${esc(String(o.text || o.value))}</span>` +
            (cn ? `<span class="lh-note">${esc(cn)}</span>` : '') +
            `<span class="lh-miss">念出答案才算答对 🎙</span>`;
          $('#lsHeard').hidden = false;
        });
        opts.appendChild(b);
      });
    } else {
      // word_builder / sentence_order → 点选拼搭，拼对后再读出来
      const isWord = q.type === 'word_builder';
      const byVoice = !lesson.v.click;
      $('#lsPrompt').innerHTML = `${esc(q.question)}<small>${isWord ? '按顺序点字母，拼出英文单词' : '按顺序点单词，连成完整句子'}${byVoice ? ' · 拼好再读出来 🎙' : ''}</small>`;
      lesson.built = [];
      lesson.pool = shuffle([...(q.letters || [])]).map((v, i) => ({ v, i, used: false }));
      const strip = document.createElement('div');
      strip.className = 'ls-strip';
      strip.id = 'lsStrip';
      vis.appendChild(strip);
      const chips = document.createElement('div');
      chips.className = 'ls-chips';
      chips.id = 'lsChips';
      lesson.pool.forEach(it => {
        const c = document.createElement('button');
        c.type = 'button';
        c.className = 'ls-chip';
        c.textContent = it.v;
        c.addEventListener('click', () => { if (it.used) return; it.used = true; c.disabled = true; lesson.built.push(it); paintStrip(); checkBuild(q); });
        chips.appendChild(c);
      });
      vis.appendChild(chips);
    }
    renderDots();
    syncVoiceBar(q);
    if (lesson.v.tip) { say(lesson.v.tip, 'tip'); delete lesson.v.tip; }
    askQuestion(q);
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function paintStrip() {
    const strip = $('#lsStrip');
    if (!strip) return;
    strip.innerHTML = '';
    lesson.built.forEach((it, idx) => {
      const t = document.createElement('span');
      t.className = 'ls-slot';
      t.textContent = it.v;
      t.addEventListener('click', () => {
        it.used = false;
        lesson.built.splice(idx, 1);
        const chip = $$('#lsChips .ls-chip')[lesson.pool.indexOf(it)];
        if (chip) chip.disabled = false;
        paintStrip();
      });
      strip.appendChild(t);
    });
    if (!lesson.built.length) strip.innerHTML = '<span class="ls-slot is-empty">tap ▽</span>';
  }

  function checkBuild(q) {
    const parts = q.type === 'word_builder' ? String(q.correct).split('') : (q.order || String(q.correct).split(' '));
    if (lesson.built.length < parts.length) return;
    const joined = lesson.built.map(x => x.v);
    const ok = q.type === 'word_builder'
      ? joined.join('').toLowerCase() === String(q.correct).toLowerCase()
      : joined.join(' ') === parts.join(' ');
    if (ok) {
      if (lesson.v.click) return afterAnswer(true, q);
      /* 拼对只算一半，还要把答案读准 */
      lesson.v.ready = true;
      say(`🎙 拼对啦！现在大声读出来：${lesson.built.map(x => x.v).join(q.type === 'word_builder' ? '' : ' ')}`, 'tip');
      syncVoiceBar(q);
      return;
    }
    else {
      const fb = $('#lsFeedback');
      fb.textContent = q.type === 'word_builder' ? '✗ 拼不对？看看中文提示，再试一次' : '✗ 语序不太对，再想想小耳朵听：哪句更顺？';
      fb.className = 'quiz-feedback bad';
      br().sfx && br().sfx.wrong();
      const strip = $('#lsStrip');
      strip.classList.remove('shake'); void strip.offsetWidth; strip.classList.add('shake');
      lesson.tried[lesson.qi] = true;
      setTimeout(() => { lesson.built.forEach(it => { it.used = false; }); lesson.built = []; paintStrip(); $$('#lsChips .ls-chip').forEach(c => { c.disabled = false; }); }, 700);
    }
  }

  function pickOption(btn, value, q) {
    if (String(value) === String(q.correct)) afterAnswer(true, q, btn);
    else {
      btn.classList.add('is-wrong');
      btn.disabled = true;
      lesson.tried[lesson.qi] = true;
      const fb = $('#lsFeedback');
      fb.textContent = '✗ 再看一眼故事，试试看！';
      fb.className = 'quiz-feedback bad';
      br().sfx && br().sfx.wrong();
    }
  }

  function afterAnswer(firstTryNow, q, btn) {
    if (firstTryNow && !lesson.tried[lesson.qi]) lesson.firstTry += 1;
    if (lesson.v) lesson.v.ready = false;
    $('#lsMic').hidden = true;
    $('#lsClick').hidden = true;
    if (q.type === 'fill_blank') {
      const slot = $('#lsBlankSlot');
      if (slot) slot.textContent = q.blank || q.correct;
    }
    $$('#lsOptions .quiz-opt').forEach(b => { b.disabled = true; });
    if (btn) btn.classList.add('is-correct');
    const fb = $('#lsFeedback');
    fb.textContent = `✓ Yes! ${q.type === 'word_builder' ? q.correct : (q.correct || '')}`;
    fb.className = 'quiz-feedback good';
    br().sfx && br().sfx.correct();
    setTimeout(() => {
      lesson.qi += 1;
      if (lesson.qi >= lesson.story.quiz.length) finish(tierFor());
      else renderQuestion();
    }, 950);
  }

  function tierFor() {
    const total = lesson.story.quiz.length || 1;
    const acc = lesson.firstTry / total;
    return acc >= 1 ? 3 : acc >= 0.6 ? 2 : 1;
  }

  /* ---------------- 结算：只补发与最好成绩的差额 ---------------- */
  function finish(tier) {
    const node = lesson.node;
    const prev = node ? best(node.id) : 0;
    const delta = node ? Math.max(0, tier - prev) : 0;
    if (node && tier > prev) { ms.best[node.id] = tier; saveStore(); }
    const slots = [1, 2, 3].map(i => `<i class="${i <= tier ? 'on' : ''}">★</i>`).join('');
    $('#lsTier').innerHTML = slots;
    $('#lsTier').setAttribute('aria-label', `本关获得 ${tier} 颗星`);
    let text;
    if (!node) {
      $('#lsResultTitle').textContent = '读完啦！';
      $('#lsResultText').textContent = '番外故事不记星星，回到地图继续冒险吧。';
      phase('result');
      return;
    }
    if (delta > 0) {
      $('#lsResultTitle').textContent = tier === 3 ? '完美！Perfect!' : '通关！Well done!';
      text = `本次成绩 ★×${tier}`;
      if (prev > 0) text += `（最好成绩 ★×${prev}）`;
      text += `，新增加 ${delta} 星 = 🪙×${delta * 5}。`;
      br().awardStars && br().awardStars(delta, $('#lsTier'));
      br().confetti && br().confetti(tier === 3 ? 90 : 50);
      emit('coco:quiz', { earned: delta, total: 3 });
      /* 只有刷新最好成绩才掷碎片，重复低分关不会白送 */
      const rl = window.CoCoRelics;
      if (rl) rl.drop(Math.round(lesson.firstTry / (lesson.story.quiz.length || 1) * 100), 'map');
    } else {
      $('#lsResultTitle').textContent = tier === 3 ? '又是满星！🌟' : '练习完成！';
      text = `本关最好成绩 ★×${prev} 已保留——同一关卡不会重复得分，冲 ★×3 才有新星星哦。`;
    }
    text += ` 全部 ${lesson.story.quiz.length} 题里，一次答对 ${lesson.firstTry} 题。`;
    $('#lsResultText').textContent = text;
    $('#lsRetry').textContent = tier < 3 ? '冲 ★×3 ↺' : '再玩一次 ↺';
    phase('result');
    render();
  }

  $('#lsRetry').addEventListener('click', () => {
    const { lv, node, story } = lesson;
    openReader(lv, story, false, node);
    lesson.qi = 0; lesson.firstTry = 0; lesson.tried = (story.quiz || []).map(() => false);
    phase('quiz');
    renderQuestion();
  });
  $('#lsDone').addEventListener('click', () => dlg.close());

  /* ---------------- 搜索联动 ---------------- */
  function findHit(low) {
    const pairs = TRACKS.map(t => [t.id, levelsOf(t.id)]).filter(([, lvs]) => lvs.length);
    for (const [tk, lvs] of pairs) {
      const idx = lvs.findIndex((lv, i) => (tk === 'pep' || lvUnlockedFallback(i, tk)) && lv.nodes.some(n => nodeMatches(n, lv, low)));
      if (idx >= 0) return { track: tk, idx };
    }
    return null;
  }
  function filter(q) {
    query = q || '';
    const low = query.trim().toLowerCase();
    if (low) {
      const hit = findHit(low);
      if (hit && (hit.track !== track || hit.idx !== activeLv)) { track = hit.track; activeLv = hit.idx; }
    }
    render();
    if (!low) return -1;
    return view().reduce((a, lv, i) => a + (lvUnlockedFallback(i) ? lv.nodes.filter(n => nodeMatches(n, lv, low)).length : 0), 0);
  }

  /* ---------------- 重置联动 + 启动 ---------------- */
  window.addEventListener('coco:reset', () => { ms.best = {}; saveStore(); pickFrontier(); render(); });

  function pickFrontier() {
    const lvs = view();
    if (track === 'pep') {
      const idx = lvs.findIndex(lv => levelDone(lv) < lv.nodes.length);
      activeLv = idx < 0 ? 0 : idx;
      return;
    }
    let idx = 0;
    lvs.forEach((lv, i) => {
      if (lvUnlockedFallback(i) && levelDone(lv) < lv.nodes.length) idx = i;
    });
    activeLv = idx;
  }

  /* 可选线路加载失败就整条隐藏，不连累冒险线路 */
  const loadTrack = (url, label) => fetch(url)
    .then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
    .catch(e => { console.warn(`[coco] ${label}加载失败，该线路暂时隐藏:`, e); return null; });

  Promise.all([
    fetch('assets/map/mapdata.json?v=20261220-2')
      .then(r => { if (!r.ok) throw new Error('map http ' + r.status); return r.json(); }),
    loadTrack('assets/map/pepdata.json?v=20261220-2', '人教 PEP 同步线路'),
    loadTrack('assets/map/phondata.json?v=20261220-2', '拼读岛线路'),
  ])
    .then(([d, p, h]) => {
      data = d;
      pep = p && Array.isArray(p.levels) && p.levels.length ? p : null;
      phon = h && Array.isArray(h.levels) && h.levels.length ? h : null;
      pickFrontier();
      window.CoCoMap = { filter, click: on => { forceClick = !!on; } };
      render();
    })
    .catch(e => {
      console.warn('[coco] 地图数据加载失败:', e);
      canvasEl.innerHTML = '<p class="map-error">🗺️ 地图数据加载失败，请刷新重试。</p>';
    });
})();
