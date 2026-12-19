/* ============================================================
   CoCo Orange · 英语冒险乐园 — 演示站点交互
   所有数据均为本机演示数据，保存在 localStorage，不上传任何信息。
   ============================================================ */
(() => {
  'use strict';

  const STORE_KEY = 'coco-demo-v1';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const emit = (name, detail) => { try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch { /* noop */ } };

  /* ---------------- 演示数据 ---------------- */
  const LEVEL_NAMES = ['Seed', 'Sprout', 'Seedling', 'Leaf', 'Branch', 'Sapling', 'Bloom', 'Rainbow Tree'];

  /* ---------------- 本地状态 ---------------- */
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  };

  const seedState = () => ({
    coins: 30,
    totalStars: 40,
    todayStars: 3,
    today: todayKey(),
    streak: 12,
    lastVisit: todayKey(),
    soundOn: true,
    stickersUnlocked: false,
  });

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return seedState();
      const parsed = JSON.parse(raw);
      const base = seedState();
      const merged = { ...base, ...parsed };
      // 新的一天：重置今日星星，更新连续学习
      if (merged.today !== todayKey()) {
        const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
        const yKey = `${yesterday.getFullYear()}-${yesterday.getMonth() + 1}-${yesterday.getDate()}`;
        merged.streak = merged.lastVisit === yKey ? merged.streak + 1 : 1;
        merged.todayStars = 0;
        merged.today = todayKey();
      }
      merged.lastVisit = todayKey();
      return merged;
    } catch {
      return seedState();
    }
  }

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { /* 隐私模式下静默降级 */ }
  }

  /* ---------------- 音效（WebAudio，全部由用户动作触发） ---------------- */
  let audioCtx = null;
  function ctx() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function tone(freq, start, dur, type = 'sine', vol = 0.16) {
    const ac = ctx(); if (!ac || !state.soundOn) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type; osc.frequency.value = freq;
    const t = ac.currentTime + start;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  const sfx = {
    correct() { tone(523.25, 0, .14, 'triangle'); tone(659.25, .09, .14, 'triangle'); tone(783.99, .18, .22, 'triangle'); },
    wrong() { tone(196, 0, .18, 'sawtooth', .08); tone(147, .12, .22, 'sawtooth', .07); },
    star() { tone(1046.5, 0, .1, 'sine', .12); tone(1318.5, .07, .16, 'sine', .12); },
    win() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * .11, .2, 'triangle')); },
    click() { tone(880, 0, .06, 'sine', .07); },
  };

  /* ---------------- 语音朗读（不自动播放） ---------------- */
  function speak(text, { context = 'talk', emphasis, onEnd } = {}) {
    if (!state.soundOn || !window.CoCoVoice) return false;
    return window.CoCoVoice.speak(text, { context, emphasis, onEnd });
  }

  function stopSpeech() {
    if (window.CoCoVoice) window.CoCoVoice.stop();
  }

  /* ---------------- 通用 UI 反馈 ---------------- */
  const toastEl = $('#toast');
  let toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
  }

  function confetti(count = 60) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const layer = $('#confettiLayer');
    const colors = ['#FF9F1C', '#FFC93C', '#5BC8D8', '#8F6BE0', '#E8639C', '#3DA465', '#FFD166'];
    for (let i = 0; i < count; i++) {
      const c = document.createElement('span');
      c.className = 'confetti';
      c.style.left = Math.random() * 100 + 'vw';
      c.style.background = colors[i % colors.length];
      c.style.width = c.style.height = (7 + Math.random() * 9) + 'px';
      c.style.borderRadius = Math.random() > .5 ? '50%' : '3px';
      c.style.animationDuration = (2 + Math.random() * 1.8) + 's';
      c.style.animationDelay = (Math.random() * .5) + 's';
      layer.appendChild(c);
      setTimeout(() => c.remove(), 4600);
    }
  }

  function flyStar(fromEl) {
    const target = $('#todayStarCount');
    if (!fromEl || !target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const a = fromEl.getBoundingClientRect();
    const b = target.getBoundingClientRect();
    const star = document.createElement('span');
    star.className = 'star-fly';
    star.textContent = '⭐';
    star.style.left = (a.left + a.width / 2 - 15) + 'px';
    star.style.top = (a.top + a.height / 2 - 15) + 'px';
    document.body.appendChild(star);
    requestAnimationFrame(() => {
      star.style.transform = `translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(.5)`;
      star.style.opacity = '0.2';
    });
    setTimeout(() => star.remove(), 800);
  }

  /* ---------------- 渲染 ---------------- */
  function levelInfo() {
    const lvl = Math.min(LEVEL_NAMES.length, 1 + Math.floor(state.totalStars / 8));
    return `Level ${lvl} · ${LEVEL_NAMES[lvl - 1]}`;
  }

  function render() {
    $('#coinCount').textContent = state.coins;
    $('#streakCount').textContent = state.streak;
    $('#levelChip').textContent = levelInfo();
    $('#totalStarCount').textContent = state.totalStars;
    $('#todayStarCount').textContent = Math.min(state.todayStars, 5);

    // 今日星星槽位
    const slots = $$('#starRow [data-star]');
    slots.forEach((s, i) => s.classList.toggle('is-earned', i < Math.min(state.todayStars, 5)));
    $('#starRow').setAttribute('aria-label', `今日已获得 ${Math.min(state.todayStars, 5)} 颗星星，共 5 颗`);

    const remaining = Math.max(0, 5 - state.todayStars);
    if (state.todayStars >= 5) {
      $('#starsHint').innerHTML = '太棒了！今天的 5 颗星星全部集齐，<strong>彩虹贴纸包</strong>已解锁！🎉';
      if (!state.stickersUnlocked) {
        state.stickersUnlocked = true;
        confetti(90);
        sfx.win();
        toast('🌈 解锁 Rainbow Sticker Pack 彩虹贴纸包！');
      }
      $('#stickerPack').hidden = false;
    } else {
      $('#starsHint').innerHTML = `再获得 <strong>${remaining}</strong> 颗星星，就能解锁宝箱里的 <strong>Rainbow Sticker Pack 彩虹贴纸包</strong>！`;
      $('#stickerPack').hidden = !state.stickersUnlocked;
    }

    save();
  }

  /* ---------------- 金币钱包（学习赚取 · 照顾消耗） ---------------- */
  function getCoins() { return state.coins; }
  function addCoins(n) {
    state.coins += n;
    render();
    emit('coco:coins', { coins: state.coins, delta: n });
  }
  function spendCoins(n) {
    if (state.coins < n) return false;
    state.coins -= n;
    render();
    emit('coco:coins', { coins: state.coins, delta: -n });
    return true;
  }

  /* ---------------- 星星奖励 ---------------- */
  function awardStars(n, sourceEl) {
    state.totalStars += n;
    state.todayStars += n;
    if (sourceEl) flyStar(sourceEl);
    sfx.star();
    addCoins(n * 5);
    const slot = $$('#starRow [data-star]')[Math.min(state.todayStars, 5) - 1];
    if (slot) { slot.classList.remove('pop'); void slot.offsetWidth; slot.classList.add('pop'); }
  }

  /* ---------------- 答题引擎 ---------------- */
  const quizDialog = $('#quizDialog');
  let quiz = null;
  let advanceTimer = null;

  function openQuiz(config) {
    clearTimeout(advanceTimer);
    quiz = { ...config, index: 0, earned: 0, locked: false, award: config.award !== false };
    $('#quizKicker').textContent = config.kicker;
    $('#quizTitle').textContent = config.title;
    $('#quizResult').hidden = true;
    $('#quizBody').hidden = false;
    $('#quizDots').hidden = false;
    renderDots();
    renderQuestion();
    if (!quizDialog.open) quizDialog.showModal();
  }

  function renderDots() {
    const dots = $('#quizDots');
    dots.innerHTML = '';
    quiz.questions.forEach((_, i) => {
      const d = document.createElement('span');
      d.className = 'quiz-dot' + (i < quiz.index ? ' is-done' : i === quiz.index ? ' is-current' : '');
      dots.appendChild(d);
    });
  }

  function renderQuestion() {
    const q = quiz.questions[quiz.index];
    quiz.locked = false;
    $('#quizFeedback').textContent = '';
    $('#quizFeedback').className = 'quiz-feedback';
    $('#quizPrompt').innerHTML = `${q.prompt}<small>${q.promptZh}</small>`;

    const visual = $('#quizVisual');
    visual.innerHTML = '';
    if (q.color) {
      const sw = document.createElement('span');
      sw.className = 'color-swatch';
      sw.style.background = q.color;
      sw.setAttribute('role', 'img');
      sw.setAttribute('aria-label', '一块颜色，请选出它的英文名称');
      visual.appendChild(sw);
    } else if (q.letter) {
      const lt = document.createElement('span');
      lt.className = 'letter-target';
      lt.textContent = q.letter;
      visual.appendChild(lt);
    } else if (q.emoji) {
      const em = document.createElement('span');
      em.className = 'quiz-emoji';
      em.textContent = q.emoji;
      em.setAttribute('role', 'img');
      em.setAttribute('aria-label', q.emojiLabel || '图片提示');
      visual.appendChild(em);
    }
    if (q.speak) {
      const lb = document.createElement('button');
      lb.type = 'button';
      lb.className = 'btn btn-ghost';
      lb.textContent = '🔊 听单词 Listen';
      lb.addEventListener('click', () => {
        const ok = speak(q.speak, { context: 'quiz' });
        if (!ok) {
          const fb = $('#quizFeedback');
          fb.textContent = '当前设备不支持语音，请看发音提示：' + q.hint;
          fb.className = 'quiz-feedback';
        }
      });
      visual.appendChild(lb);
    }

    const opts = $('#quizOptions');
    opts.innerHTML = '';
    opts.className = 'quiz-options' + (q.options.length === 2 ? ' options-2' : '') + (q.letter ? ' options-letters' : '') + (q.emojiOptions ? ' options-emoji' : '');
    q.options.forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-opt' + (q.letter ? ' is-letter' : '');
      const label = typeof opt === 'string' ? opt : opt.label;
      const sub = typeof opt === 'object' && opt.sub ? opt.sub : '';
      btn.innerHTML = q.colorDot
        ? `<span class="opt-dot" style="background:${opt.color}"></span>${label}`
        : label + (sub ? `<span class="opt-sub">${sub}</span>` : '');
      btn.addEventListener('click', () => answer(btn, label, q));
      opts.appendChild(btn);
    });
    renderDots();
  }

  function answer(btn, label, q) {
    if (quiz.locked) return;
    const correct = label === q.answer;
    const fb = $('#quizFeedback');
    if (correct) {
      quiz.locked = true;
      btn.classList.add('is-correct');
      $$('.quiz-opt', $('#quizOptions')).forEach(b => { b.disabled = true; });
      fb.textContent = `✓ Yes! ${q.answer} — ${q.answerZh} 太棒了！`;
      fb.classList.add('good');
      sfx.correct();
      quiz.earned += 1;
      if (quiz.award) awardStars(1, btn);
      emit('coco:answer', { correct: true, word: q.answer, zh: q.answerZh });
      advanceTimer = setTimeout(() => {
        quiz.index += 1;
        if (quiz.index >= quiz.questions.length) finishQuiz();
        else renderQuestion();
      }, 1100);
    } else {
      btn.classList.add('is-wrong');
      btn.disabled = true;
      fb.textContent = `✗ 再试一次！Try again — 提示：${q.hint}`;
      fb.classList.add('bad');
      sfx.wrong();
      emit('coco:answer', { correct: false, word: q.answer, zh: q.answerZh });
    }
  }

  function finishQuiz() {
    clearTimeout(advanceTimer);
    $('#quizBody').hidden = true;
    $('#quizDots').hidden = true;
    const result = $('#quizResult');
    result.hidden = false;
    const total = quiz.questions.length;
    $('#resultTitle').textContent = quiz.earned === total ? '完美通关！Perfect!' : '练习完成！Well done!';
    $('#resultText').textContent = quiz.award
      ? `这一轮答对 ${quiz.earned} 题（共 ${total} 题），星星 ⭐ 和金币 🪙 已存入本机宝箱。`
      : `这一轮答对 ${quiz.earned} 题（共 ${total} 题）。今天这份奖励已经领过啦，复习不重复加分。`;
    sfx.win();
    if (quiz.earned === total) { confetti(70); if (quiz.award) addCoins(10); }
    quiz.onFinish && quiz.onFinish(quiz.earned);
    emit('coco:quiz', { earned: quiz.earned, total });
    $('#quizDone').focus();
  }

  function closeQuiz() {
    clearTimeout(advanceTimer);
    stopSpeech();
    if (quizDialog.open) quizDialog.close();
    quiz = null;
  }

  $('#quizDone').addEventListener('click', closeQuiz);
  $('#quizReplay').addEventListener('click', () => {
    const cfg = quiz;
    closeQuiz();
    openQuiz(cfg);
  });

  /* ---------------- 搜索过滤（委托给魔法地图） ---------------- */
  const searchInput = $('#courseSearch');
  const searchClear = $('#searchClear');

  function filterCourses() {
    const q = searchInput.value.trim();
    searchClear.hidden = q === '';
    const status = $('#searchStatus');
    if (!window.CoCoMap) { if (status) status.textContent = ''; return; }
    const hits = window.CoCoMap.filter(q);
    if (status) status.textContent = hits === -1 ? '' : (hits > 0 ? `找到 ${hits} 个匹配关卡` : '没有找到匹配关卡');
  }

  searchInput.addEventListener('input', filterCourses);
  $('#searchForm').addEventListener('submit', e => { e.preventDefault(); filterCourses(); });
  function clearSearch() {
    searchInput.value = '';
    filterCourses();
    searchInput.focus();
  }
  searchClear.addEventListener('click', clearSearch);
  const emptyClearBtn = $('#emptyClear');
  if (emptyClearBtn) emptyClearBtn.addEventListener('click', clearSearch);

  /* ---------------- 音效开关 ---------------- */
  const soundToggle = $('#soundToggle');
  function renderSound() {
    soundToggle.setAttribute('aria-pressed', String(state.soundOn));
    soundToggle.setAttribute('aria-label', state.soundOn ? '音效：开，点击关闭' : '音效：关，点击打开');
    $('#soundIcon').textContent = state.soundOn ? '🔊' : '🔇';
    if (!state.soundOn) stopSpeech();
  }
  soundToggle.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    renderSound();
    save();
    if (state.soundOn) sfx.click();
    toast(state.soundOn ? '🔊 音效已打开' : '🔇 音效已关闭（听读将显示发音提示）');
  });

  /* ---------------- 重置进度 ---------------- */
  const confirmDialog = $('#confirmDialog');
  $('#resetProgress').addEventListener('click', () => confirmDialog.showModal());
  $('#confirmReset').addEventListener('click', () => {
    try { localStorage.removeItem(STORE_KEY); } catch {}
    state = seedState();
    save();
    render();
    renderSound();
    confirmDialog.close();
    sfx.click();
    toast('↺ 演示进度已重置，重新开始冒险吧！');
    emit('coco:reset', {});
  });

  /* ---------------- 弹窗通用关闭 ---------------- */
  $$('.modal').forEach(d => {
    $$('[data-close]', d).forEach(b => b.addEventListener('click', () => {
      if (d === quizDialog) closeQuiz();
      else d.close();
    }));
    d.addEventListener('click', e => {
      if (e.target === d) {
        if (d === quizDialog) closeQuiz();
        else d.close();
      }
    });
  });
  quizDialog.addEventListener('close', () => { clearTimeout(advanceTimer); stopSpeech(); });

  /* ---------------- 侧栏导航高亮 ---------------- */
  const navLinks = $$('[data-nav]');
  const sections = ['map', 'pets', 'magic', 'watch', 'stars']
    .map(id => document.getElementById(id)).filter(Boolean);
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        navLinks.forEach(l => {
          const on = l.dataset.nav === entry.target.id;
          l.setAttribute('aria-current', String(on));
          if (on) l.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        });
      }
    });
  }, { rootMargin: '-30% 0px -55% 0px', threshold: 0 });
  sections.forEach(s => observer.observe(s));

  /* ---------------- 工具 ---------------- */
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /* ---------------- 启动 ---------------- */
  render();
  renderSound();
  filterCourses();

  /* 供神兽/魔法/地图模块复用的轻量桥接，不暴露内部状态 */
  window.CoCoBridge = { toast, confetti, sfx, soundOn: () => state.soundOn, getCoins, spendCoins, addCoins, awardStars };
})();