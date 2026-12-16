/* 朗读导演：音色优选 + 意群停顿 + 重音语调 + 语气人格（纯本地 Web Speech） */
(() => {
  const KEY = 'coco-voice-v1';
  const STYLES = [
    { id: 'lively', label: '活泼伙伴', desc: '语调起伏、节奏轻快，像小伙伴一起念', rate: 1.0, pitch: 1.12, pause: 1, energy: 1 },
    { id: 'gentle', label: '温柔老师', desc: '平稳亲切、稍慢，适合第一次听', rate: 0.9, pitch: 1.03, pause: 1.25, energy: 0.55 },
    { id: 'slow', label: '慢速示范', desc: '逐词放慢、停顿加长，适合跟着练', rate: 0.74, pitch: 1.0, pause: 1.6, energy: 0.3 },
  ];
  const CONTEXT = {
    spell: { rate: 0.94, pitch: 1.08, beat: 210 },
    word: { rate: 0.96, pitch: 1.05, beat: 180 },
    song: { rate: 0.97, pitch: 1.12, beat: 110 },
    quiz: { rate: 0.86, pitch: 1.05, beat: 160 },
    talk: { rate: 0.96, pitch: 1.06, beat: 160 },
  };
  const COLORS = new Set(['red', 'blue', 'green', 'yellow', 'pink', 'purple', 'orange', 'black', 'white', 'brown', 'grey', 'gray']);
  const NICE = /(samantha|ava|allison|zoe|nicky|karen|serena|stephanie|daniel|arthur|martha|fiona|moira|tessa|veena|rishi|aaron|gordon|catherine|emily|luna|aria|jenny|michelle|clara|emma|sonia|libby|natasha|oliver|thomas|ting|mei|sin-ji|yun|xia|han)/i;

  let style = 'lively';
  try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); if (STYLES.some(x => x.id === s.style)) style = s.style; } catch {}
  const styleObj = () => STYLES.find(s => s.id === style) || STYLES[0];

  const synth = () => window.speechSynthesis;
  const ok = () => 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  let voices = [], voiceAt = -1e9;
  /* 华为/ArkWeb 不一定派发 voiceschanged，且引擎重启后旧 voice 对象会失效 → 播报前按节流重新取一次 */
  function refresh(force) {
    if (!ok()) return voices;
    const now = performance.now();
    if (!force && now - voiceAt < 2500) return voices;
    voiceAt = now;
    try {
      const list = synth().getVoices() || [];
      if (list.length || force) voices = list;
    } catch { /* 取不到就当没有音色 */ }
    document.querySelectorAll('.voice-row').forEach(paintName);
    return voices;
  }
  if (ok()) {
    refresh(true);
    if (synth().addEventListener) synth().addEventListener('voiceschanged', () => refresh(true));
    else synth().onvoiceschanged = () => refresh(true);
  }
  function score(v) {
    let s = 0;
    if (/premium|enhanced|natural|neural/i.test(v.name)) s += 8;
    else if (/^google/i.test(v.name)) s += 6;
    else if (NICE.test(v.name)) s += 3;
    if (/compact|eloquence|espeak|festival|mbrola/i.test(v.name)) s -= 8;
    const lang = String(v.lang).replace('_', '-').toLowerCase();
    if (lang.startsWith('en-us')) s += 2; else if (lang.startsWith('en')) s += 1;
    if (v.localService) s += 0.5;
    return s;
  }
  function pick(prefix) {
    const all = refresh().filter(v => String(v.lang).replace('_', '-').toLowerCase().startsWith(prefix));
    if (!all.length) return null;
    /* 远程音色（如 Chrome 的 Google US English）要联网流式合成，网络不通/抖动时每条都卡；
       探测发现它慢过一次后，本会话改优先离线音色，保证孩子点一下立刻有声 */
    const list = preferLocal ? (all.filter(v => v.localService).length ? all.filter(v => v.localService) : all) : all;
    return list.slice().sort((a, b) => score(b) - score(a))[0];
  }
  const bestRemote = prefix => refresh().filter(v => !v.localService && String(v.lang).replace('_', '-').toLowerCase().startsWith(prefix))
    .sort((a, b) => score(b) - score(a))[0] || null;

  /* 首次交互时用一条静音短句量远程音色的起声延迟：太慢或报错就整会话切离线音色，顺便给引擎预热 */
  let preferLocal = false, probed = false, remoteStalls = 0;
  function probe() {
    if (probed || !ok() || active) return;
    const remote = bestRemote('en');
    if (!remote || !refresh().some(v => v.localService && /^en/i.test(v.lang))) return;
    probed = true;
    let done = false;
    const settle = useLocal => {
      if (done) return;
      done = true;
      if (chain) return;                       // 真人播报已经开始，别去动合成队列
      try { synth().cancel(); } catch { /* 服务已死 */ }
      if (useLocal && !preferLocal) {
        preferLocal = true;
        document.querySelectorAll('.voice-row').forEach(paintName);
        window.dispatchEvent(new CustomEvent('coco:voice', { detail: { style, local: true } }));
      }
    };
    try {
      const u = new SpeechSynthesisUtterance('one two three, ready to read.');
      u.voice = remote; u.volume = 0; u.rate = 1; u.pitch = 1;
      const t0 = performance.now();
      u.onstart = () => settle(performance.now() - t0 > 2500);
      u.onerror = e => { if (e && /cancel|interrupt/i.test(String(e.error))) { done = true; return; } settle(true); };  // 被真人播报顶掉不算远程失败
      u.onend = () => settle(false);
      setTimeout(() => settle(true), 3500);
      synth().speak(u);
    } catch { settle(true); }
  }
  if (ok()) ['pointerdown', 'keydown'].forEach(t => window.addEventListener(t, probe, true));

  /* 远程音色每个 utterance 都是一次网络合成往返，段间停顿还会叠加延迟；
     合并成 ≤12 词的长句交给引擎自己按标点停顿，流畅度优先 */
  function mergeSegs(segs, maxWords = 12) {
    const out = [];
    for (const s of segs) {
      const w = (s.text.match(/\S+/g) || []).length;
      const last = out[out.length - 1];
      const lw = last ? (last.text.match(/\S+/g) || []).length : 0;
      if (last && lw + w <= maxWords) {
        last.text += ' ' + s.text; last.t1 = s.t1;
        last.rate = (last.rate * lw + s.rate * w) / (lw + w);
        last.pitch = (last.pitch * lw + s.pitch * w) / (lw + w);
        last.gap = s.gap;
      } else out.push({ ...s });
    }
    return out;
  }
  const voiceName = () => { const v = pick('en'); return v ? v.name : '系统默认音色'; };

  /* 把文本切成带语调的朗读段：意群停顿 + 重音 chunks + 句尾升降调 + 微小随机抖动 */
  function plan(text, o = {}) {
    const ctx = CONTEXT[o.context] || CONTEXT.talk;
    const st = styleObj();
    const emphasis = new Set((o.emphasis || []).map(w => String(w).toLowerCase()));
    const tokens = String(text).split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    const groups = [];
    let cur = [];
    tokens.forEach((t, i) => {
      cur.push(i);
      const m = t.match(/([,;:.!?…]+)["')\]]*$/);
      if (m || i === tokens.length - 1) { groups.push({ idx: cur, punct: m ? m[1] : '' }); cur = []; }
    });
    const tail = text.trim();
    const mood = /\?["')\]]*$/.test(tail) ? 'question' : /!["')\]]*$/.test(tail) ? 'exclaim' : 'fall';
    const jr = 1 + (Math.random() - 0.5) * 0.05;
    const jp = (Math.random() - 0.5) * 0.06;
    const segs = [];
    const push = (idx, stress, gi) => {
      for (let a = 0; a < idx.length; a += 4) {
        const slice = idx.slice(a, a + 4);
        segs.push({
          text: slice.map(i => tokens[i]).join(' '),
          t0: slice[0], t1: slice[slice.length - 1], group: gi, stress,
          rate: Math.min(1.4, Math.max(0.5, ctx.rate * st.rate * jr * (stress ? 0.9 : 1))),
          pitch: Math.min(1.6, Math.max(0.6, ctx.pitch + (st.pitch - 1) + jp + (stress ? 0.12 * st.energy : 0) + ((gi % 2 ? 0.03 : -0.02) * st.energy))),
          gap: 0,
        });
      }
    };
    groups.forEach((g, gi) => {
      let chunk = [];
      const flush = stress => { if (chunk.length) push(chunk, stress, gi); chunk = []; };
      g.idx.forEach(ti => {
        const bare = tokens[ti].toLowerCase().replace(/[^a-z0-9']/g, '');
        const stress = emphasis.has(bare) || (o.context === 'spell' && COLORS.has(bare));
        if (stress) { flush(false); push([ti], true, gi); } else chunk.push(ti);
      });
      flush(false);
      const last = segs[segs.length - 1];
      const p = g.punct;
      let gap = 0;
      if (/[,;:]/.test(p)) gap = ctx.beat;
      else if (/\./.test(p)) gap = 300;
      else if (/\?/.test(p)) gap = 280;
      else if (/!/.test(p)) gap = 240;
      else if (/…/.test(p)) gap = 380;
      if (o.context === 'word' && gi === 0 && groups.length > 1) gap = 430;
      last.gap = Math.round(gap * st.pause);
      if (gi === groups.length - 1) {
        const tailSeg = segs[segs.length - 1];
        if (mood === 'question') tailSeg.pitch = Math.min(1.6, tailSeg.pitch + 0.16 * st.energy);
        else if (mood === 'exclaim') { tailSeg.pitch = Math.min(1.6, tailSeg.pitch + 0.1 * st.energy); tailSeg.rate *= 1.04; }
        else tailSeg.pitch = Math.max(0.6, tailSeg.pitch - 0.05 * st.energy);
      }
    });
    return segs;
  }

  /* ---- 引擎健康度 ----
     safe：整句一条播报 + 保守韵律（首次播报一律走这里，避免厂商引擎被同帧 cancel→speak 打死）
     rich：引擎已确认可用，才启用分块与表现力韵律
     off ：连续两次无响应/抛错，判定本机不可用，speak() 直接返回 false 让页面显示文字；冷却一段时间后再给一次机会 */
  let engine = 'safe', fails = 0, lastCancel = -1e9, deadAt = -1e9, warmed = false;
  const REARM = 140;   // 一次 cancel 之后至少隔这么久才允许下一条
  const WATCH = 1600;  // 引擎已确认可用后，等待 onstart 的上限
  const WATCH_REMOTE = 3400;  // 远程音色（Google 系）每条都要联网合成，起声普遍 1.5-2s，用本地音色的阈值会误杀
  /* 厂商引擎首次播报要先加载音色，冷启动迟到几秒很常见；这时判死还会把本来要出声的那条 cancel 掉，
     于是「设备慢」被误判成「设备不支持」，整页语音永久静音。首条给足冷启动窗口，判死后也留冷却重试。 */
  const COLD = 5200;
  const REVIVE = 8000;
  /* 连着几条播报都没等到 onstart 就被下一条顶掉，且已经拖了这么久 → 认为这台设备真的播不出声 */
  const DEAD_STREAK = 3, DEAD_SPAN = 6000;
  let coldStreak = 0, coldAt = -1e9;
  function cancelOnce() {
    const now = performance.now();
    if (now - lastCancel >= REARM) {
      lastCancel = now;
      try { synth().cancel(); } catch { /* 服务已死 */ }
    }
    return lastCancel;
  }
  /* 保守模式下一条播完整个文本，韵律钳在厂商引擎普遍接受的区间内 */
  function wholeSeg(text) {
    const t = String(text).replace(/\s+/g, ' ').trim();
    if (!t) return [];
    return [{ text: t, t0: 0, t1: Math.max(0, (t.match(/\S+/g) || []).length - 1), group: 0, stress: false, rate: 0.95, pitch: 1, gap: 0 }];
  }

  let chain = null, active = false;
  function drop(c) {
    c.cancelled = true;
    clearTimeout(c.timer);
    clearTimeout(c.watch);
    if (chain === c) { chain = null; active = false; }
  }
  function stop() {
    const c = chain;
    if (c) drop(c);
    if (ok()) cancelOnce();
    if (c && c.onEnd) c.onEnd(true);
  }
  function speak(text, o = {}) {
    if (!ok()) return false;
    if (engine === 'off') {
      if (performance.now() - deadAt < REVIVE) return false;
      engine = 'safe'; fails = 0; coldStreak = 0; coldAt = -1e9;   // 冷却期过了，再给这台设备一次机会（引擎可能只是刚才在冷启动）
    }
    let voice = pick(o.lang === 'zh' ? 'zh' : 'en');
    let usedRemote = !!(voice && !voice.localService);
    let segs = engine === 'rich' ? plan(text, o) : wholeSeg(text);
    if (usedRemote && segs.length > 1) segs = mergeSegs(segs);
    if (!segs.length) return false;
    const prev = chain;
    if (prev && prev.live) { coldStreak = 0; coldAt = -1e9; }
    else if (prev) {
      if (!coldStreak) coldAt = performance.now();
      if (++coldStreak >= DEAD_STREAK && performance.now() - coldAt >= DEAD_SPAN) { engine = 'off'; deadAt = performance.now(); }
    }
    if (engine === 'off') {
      if (prev) { drop(prev); if (prev.onEnd) prev.onEnd(true); }
      cancelOnce();
      return false;
    }
    if (prev) drop(prev);
    const at = cancelOnce();
    const c = { cancelled: false, live: false, timer: 0, watch: 0, onEnd: o.onEnd };
    chain = c; active = true;
    if (prev && prev.onEnd) prev.onEnd(true);
    let i = 0, curIdx = 0;
    const finish = err => {
      if (c.cancelled) return;
      drop(c);
      o.onEnd && o.onEnd(err);
    };
    const bail = () => {
      if (c.cancelled) return;
      if (usedRemote && !preferLocal) {
        /* 远程音色抖动大（实测首声 0.7-3.1s）：先原样重试同一段，连续两次不起声才切离线音色，
           避免一次网络抖动就把整会话降级成机械音色 */
        remoteStalls += 1;
        const lv = remoteStalls >= 2 ? refresh().filter(v => v.localService && String(v.lang).replace('_', '-').toLowerCase().startsWith(o.lang === 'zh' ? 'zh' : 'en'))
          .sort((a, b) => score(b) - score(a))[0] : null;
        if (lv) {
          preferLocal = true; voice = lv; usedRemote = false;
          document.querySelectorAll('.voice-row').forEach(paintName);
        }
        i = curIdx; cancelOnce(); clearTimeout(c.watch);
        c.timer = setTimeout(next, REARM);
        return;
      }
      fails += 1;
      if (fails >= 2) { engine = 'off'; deadAt = performance.now(); } else engine = 'safe';
      finish(true);
      cancelOnce();
    };
    const arm = (fn, ms) => { clearTimeout(c.watch); c.watch = setTimeout(fn, ms); };
    const next = () => {
      if (c.cancelled) return;
      if (i >= segs.length) { finish(); return; }
      curIdx = i;
      const s = segs[i++];
      try {
        const u = new SpeechSynthesisUtterance(s.text);
        /* 没有匹配音色时不强行指定 lang，交给引擎默认，避免厂商引擎拿到不支持的语言直接挂掉 */
        try {
          if (voice) u.voice = voice;
          else if (o.lang === 'zh') u.lang = 'zh-CN';
        } catch {
          /* 厂商引擎重启后旧 voice 对象失效，赋值会抛 TypeError → 退回只用语言标签 */
          try { u.voice = null; u.lang = o.lang === 'zh' ? 'zh-CN' : 'en-US'; } catch { /* 依旧不行就交给默认 */ }
        }
        u.rate = s.rate; u.pitch = s.pitch; u.volume = 1;
        const alive = () => {
          if (c.live) return;
          c.live = true; fails = 0; warmed = true; coldStreak = 0; coldAt = -1e9;
          if (engine === 'safe') engine = 'rich';
          arm(bail, Math.max(4000, s.text.length * 160));
        };
        u.onstart = () => { alive(); o.onPhrase && o.onPhrase(s.t0, s.t1); };
        u.onboundary = e => {
          if (c.cancelled || !e || e.charIndex == null) return;
          alive();
          const off = (s.text.slice(0, e.charIndex).match(/\S+/g) || []).length;
          o.onWord && o.onWord(s.t0 + off);
        };
        u.onend = () => { if (c.cancelled) return; alive(); clearTimeout(c.watch); c.timer = setTimeout(next, Math.max(40, s.gap)); };
        u.onerror = () => { if (!c.cancelled) bail(); };
        arm(bail, warmed ? (usedRemote ? WATCH_REMOTE : WATCH) : COLD);
        synth().speak(u);
      } catch { if (!c.cancelled) bail(); }
    };
    c.timer = setTimeout(next, Math.max(0, REARM - (performance.now() - at)));
    return true;
  }

  function paintName(el) {
    const n = el.querySelector('[data-voice-name]');
    if (n) n.textContent = '音色 · ' + voiceName();
  }
  function paintPressed(el) {
    el.querySelectorAll('button[data-style]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.style === style)));
  }
  function setStyle(id) {
    if (!STYLES.some(s => s.id === id)) return;
    style = id;
    try { localStorage.setItem(KEY, JSON.stringify({ style: id })); } catch {}
    document.querySelectorAll('.voice-row').forEach(el => { paintPressed(el); paintName(el); });
    window.dispatchEvent(new CustomEvent('coco:voice', { detail: { style: id } }));
  }
  function renderPicker(el, opts = {}) {
    if (!el) return;
    el.classList.add('voice-row');
    if (opts.light) el.classList.add('voice-light');
    el.innerHTML = `<span class="voice-label">朗读语气</span>` +
      `<span class="voice-seg" role="group" aria-label="朗读语气">${STYLES.map(s => `<button type="button" data-style="${s.id}" aria-pressed="${s.id === style}" title="${s.desc}">${s.label}</button>`).join('')}</span>` +
      `<span class="voice-name" data-voice-name></span>`;
    el.querySelector('.voice-seg').addEventListener('click', e => {
      const b = e.target.closest('button[data-style]');
      if (b) setStyle(b.dataset.style);
    });
    paintName(el);
  }

  window.CoCoVoice = { speak, stop, plan, renderPicker, speaking: () => active, engine: () => engine, getStyle: () => style, styleList: () => STYLES, voiceName, localVoice: () => preferLocal };
})();