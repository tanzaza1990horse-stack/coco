/* 趣味魔法 · 跟读咒语模块
   录音：getUserMedia + MediaRecorder 真实录音（可回放），电平驱动挥杖动画；
   评分：自托管 Whisper（transformers.js + WASM）本地转写后词级对齐，模型加载/推理失败时降级离线节奏估算（明确标注）；
   奖励：≥75% 成功（首次 +5🪙，凝成收藏卡再 +15🪙）并按句意具现物体；同一咒语连续 5 次流利施法凝成收藏卡（正面物体 / 背面咒语）。 */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const bridge = () => window.CoCoBridge;

  const LEVELS = [
    { lv: 1, name: '入门咒语', sub: '押韵短语' },
    { lv: 2, name: '一二年级', sub: '经典绕口令' },
    { lv: 3, name: '三年级', sub: '连读挑战' },
    { lv: 4, name: '四年级', sub: '终极咒语' },
  ];
  const SPELLS = [
    { id: 'redbus', lv: 1, en: 'Red bus, blue bus', zh: '红色巴士，蓝色巴士', tip: 'red 与 blue 两个颜色词连读，节奏稳稳的。', fx: { hues: [355, 210] }, conjure: [{ k: 'bus', c: 'red' }, { k: 'bus', c: 'blue' }] },
    { id: 'bigpig', lv: 1, en: 'Big pig in a wig', zh: '戴假发的大猪', tip: 'pig 和 wig 押 ig 韵，嘴巴张大一点。', conjure: [{ k: 'pig' }, { k: 'wig' }] },
    { id: 'cathat', lv: 1, en: 'Cat in a hat', zh: '戴帽子的猫', tip: 'cat 和 hat 押 at 韵，短促清脆。', conjure: [{ k: 'cat' }, { k: 'hat' }] },
    { id: 'tenpens', lv: 1, en: 'Ten red pens', zh: '十支红钢笔', tip: 'ten 和 pens 押 en 韵，尾音 n 别丢。', fx: { hues: [355, 48] }, conjure: [{ k: 'pen', c: 'red' }, { k: 'pen', c: 'red' }, { k: 'pen', c: 'red' }] },
    { id: 'shesells', lv: 2, en: 'She sells seashells', zh: '她卖海贝壳', tip: 'she 与 sea 交替，舌尖靠近下齿。', conjure: [{ k: 'shell' }, { k: 'shell' }, { k: 'shell' }] },
    { id: 'peter', lv: 2, en: 'Peter Piper picked peppers', zh: '彼得·派珀摘辣椒', tip: 'p 是轻爆破音，后面不要加「呃」。', conjure: [{ k: 'pepper', c: 'green' }, { k: 'pepper', c: 'red' }, { k: 'pepper', c: 'green' }] },
    { id: 'fuzzy', lv: 2, en: 'Fuzzy Wuzzy was a bear', zh: '毛茸茸的熊', tip: 'fuzzy 的 z 是声带振动的嗡嗡音。', conjure: [{ k: 'bear' }] },
    { id: 'icecream', lv: 2, en: 'I scream, you scream, ice cream', zh: '我尖叫，你尖叫，冰淇淋', tip: 'scream 与 ice cream 几乎同音，听清再读。', conjure: [{ k: 'icecream' }, { k: 'icecream' }] },
    { id: 'snails', lv: 3, en: 'Six slick slime snails', zh: '六只滑溜溜的黏液蜗牛', tip: 's 与 sl 连缀，中间不要加元音。', conjure: [{ k: 'snail' }, { k: 'snail' }, { k: 'snail' }] },
    { id: 'woodchuck', lv: 3, en: 'How much wood would a woodchuck chuck', zh: '土拨鼠能扔多少木头', tip: 'w 圆唇，wood 与 would 同音。', conjure: [{ k: 'chuck' }, { k: 'log' }, { k: 'log' }] },
    { id: 'freshfish', lv: 3, en: 'Fresh fried fish, fish fresh fried', zh: '鲜炸鱼，鱼鲜炸', tip: 'fr 连缀唇齿振动，fish 收尾是 sh 嘘音。', conjure: [{ k: 'fish' }, { k: 'fish' }, { k: 'fish' }] },
    { id: 'toyboat', lv: 3, en: 'Toy boat, toy boat, toy boat', zh: '玩具船，玩具船，玩具船', tip: 'toy 的 oy 从 o 滑向 i，不要拆成两个音。', conjure: [{ k: 'boat' }, { k: 'boat' }, { k: 'boat' }] },
    { id: 'seashore', lv: 4, en: 'She sells seashells by the seashore', zh: '她在海边卖海贝壳', tip: '长句保持节奏，重音落在 sells 与 shore。', conjure: [{ k: 'shell' }, { k: 'boat' }, { k: 'shell' }] },
    { id: 'peck', lv: 4, en: 'Peter Piper picked a peck of pickled peppers', zh: '彼得·派珀摘了一配克腌辣椒', tip: '连续 p 火花，轻快弹跳，越读越快。', conjure: [{ k: 'pepper', c: 'red' }, { k: 'pepper', c: 'green' }, { k: 'pepper', c: 'red' }, { k: 'pepper', c: 'green' }] },
    { id: 'weather', lv: 4, en: 'Whether the weather be fine, or whether the weather be not', zh: '无论天气好与坏', tip: 'whether 的 th 轻咬舌尖，weather 浊音振动。', conjure: [{ k: 'sun' }, { k: 'cloud' }, { k: 'drop' }, { k: 'drop' }] },
    { id: 'sheik', lv: 4, en: "The sixth sick sheik's sixth sheep's sick", zh: '第六位生病酋长的第六只羊病了', tip: '终极 s / sh 交替，先慢后快。', conjure: [{ k: 'sheep' }, { k: 'sheep' }] },
  ];
  const ASR = window.CoCoASR, PASS = ASR.PASS, FULL = ASR.FULL, STREAK = 5;
  const KEY = 'coco-magic-v1';
  const seed = () => ({ best: {}, casts: 0, earned: 0, streak: {}, cards: {} });
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return Object.assign(seed(), JSON.parse(raw));
    } catch { /* 本地演示数据损坏时回退 */ }
    return seed();
  }
  let state = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 忽略隐私模式 */ } };

  let level = 1, current = SPELLS[0].id, phase = 'idle';
  let recTimer = 0, playAudio = null, session = 0;
  const mic = { stream: null, ctx: null, an: null, rec: null, chunks: [], url: null, blob: null, raf: 0, buf: null, fbuf: null, env: [], t0: 0, spoken: false, lastVoice: 0, bursts: 0, inBurst: false, burstStart: 0, mode: 'whisper' };
  const canMic = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  const norm = t => ASR.norm(t);
  const spell = id => SPELLS.find(s => s.id === id);
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const bare = t => String(t).replace(/[^\p{L}\p{N}'’-]+$/gu, '');
  const hueOf = s => (s.fx && s.fx.hues && s.fx.hues[0]) || 275;

  /* ---------------- 评分（词块对齐由 CoCoASR 提供） ---------------- */
  function chipsOf(sp) {
    const chips = sp.en.split(/\s+/).filter(Boolean);
    return { chips, ...ASR.tokenize(chips) };
  }
  const transcribe = blob => ASR.transcribe(blob);
  const asrInit = () => ASR.init();
  const syllables = s => norm(s.en).split(' ').filter(Boolean)
    .reduce((n, w) => n + Math.max(1, (w.match(/[aeiouy]+/g) || []).length), 0);
  /* 离线估算：音节节奏覆盖 + 时长贴合度（非音素级，界面明确标注） */
  function envelopeScore(s) {
    const syll = syllables(s);
    const bursts = mic.bursts + (mic.inBurst && performance.now() - mic.burstStart >= 90 ? 1 : 0);
    const voiced = mic.env.filter(e => e[1] > 0.035);
    if (!voiced.length || !bursts) return { pct: 0, bursts, syll };
    const dur = voiced[voiced.length - 1][0] - voiced[0][0] + 0.12;
    const expect = syll * 0.36 + 0.5;
    const cov = Math.min(1, bursts / syll);
    const fit = Math.max(0, 1 - Math.abs(dur - expect) / expect);
    return { pct: Math.round(100 * (0.65 * cov + 0.35 * fit)), bursts, syll };
  }

  /* ---------------- 渲染 ---------------- */
  function renderProgress() {
    const m = Object.keys(state.best).filter(k => state.best[k] >= PASS).length;
    const c = Object.keys(state.cards).length;
    $('#magicProgress').textContent = `已掌握 ${m}/${SPELLS.length} · 卡片 ${c}/${SPELLS.length} · 施法 ${state.casts} 次 · 赚得 🪙${state.earned}`;
  }
  function renderTabs() {
    $('#magicTabs').innerHTML = LEVELS.map(l => {
      const n = SPELLS.filter(s => s.lv === l.lv).length;
      const done = SPELLS.filter(s => s.lv === l.lv && state.best[s.id] >= PASS).length;
      return `<button class="magic-tab${l.lv === level ? ' is-on' : ''}" role="tab" aria-selected="${l.lv === level}" data-lv="${l.lv}" type="button">
        <span class="tab-rune" aria-hidden="true">${'✦✧✹✺'[l.lv - 1]}</span>${l.name}<span class="tab-sub">${l.sub} · ${done}/${n}</span></button>`;
    }).join('');
  }
  function renderList() {
    $('#spellList').innerHTML = SPELLS.filter(s => s.lv === level).map(s => {
      const best = state.best[s.id];
      return `<li><button class="spell-card${s.id === current ? ' is-on' : ''}" data-spell="${s.id}" aria-pressed="${s.id === current}" type="button">
        <span class="spell-card-en" lang="en">${s.en}</span>
        <span class="spell-card-zh">${s.zh}</span>
        <span class="spell-card-best${best >= PASS ? ' is-master' : ''}">${best >= PASS ? '✦ 已掌握 ' + best + '%' : best ? '最佳 ' + best + '%' : '未施法'}${state.cards[s.id] ? ' · 🃏' : ''}</span>
      </button></li>`;
    }).join('');
  }
  function pips(n) {
    return Array.from({ length: STREAK }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
  }
  function renderStreak() {
    const s = spell(current), n = state.streak[s.id] || 0;
    $('#spellStreak').innerHTML = state.cards[s.id]
      ? '<span class="streak-card">🃏 收藏卡已收录 · 在下方收藏册点击翻面查看</span>'
      : `<span class="streak-pips" aria-hidden="true">${pips(n)}</span><span>连击 ${n}/${STREAK} · 连续 ${STREAK} 次流利施法，物体凝成收藏卡</span>`;
  }
  function renderStage() {
    const s = spell(current), { chips } = chipsOf(s);
    const lv = LEVELS.find(l => l.lv === s.lv);
    $('#stageRune').textContent = '✦✧✹✺'[s.lv - 1];
    $('#stageZh').textContent = s.zh;
    $('#stageMeta').textContent = `${lv.name} · ${chips.length} 词 · 正确度 ≥${PASS}% 施法成功`;
    $('#stageMastered').hidden = !(state.best[s.id] >= PASS);
    $('#spellEn').innerHTML = chips.map((c, i) => `<span class="spell-word" data-i="${i}">${c}</span>`).join(' ');
    $('#spellTip').textContent = '🪶 发音提示：' + s.tip;
    renderStreak();
    resetScore();
  }
  function resetScore() {
    $('#spellScore').hidden = true;
    $('#spellResult').innerHTML = '';
    $('#spellLive').hidden = true;
    document.querySelectorAll('.spell-word').forEach(w => w.classList.remove('hit', 'near', 'miss', 'is-said'));
    if (phase !== 'listening' && phase !== 'scoring') phase = 'idle';
    syncCastBtn();
  }
  function syncCastBtn() {
    const b = $('#spellCast');
    if (!canMic) { b.disabled = true; b.textContent = '🎙 浏览器不支持录音'; return; }
    b.disabled = phase === 'scoring';
    b.textContent = phase === 'listening' ? '⏹ 停止跟读' : '🎙 开始跟读';
    b.classList.toggle('is-listening', phase === 'listening');
  }
  function cardFaces(s, big) {
    const d = new Date(state.cards[s.id].at);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return `<span class="ccard-inner">
      <span class="ccard-face cc-front" style="--h:${hueOf(s)}">${window.Conjure.cardArt(s)}<span class="cc-name">${s.zh}</span><span class="cc-tag">✦ 收藏卡${big ? ' · NEW' : ''}</span></span>
      <span class="ccard-face cc-back"><span class="cc-rune" aria-hidden="true">✦</span><span class="cc-en" lang="en">${s.en}</span><span class="cc-zh">${s.zh}</span><span class="cc-tip">${s.tip}</span><span class="cc-date">收录于 ${date}</span></span>
    </span>`;
  }
  function renderAlbum() {
    const got = Object.keys(state.cards).length;
    $('#albumCount').textContent = `已收录 ${got}/${SPELLS.length}`;
    $('#cardAlbum').innerHTML = SPELLS.map(s => {
      if (state.cards[s.id]) {
        return `<button class="ccard is-earned" data-card="${s.id}" type="button" aria-label="收藏卡：${s.zh}，点击翻面">${cardFaces(s)}</button>`;
      }
      return `<div class="ccard is-locked" aria-label="未收录：${s.zh}"><span class="cc-lock" aria-hidden="true">?</span><span class="cc-name">${s.zh}</span><span class="cc-pips" aria-hidden="true">${pips(state.streak[s.id] || 0)}</span></div>`;
    }).join('');
  }
  function renderAll() { renderProgress(); renderTabs(); renderList(); renderStage(); renderAlbum(); }

  /* ---------------- 听咒语（TTS） ---------------- */
  function listen() {
    const br = bridge();
    if (!window.CoCoVoice) { br && br.toast('此浏览器不支持语音朗读'); return; }
    if (br && !br.soundOn()) { br.toast('声音已关闭，先打开顶部声音开关再听咒语'); return; }
    const b = $('#spellListen');
    const chips = [...document.querySelectorAll('.spell-word')];
    chips.forEach(w => w.classList.remove('is-said'));
    b.disabled = true; b.textContent = '🔊 朗读中…';
    const done = () => {
      b.disabled = false; b.textContent = '🔊 听咒语';
      chips.forEach(w => w.classList.remove('is-said'));
    };
    const ok = window.CoCoVoice.speak(spell(current).en, {
      context: 'spell',
      onPhrase: a => { if (chips[a]) chips[a].classList.add('is-said'); },
      onWord: i => { if (chips[i]) chips[i].classList.add('is-said'); },
      onEnd: done,
    });
    if (!ok) done();
  }

  /* ---------------- 录音层 ---------------- */
  function setLive(text) {
    $('#spellLive').hidden = false;
    $('#spellLiveText').textContent = text;
  }
  function setMode() {
    $('#spellMode').textContent = mic.mode === 'whisper' ? '🎙 录音中 · Whisper 本地评分' : '🎙 录音中 · 离线节奏估算';
  }
  function buildMeter() {
    $('#mgMeter').innerHTML = Array.from({ length: 14 }, () => '<i></i>').join('');
  }
  function levelLoop() {
    mic.raf = requestAnimationFrame(levelLoop);
    const an = mic.an;
    if (!an) return;
    an.getByteTimeDomainData(mic.buf);
    let sum = 0;
    for (let i = 0; i < mic.buf.length; i++) { const v = (mic.buf[i] - 128) / 128; sum += v * v; }
    const rms = Math.sqrt(sum / mic.buf.length);
    const now = performance.now(), t = (now - mic.t0) / 1000;
    mic.env.push([t, rms]);
    $('#spellStage').style.setProperty('--mg-level', Math.min(1, rms * 6).toFixed(3));
    an.getByteFrequencyData(mic.fbuf);
    const bars = $('#mgMeter').children;
    for (let i = 0; i < bars.length; i++) {
      const v = mic.fbuf[2 + i * 3] / 255;
      bars[i].style.transform = `scaleY(${(0.15 + v * 0.85).toFixed(3)})`;
    }
    const voiced = rms > 0.035;
    if (voiced) {
      mic.spoken = true; mic.lastVoice = now;
      if (!mic.inBurst) { mic.inBurst = true; mic.burstStart = now; }
    } else if (mic.inBurst && now - mic.lastVoice > 80) {
      if (now - mic.burstStart >= 90) mic.bursts++;
      mic.inBurst = false;
    }
    if (mic.spoken && now - mic.lastVoice > 1300) endSession();
  }
  function teardownMic() {
    cancelAnimationFrame(mic.raf);
    if (mic.stream) { mic.stream.getTracks().forEach(t => t.stop()); mic.stream = null; }
    if (mic.ctx) { mic.ctx.close().catch(() => {}); mic.ctx = null; }
    mic.an = null;
    $('#spellStage').style.setProperty('--mg-level', '0');
  }
  function buildUrl() {
    if (mic.url) { URL.revokeObjectURL(mic.url); mic.url = null; }
    mic.blob = mic.chunks.length ? new Blob(mic.chunks, { type: mic.mime || 'audio/webm' }) : null;
    if (mic.blob) mic.url = URL.createObjectURL(mic.blob);
    mic.chunks = [];
  }
  /* 切换咒语/等级时静默放弃本次录音，不判定 */
  function abortSession() {
    if (window.CoCoVoice) window.CoCoVoice.stop();
    session++;
    if (phase !== 'listening' && phase !== 'scoring') return;
    clearTimeout(recTimer);
    const r = mic.rec; mic.rec = null;
    if (r) { r.onstop = null; try { r.stop(); } catch { /* 已停止 */ } }
    mic.chunks = [];
    teardownMic();
    $('#spellStage').classList.remove('is-casting');
    $('#spellLive').hidden = true;
    phase = 'idle'; syncCastBtn();
  }
  function endSession() {
    if (phase !== 'listening') return;
    phase = 'scoring'; syncCastBtn();
    clearTimeout(recTimer);
    $('#spellStage').classList.remove('is-casting');
    const r = mic.rec; mic.rec = null;
    const my = session;
    let finalized = false;
    const settle = transcript => {
      if (my !== session) return;
      $('#spellLive').hidden = true;
      phase = 'done'; syncCastBtn();
      finish(transcript, {});
    };
    const finalize = () => {
      if (finalized || phase !== 'scoring' || my !== session) return;
      finalized = true;
      buildUrl(); teardownMic();
      const blob = mic.blob;
      if (mic.mode === 'whisper' && blob) {
        setLive('🪄 魔法凝聚中… ' + (ASR.note || 'Whisper 本地听取'));
        transcribe(blob).then(t => settle(t || null)).catch(() => settle(null));
      } else settle(null);
    };
    if (r && r.state === 'recording') {
      r.onstop = finalize;
      try { r.stop(); } catch { finalize(); }
      setTimeout(finalize, 600);
    } else finalize();
  }

  async function startCast() {
    if (phase === 'listening') { endSession(); return; }
    if (phase === 'scoring' || !canMic) return;
    const br = bridge();
    if (window.CoCoVoice) window.CoCoVoice.stop();
    resetScore();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      const map = {
        NotAllowedError: '麦克风权限被拒绝。点地址栏左侧图标允许麦克风后重试，或点「演示施法」。',
        NotFoundError: '没有检测到麦克风。接上麦克风重试，或点「演示施法」。',
        NotReadableError: '麦克风被其他应用占用。关闭占用应用后重试。',
      };
      br && br.sfx.wrong();
      $('#spellResult').innerHTML = `<div class="spell-banner is-info">🎧 ${map[err.name] || '麦克风启动失败，可点「演示施法」体验魔法。'}</div>`;
      return;
    }
    session++;
    mic.stream = stream; mic.chunks = []; mic.env = []; mic.blob = null;
    mic.bursts = 0; mic.inBurst = false; mic.spoken = false;
    mic.mode = ASR.failed ? 'offline' : 'whisper';
    /* 弱设备门控命中时直接走离线节奏估算，连模型都不碰 */
    const gate = ASR.heavy ? ASR.heavy() : { ok: true, why: '' };
    if (!gate.ok) mic.mode = 'offline';
    try {
      mic.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const src = mic.ctx.createMediaStreamSource(stream);
      mic.an = mic.ctx.createAnalyser(); mic.an.fftSize = 1024;
      src.connect(mic.an);
      mic.buf = new Uint8Array(mic.an.fftSize);
      mic.fbuf = new Uint8Array(mic.an.frequencyBinCount);
    } catch { mic.an = null; }
    if (!mic.an && !window.MediaRecorder) {
      teardownMic();
      $('#spellResult').innerHTML = '<div class="spell-banner is-info">🎧 此浏览器既不支持录音分析也不支持录音，请换 Chrome / Edge，或点「演示施法」。</div>';
      return;
    }
    if (window.MediaRecorder) {
      try {
        mic.rec = new MediaRecorder(stream);
        mic.mime = mic.rec.mimeType;
        mic.rec.ondataavailable = e => { if (e.data && e.data.size) mic.chunks.push(e.data); };
        mic.rec.start(250);
      } catch { mic.rec = null; }
    }
    if (!mic.rec) { mic.mode = 'offline'; }
    mic.t0 = performance.now(); mic.lastVoice = mic.t0;
    phase = 'listening'; syncCastBtn();
    $('#spellStage').classList.add('is-casting');
    buildMeter(); setMode();
    let live = '正在听…挥动魔法棒，大声念出咒语吧';
    if (mic.mode === 'whisper' && !ASR.promise && !ASR.failed) live = '正在听…首次需加载本地听取模型，念完稍等片刻';
    else if (mic.mode !== 'whisper' && !ASR.failed) live = gate.why + '，按节奏念完整句即可';
    setLive(live);
    levelLoop();
    if (mic.mode === 'whisper') {
      asrInit().catch(() => {
        if (phase === 'listening' && mic.mode === 'whisper') {
          mic.mode = 'offline'; setMode();
          setLive('听取模型不可用，已切换离线节奏估算：按节奏念完整句即可');
        }
      });
    }
    recTimer = setTimeout(() => { if (phase === 'listening') endSession(); }, 12000);
  }

  /* ---------------- 判定与奖励 ---------------- */
  function finish(transcript, { demo }) {
    const s = spell(current), { chips, target, chipOf } = chipsOf(s);
    const offline = transcript == null;
    let pct, extra = '';
    const chipC = [];
    let scored = false;
    if (!offline) {
      const r = ASR.judge(chips, transcript);
      pct = r.pct;
      /* 一个词块可能展开成多个目标 token（数字、缩写），judge 已按块取最高相似度 */
      r.per.forEach((c, i) => { chipC[i] = c; });
      scored = true;
    } else {
      const r = envelopeScore(s);
      pct = r.pct;
      extra = `（离线节奏估算：听到 ${r.bursts}/${r.syll} 个音节节奏）`;
      if (pct >= PASS) { target.forEach((_, ti) => { chipC[chipOf[ti]] = 1; }); scored = true; }
    }
    document.querySelectorAll('.spell-word').forEach(w => {
      if (!scored) return;
      const c = chipC[+w.dataset.i] || 0;
      w.classList.add(c >= FULL ? 'hit' : c > 0 ? 'near' : 'miss');
    });
    const nearW = scored ? [...new Set(chips.filter((c, i) => chipC[i] > 0 && chipC[i] < FULL).map(bare))] : [];
    const heard = offline ? '' :
      `<div class="spell-heard">🎧 我听到：<b>${esc(transcript)}</b>${nearW.length ? `<span class="spell-heard-note">${esc(nearW.join('、'))} 被听成近音，已按近似度计分</span>` : ''}</div>`;
    const box = $('#spellScore');
    box.hidden = false;
    const ring = $('#ringFg');
    const C = 2 * Math.PI * 36;
    ring.style.strokeDasharray = C;
    ring.style.strokeDashoffset = C;
    requestAnimationFrame(() => requestAnimationFrame(() => { ring.style.strokeDashoffset = C * (1 - pct / 100); }));
    $('#scorePct').textContent = pct + '%';
    box.classList.toggle('is-pass', pct >= PASS);
    box.classList.toggle('is-mid', pct >= 60 && pct < PASS);
    const br = bridge();
    const recipe = window.SpellFX.recipeFor(s.en, s.fx || {});
    const playBtn = mic.url ? '<button class="mg-btn" data-act="play" type="button">🎧 听我的录音</button>' : '';
    if (pct >= PASS) {
      state.casts++;
      let newCard = null;
      let gainTxt = '';
      if (!demo) {
        const first = !(state.best[s.id] >= PASS);
        state.best[s.id] = Math.max(state.best[s.id] || 0, pct);
        state.streak[s.id] = state.cards[s.id] ? 0 : (state.streak[s.id] || 0) + 1;
        if (state.streak[s.id] >= STREAK && !state.cards[s.id]) {
          state.cards[s.id] = { at: Date.now(), pct };
          state.streak[s.id] = 0;
          newCard = s;
        }
        const gain = (first ? 5 : 0) + (newCard ? 15 : 0);
        state.earned += gain;
        save();
        if (br) { if (gain > 0) br.addCoins(gain); br.confetti(newCard ? 130 : first ? 70 : 40); br.sfx.win(); }
        window.dispatchEvent(new CustomEvent('coco:quiz', { detail: { earned: 1, total: 1 } }));
        if (first && br) br.toast(`✦ 新咒语掌握！${s.zh} 为你绽放（+5🪙，重复施法不再发币）`);
        if (!newCard && br && state.streak[s.id] >= 2) br.toast(`🔥 连击 ${state.streak[s.id]}/${STREAK}！再流利念 ${STREAK - state.streak[s.id]} 次凝成收藏卡`);
        gainTxt = newCard ? ` · +${gain}🪙 · 凝成收藏卡！` : first ? ' · +5🪙' : ' · 已掌握，金币不重复发放';
      } else if (br) { br.sfx.win(); }
      const gain = demo ? '（演示，不计金币与连击）' : gainTxt;
      $('#spellResult').innerHTML = `<div class="spell-banner is-pass">🪄 咒语成功！正确度 ${pct}%${gain}${offline ? ' ' + extra : ''}</div>${heard}
        <div class="spell-actions"><button class="mg-btn" data-act="retry" type="button">🎙 再念一次</button><button class="mg-btn mg-primary" data-act="next" type="button">➜ 下一条咒语</button>${playBtn}</div>`;
      renderProgress(); renderTabs(); renderList(); renderStreak(); renderAlbum();
      $('#stageMastered').hidden = demo ? $('#stageMastered').hidden : false;
      window.SpellFX.cast(recipe);
      window.Conjure.mount(s.conjure);
      if (newCard) revealCard(newCard);
    } else {
      const had = state.streak[s.id] || 0;
      if (!demo) {
        state.streak[s.id] = 0; save(); renderStreak(); renderAlbum();
        if (had >= 2 && br) br.toast(`💫 连击中断（${had}/${STREAK}）。没关系，魔法再念一次就在嘴边`);
      }
      const missed = [...document.querySelectorAll('.spell-word.miss')].map(w => bare(w.textContent)).join('、');
      const hint = heard ? '对照下面「我听到」再念一次' : '再念一次';
      $('#spellResult').innerHTML = `<div class="spell-banner is-fail">💫 正确度 ${pct}%，差一点点！${missed ? '没听准的词：' + esc(missed) + '。' : ''}${offline ? ' ' + extra + '。' : ''}${hint}，魔法就在嘴边。</div>${heard}
        <div class="spell-actions"><button class="mg-btn mg-primary" data-act="retry" type="button">🎙 再试一次</button><button class="mg-btn" data-act="listen" type="button">🔊 再听一遍</button>${playBtn}</div>`;
      if (br) br.sfx.wrong();
    }
  }

  function revealCard(s) {
    const dlg = $('#cardReveal');
    $('#revealTitle').textContent = `🃏 新卡片收录：${s.zh}`;
    $('#revealCard').innerHTML = cardFaces(s, true);
    $('#revealCard').classList.remove('is-flipped');
    $('#revealSub').textContent = `连续 ${STREAK} 次流利施法「${s.en}」凝成此卡 · 额外 +20🪙`;
    if (typeof dlg.showModal === 'function') dlg.showModal();
  }

  function nextSpell() {
    abortSession();
    const list = SPELLS.filter(s => s.lv === level);
    const i = list.findIndex(s => s.id === current);
    current = list[(i + 1) % list.length].id;
    renderList(); renderStage();
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    if (!$('#magic')) return;
    renderAll();
    if (window.CoCoVoice) window.CoCoVoice.renderPicker($('#magicVoicePicker'));
    $('#spellResult').innerHTML = '<div class="spell-banner is-info">🎧 评分由设备上的 Whisper 听取模型完成（首次跟读下载模型与运行时约 63MB，之后走缓存，全程不联网）。整句按<strong>读音</strong>逐词对齐计分：模型把念对的词听成同音/近音词时按近似度给分，不会算成你的发音错误；达到 <strong>75%</strong> 即施法成功。结果会显示「我听到」的原文，孩子没念准还是模型听错了，一眼就能分辨。</div>';
    $('#magicTabs').addEventListener('click', e => {
      const t = e.target.closest('[data-lv]');
      if (!t) return;
      abortSession();
      level = +t.dataset.lv;
      const list = SPELLS.filter(s => s.lv === level);
      if (!list.some(s => s.id === current)) current = list[0].id;
      bridge() && bridge().sfx.click();
      renderTabs(); renderList(); renderStage();
    });
    $('#spellList').addEventListener('click', e => {
      const c = e.target.closest('[data-spell]');
      if (!c) return;
      abortSession();
      current = c.dataset.spell;
      bridge() && bridge().sfx.click();
      renderList(); renderStage();
    });
    $('#spellListen').addEventListener('click', listen);
    $('#spellCast').addEventListener('click', startCast);
    $('#spellDemo').addEventListener('click', () => { abortSession(); finish(spell(current).en, { demo: true }); });
    $('#spellPreview').addEventListener('click', () => {
      abortSession();
      const s = spell(current);
      window.SpellFX.cast(window.SpellFX.recipeFor(s.en, s.fx || {}));
      window.Conjure.mount(s.conjure);
      bridge() && bridge().toast('👁 预览动画（不计分）：' + s.zh);
    });
    $('#spellResult').addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'retry') { resetScore(); startCast(); }
      if (b.dataset.act === 'next') nextSpell();
      if (b.dataset.act === 'listen') listen();
      if (b.dataset.act === 'play' && mic.url) {
        if (playAudio && !playAudio.paused) { playAudio.pause(); playAudio = null; b.textContent = '🎧 听我的录音'; return; }
        playAudio = new Audio(mic.url);
        b.textContent = '⏸ 停止回放';
        playAudio.onended = () => { b.textContent = '🎧 听我的录音'; playAudio = null; };
        playAudio.play().catch(() => { b.textContent = '🎧 听我的录音'; });
      }
    });
    $('#cardAlbum').addEventListener('click', e => {
      const c = e.target.closest('[data-card]');
      if (!c) return;
      c.classList.toggle('is-flipped');
      bridge() && bridge().sfx.click();
    });
    $('#revealFlip').addEventListener('click', () => $('#revealCard').classList.toggle('is-flipped'));
    $('#revealOk').addEventListener('click', () => $('#cardReveal').close());
    window.addEventListener('coco:reset', () => {
      state = seed(); save();
      window.Conjure.unmount();
      renderAll();
    });
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();