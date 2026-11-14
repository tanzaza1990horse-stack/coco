/* ============================================================
   Lumi · 英语冒险乐园 — 演示站点交互
   所有数据均为本机演示数据，保存在 localStorage，不上传任何信息。
   ============================================================ */
(() => {
  'use strict';

  const STORE_KEY = 'lumi-demo-v1';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* ---------------- 演示数据 ---------------- */
  const COURSES = {
    animals: {
      title: 'Animals & Nature', zh: '动物与自然', total: 12, unit: 3,
      keywords: 'animals nature 动物 自然 蜜蜂 鸟 鱼 树 bee bird fish tree',
      questions: [
        { emoji: '🐝', answer: 'bee', zh: '蜜蜂', options: ['bee', 'bird', 'fish'] },
        { emoji: '🐦', answer: 'bird', zh: '鸟', options: ['bee', 'bird', 'cat'] },
        { emoji: '🐟', answer: 'fish', zh: '鱼', options: ['fish', 'frog', 'bird'] },
        { emoji: '🌳', answer: 'tree', zh: '树', options: ['flower', 'tree', 'leaf'] },
      ],
    },
    food: {
      title: 'Food & Snacks', zh: '食物与零食', total: 10, unit: 1,
      keywords: 'food snacks 食物 零食 苹果 面包 牛奶 饼干 apple bread milk cookie',
      questions: [
        { emoji: '🍎', answer: 'apple', zh: '苹果', options: ['apple', 'banana', 'grape'] },
        { emoji: '🍞', answer: 'bread', zh: '面包', options: ['cake', 'bread', 'rice'] },
        { emoji: '🥛', answer: 'milk', zh: '牛奶', options: ['milk', 'juice', 'water'] },
        { emoji: '🍪', answer: 'cookie', zh: '饼干', options: ['cookie', 'candy', 'pie'] },
      ],
    },
    weather: {
      title: 'Weather & Seasons', zh: '天气与季节', total: 8, unit: 2,
      keywords: 'weather seasons 天气 季节 雨 太阳 雪 彩虹 rain sun snow rainbow',
      questions: [
        { emoji: '🌧️', answer: 'rain', zh: '雨', options: ['rain', 'snow', 'wind'] },
        { emoji: '☀️', answer: 'sun', zh: '太阳', options: ['moon', 'sun', 'star'] },
        { emoji: '❄️', answer: 'snow', zh: '雪', options: ['rain', 'cloud', 'snow'] },
        { emoji: '🌈', answer: 'rainbow', zh: '彩虹', options: ['rainbow', 'cloud', 'sun'] },
      ],
    },
    sentences: {
      title: 'First Sentences', zh: '第一个句子', total: 6, unit: 1,
      keywords: 'sentences 句子 你好 谢谢 我喜欢 hello thank you i like',
      questions: [
        { emoji: '👋', answer: 'Hello!', zh: '你好！', options: ['Hello!', 'Goodbye!', 'Sorry!'] },
        { emoji: '🙏', answer: 'Thank you!', zh: '谢谢！', options: ['Thank you!', 'Good night!', 'Hello!'] },
        { emoji: '❤️', answer: 'I like it!', zh: '我喜欢！', options: ['I like it!', 'I am sad.', 'Run fast!'] },
        { emoji: '🌙', answer: 'Good night!', zh: '晚安！', options: ['Good morning!', 'Good night!', 'Thank you!'] },
      ],
    },
  };

  const COLOR_QUESTIONS = [
    { color: '#E85D5D', name: 'red', zh: '红色', options: ['red', 'blue', 'green'] },
    { color: '#4A90D9', name: 'blue', zh: '蓝色', options: ['yellow', 'blue', 'pink'] },
    { color: '#FFD166', name: 'yellow', zh: '黄色', options: ['yellow', 'purple', 'red'] },
    { color: '#4CAF7D', name: 'green', zh: '绿色', options: ['blue', 'orange', 'green'] },
    { color: '#9B6BE0', name: 'purple', zh: '紫色', options: ['purple', 'green', 'yellow'] },
    { color: '#FF8A3D', name: 'orange', zh: '橙色', options: ['pink', 'orange', 'blue'] },
  ];

  const WORDS = [
    { word: 'Apple', phonetic: '/ˈæp.əl/', pos: 'noun 名词', zh: '苹果', emoji: '🍎', hint: 'AP-uhl · 重音在第一个音节，a 发 /æ/，像“啊”短促有力。', sentence: 'I eat an apple.' },
    { word: 'Banana', phonetic: '/bəˈnɑː.nə/', pos: 'noun 名词', zh: '香蕉', emoji: '🍌', hint: 'buh-NA-nuh · 重音在中间，三个音节轻轻滑过去。', sentence: 'The banana is yellow.' },
    { word: 'Sun', phonetic: '/sʌn/', pos: 'noun 名词', zh: '太阳', emoji: '☀️', hint: 'suhn · 一个音节，u 发 /ʌ/，短促像“啊”。', sentence: 'The sun is hot.' },
    { word: 'Moon', phonetic: '/muːn/', pos: 'noun 名词', zh: '月亮', emoji: '🌙', hint: 'moon · oo 发长音 /uː/，嘴唇圆圆拉长。', sentence: 'The moon is bright.' },
    { word: 'Fish', phonetic: '/fɪʃ/', pos: 'noun 名词', zh: '鱼', emoji: '🐟', hint: 'fish · sh 发 /ʃ/，像轻轻说“嘘”。', sentence: 'A fish can swim.' },
    { word: 'Star', phonetic: '/stɑːr/', pos: 'noun 名词', zh: '星星', emoji: '⭐', hint: 'star · ar 发 /ɑːr/，嘴巴张大再卷舌。', sentence: 'I see a star.' },
  ];

  const SONGS = [
    {
      title: 'ABC Song', zh: '字母歌',
      lines: [
        'A B C D E F G,',
        'H I J K L M N O P,',
        'Q R S T U V,',
        'W X Y and Z.',
        'Now I know my ABCs,',
        'Next time won\'t you sing with me?',
      ],
    },
    {
      title: 'Twinkle Twinkle', zh: '小星星',
      lines: [
        'Twinkle, twinkle, little star,',
        'How I wonder what you are.',
        'Up above the world so high,',
        'Like a diamond in the sky.',
        'Twinkle, twinkle, little star,',
        'How I wonder what you are.',
      ],
    },
  ];

  const LEVEL_NAMES = ['Seed', 'Sprout', 'Seedling', 'Leaf', 'Branch', 'Sapling', 'Bloom', 'Rainbow Tree'];

  /* ---------------- 本地状态 ---------------- */
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  };

  const seedState = () => ({
    coins: 248,
    totalStars: 40,
    todayStars: 3,
    today: todayKey(),
    streak: 12,
    lastVisit: todayKey(),
    weeklyWords: 16,
    wordIndex: 0,
    wordPracticed: false,
    soundOn: true,
    stickersUnlocked: false,
    courses: {
      animals: { done: 8, stars: 18 },
      food: { done: 4, stars: 12 },
      weather: { done: 2, stars: 8 },
      sentences: { done: 0, stars: 0 },
    },
  });

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return seedState();
      const parsed = JSON.parse(raw);
      const base = seedState();
      const merged = { ...base, ...parsed, courses: { ...base.courses, ...(parsed.courses || {}) } };
      // 新的一天：重置今日星星，更新连续学习
      if (merged.today !== todayKey()) {
        const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
        const yKey = `${yesterday.getFullYear()}-${yesterday.getMonth() + 1}-${yesterday.getDate()}`;
        merged.streak = merged.lastVisit === yKey ? merged.streak + 1 : 1;
        merged.todayStars = 0;
        merged.today = todayKey();
        merged.wordPracticed = false;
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
  const ttsOK = () => 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  let speaking = false;

  function speak(text, { rate = 0.85, onEnd } = {}) {
    if (!ttsOK() || !state.soundOn) return false;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US'; u.rate = rate; u.pitch = 1.05;
      const voice = window.speechSynthesis.getVoices().find(v => v.lang.startsWith('en'));
      if (voice) u.voice = voice;
      u.onend = () => { speaking = false; onEnd && onEnd(); };
      u.onerror = () => { speaking = false; onEnd && onEnd(true); };
      speaking = true;
      window.speechSynthesis.speak(u);
      return true;
    } catch {
      return false;
    }
  }

  function stopSpeech() {
    if (ttsOK()) window.speechSynthesis.cancel();
    speaking = false;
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

    // 课程进度
    for (const [id, c] of Object.entries(COURSES)) {
      const li = $(`#courseGrid li[data-course="${id}"]`);
      if (!li) continue;
      const st = state.courses[id];
      const pct = Math.floor((st.done / c.total) * 100);
      const complete = st.done >= c.total;
      $('[data-meta]', li).textContent = complete
        ? `Unit ${c.unit} · 全部 ${c.total} 课完成 🎉`
        : `Unit ${c.unit} · ${st.done} of ${c.total} lessons`;
      $('[data-pct]', li).textContent = complete ? 'Completed! 完成' : (st.done === 0 ? 'Just started' : `${pct}% complete`);
      $('[data-stars]', li).textContent = `+${st.stars} ★`;
      const fill = $('[data-fill]', li);
      fill.style.width = pct + '%';
      const bar = $('.progress', li);
      bar.setAttribute('aria-valuenow', st.done);
      bar.setAttribute('aria-valuetext', `${st.done} / ${c.total} 课，${pct}%`);
      $('.course-card', li).classList.toggle('is-complete', complete);
    }

    renderWord();
    save();
  }

  function renderWord() {
    const w = WORDS[state.wordIndex % WORDS.length];
    $('#wordTitle').textContent = w.word;
    $('#wordPhonetic').textContent = w.phonetic;
    $('#wordPos').textContent = w.pos;
    $('#wordZh').textContent = w.zh;
    $('#pronHintText').textContent = w.hint;
    $('#weeklyCount').textContent = state.weeklyWords;
    $('#weeklyFill').style.width = (state.weeklyWords / 25 * 100) + '%';
    $('#weeklyBar').setAttribute('aria-valuenow', state.weeklyWords);
    $('#nextWord').hidden = !state.wordPracticed;

    const isApple = w.word === 'Apple';
    $('#wordArt').hidden = !isApple;
    const emojiEl = $('#wordEmoji');
    emojiEl.hidden = isApple;
    emojiEl.textContent = w.emoji;
    $('#wordScene').style.background = isApple
      ? 'linear-gradient(140deg, #58B878, #2E8B52)'
      : 'linear-gradient(140deg, #8F6BE0, #6A48C0)';
  }

  /* ---------------- 星星奖励 ---------------- */
  function awardStars(n, sourceEl) {
    state.totalStars += n;
    state.todayStars += n;
    state.coins += n * 5;
    if (sourceEl) flyStar(sourceEl);
    sfx.star();
    render();
    const slot = $$('#starRow [data-star]')[Math.min(state.todayStars, 5) - 1];
    if (slot) { slot.classList.remove('pop'); void slot.offsetWidth; slot.classList.add('pop'); }
  }

  /* ---------------- 答题引擎 ---------------- */
  const quizDialog = $('#quizDialog');
  let quiz = null;
  let advanceTimer = null;

  function openQuiz(config) {
    clearTimeout(advanceTimer);
    quiz = { ...config, index: 0, earned: 0, locked: false };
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
        const ok = speak(q.speak, { rate: 0.75 });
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
      awardStars(1, btn);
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
    }
  }

  function finishQuiz() {
    clearTimeout(advanceTimer);
    $('#quizBody').hidden = true;
    $('#quizDots').hidden = true;
    const result = $('#quizResult');
    result.hidden = false;
    const total = quiz.questions.length;
    $('#resultTitle').textContent = quiz.earned === total ? '完美通关！Perfect!' : '冒险完成！Well done!';
    $('#resultText').textContent = `这一轮你赢得了 ${quiz.earned} 颗星星 ⭐（共 ${total} 题）。星星和金币已存入本机宝箱。`;
    sfx.win();
    if (quiz.earned === total) confetti(70);
    quiz.onFinish && quiz.onFinish(quiz.earned);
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
    // 重新生成字母题，保持新鲜感
    if (cfg.rebuild) openQuiz(cfg.rebuild());
    else openQuiz(cfg);
  });

  /* ---------------- 每日冒险：颜色练习 ---------------- */
  function adventureConfig() {
    return {
      kicker: "Today's Adventure",
      title: '颜色冒险 Color Adventure',
      questions: COLOR_QUESTIONS.map(c => ({
        prompt: 'What color is it?',
        promptZh: '这块颜色用英语怎么说？',
        color: c.color,
        answer: c.name,
        answerZh: c.zh,
        hint: `它是 ${c.zh}，英文是 ${c.name}。`,
        options: shuffle([...c.options]),
      })),
      onFinish() {
        $('#startAdventureLabel').textContent = '再玩一次';
        toast('🌈 颜色冒险完成！Lumi 的花园更漂亮了');
      },
    };
  }

  $('#startAdventure').addEventListener('click', () => { sfx.click(); openQuiz(adventureConfig()); });

  /* ---------------- 课程练习 ---------------- */
  function courseConfig(id) {
    const c = COURSES[id];
    return {
      kicker: c.title,
      title: `${c.zh} · 单词练习`,
      questions: shuffle([...c.questions]).map(q => ({
        prompt: 'What is this?',
        promptZh: '图片里的东西用英语怎么说？',
        emoji: q.emoji,
        emojiLabel: q.zh,
        answer: q.answer,
        answerZh: q.zh,
        hint: `它的意思是“${q.zh}”。`,
        options: shuffle([...q.options]),
      })),
      onFinish() {
        const st = state.courses[id];
        if (st.done < c.total) {
          st.done += 1;
          toast(`📚 ${c.zh}进度 +1 课！`);
        } else {
          toast(`🎉 ${c.zh}已全部完成，复习也很棒！`);
        }
        render();
      },
    };
  }

  $$('[data-open-course]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.openCourse;
      sfx.click();
      const cfg = courseConfig(id);
      const origFinish = cfg.onFinish;
      cfg.onFinish = (earned) => { state.courses[id].stars += earned; origFinish(earned); };
      openQuiz(cfg);
    });
  });

  /* ---------------- 每日单词 ---------------- */
  $('#listenWord').addEventListener('click', () => {
    const w = WORDS[state.wordIndex % WORDS.length];
    const btn = $('#listenWord');
    const hint = $('#pronHint');
    if (!state.soundOn) {
      hint.hidden = false;
      toast('音效已关闭，为你展示发音提示');
      return;
    }
    const ok = speak(`${w.word}. ${w.sentence}`, {
      onEnd(err) {
        btn.classList.remove('is-speaking');
        $('#listenIcon').textContent = '🔊';
        if (err) hint.hidden = false;
      },
    });
    if (ok) {
      hint.hidden = true;
      btn.classList.add('is-speaking');
      $('#listenIcon').textContent = '🎧';
    } else {
      hint.hidden = false;
      toast('当前设备不支持语音，为你展示发音提示');
    }
  });

  function wordConfig() {
    const w = WORDS[state.wordIndex % WORDS.length];
    const distractors = WORDS.filter(x => x.word !== w.word);
    const pick = shuffle([...distractors]).slice(0, 2);
    return {
      kicker: 'Word of the Day',
      title: `单词练习 · ${w.word}`,
      questions: [
        {
          prompt: `Which one is "${w.word}"?`,
          promptZh: `哪个图片是 ${w.zh}？`,
          emoji: '👀',
          emojiLabel: '找一找',
          answer: w.emoji,
          answerZh: w.zh,
          hint: `${w.zh} 的样子是 ${w.emoji}。`,
          emojiOptions: true,
          options: shuffle([w.emoji, ...pick.map(x => x.emoji)]),
        },
        {
          prompt: `How do you say "${w.zh}" in English?`,
          promptZh: '选出正确的英文单词。',
          emoji: w.emoji,
          emojiLabel: w.zh,
          answer: w.word,
          answerZh: w.zh,
          hint: `跟我读：${w.word}，${w.phonetic}。`,
          options: shuffle([w.word, ...pick.map(x => x.word)]),
        },
        {
          prompt: 'Listen and choose the word.',
          promptZh: `听一听，选出这个单词。发音：${w.phonetic}`,
          emoji: '🔊',
          emojiLabel: '听单词',
          speak: w.word,
          answer: w.word,
          answerZh: w.zh,
          hint: `发音提示：${w.hint}`,
          options: shuffle([w.word, ...pick.map(x => x.word)]),
        },
      ],
      onFinish() {
        state.wordPracticed = true;
        if (state.weeklyWords < 25) state.weeklyWords += 1;
        render();
        toast('🍎 单词练习完成！本周单词 +1');
      },
    };
  }

  $('#practiceWord').addEventListener('click', () => { sfx.click(); openQuiz(wordConfig()); });

  $('#nextWord').addEventListener('click', () => {
    state.wordIndex = (state.wordIndex + 1) % WORDS.length;
    state.wordPracticed = false;
    $('#pronHint').hidden = true;
    sfx.click();
    render();
    toast(`下一个单词：${WORDS[state.wordIndex].word} ${WORDS[state.wordIndex].emoji}`);
  });

  /* ---------------- 字母寻宝 ---------------- */
  function letterConfig() {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    const rounds = shuffle([...alphabet]).slice(0, 5);
    return {
      kicker: 'Letter Hunt · 5-min game',
      title: '字母寻宝 Letter Hunt',
      rebuild: letterConfig,
      questions: rounds.map(letter => {
        const others = shuffle(alphabet.filter(l => l !== letter)).slice(0, 5);
        return {
          prompt: `Find the letter "${letter}"`,
          promptZh: '在下面的字母里找到它，点一点！',
          letter,
          answer: letter,
          answerZh: `字母 ${letter}`,
          hint: `仔细看看，${letter} 就藏在里面。`,
          options: shuffle([letter, ...others]),
        };
      }),
      onFinish() { toast('🔤 字母寻宝完成！你的眼睛真亮'); },
    };
  }

  $('#openLetterHunt').addEventListener('click', () => { sfx.click(); openQuiz(letterConfig()); });

  /* ---------------- 一起唱 ---------------- */
  const songDialog = $('#songDialog');
  let songIndex = 0;
  let songPlaying = false;
  let songLine = 0;

  function renderSongTabs() {
    const tabs = $('#songTabs');
    tabs.innerHTML = '';
    SONGS.forEach((s, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'song-tab';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', i === songIndex ? 'true' : 'false');
      b.textContent = `${s.title} · ${s.zh}`;
      b.addEventListener('click', () => { stopSong(); songIndex = i; renderSong(); sfx.click(); });
      tabs.appendChild(b);
    });
  }

  function renderSong() {
    renderSongTabs();
    const lyrics = $('#songLyrics');
    lyrics.innerHTML = '';
    SONGS[songIndex].lines.forEach((line, i) => {
      const li = document.createElement('li');
      li.textContent = line;
      if (songPlaying && i === songLine) li.classList.add('is-active');
      lyrics.appendChild(li);
    });
    $('#songHint').hidden = ttsOK() && state.soundOn;
    $('#songPlay').disabled = !(ttsOK() && state.soundOn);
    $('#songPlay').textContent = songPlaying ? '♪ 正在朗读…' : '▶ 播放朗读';
    $('#songStop').hidden = !songPlaying;
  }

  function playSong() {
    if (!ttsOK() || !state.soundOn) { $('#songHint').hidden = false; return; }
    stopSpeech();
    songPlaying = true;
    songLine = 0;
    renderSong();
    const next = () => {
      if (!songPlaying) return;
      if (songLine >= SONGS[songIndex].lines.length) { stopSong(); toast('🎵 唱完啦！给自己鼓鼓掌 👏'); return; }
      const li = $$('#songLyrics li')[songLine];
      $$('#songLyrics li').forEach(x => x.classList.remove('is-active'));
      if (li) { li.classList.add('is-active'); li.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      const ok = speak(SONGS[songIndex].lines[songLine], {
        rate: 0.9,
        onEnd(err) {
          if (err) { if (songPlaying) { stopSong(); $('#songHint').hidden = false; } return; }
          songLine += 1;
          setTimeout(next, 250);
        },
      });
      if (!ok) { stopSong(); $('#songHint').hidden = false; }
    };
    next();
  }

  function stopSong() {
    songPlaying = false;
    stopSpeech();
    if (songDialog.open) renderSong();
  }

  $('#openSingAlong').addEventListener('click', () => {
    sfx.click();
    songIndex = 0; songPlaying = false; songLine = 0;
    renderSong();
    songDialog.showModal();
  });
  $('#songPlay').addEventListener('click', playSong);
  $('#songStop').addEventListener('click', () => { stopSong(); sfx.click(); });
  songDialog.addEventListener('close', stopSong);

  /* ---------------- 搜索过滤 ---------------- */
  const searchInput = $('#courseSearch');
  const searchClear = $('#searchClear');

  function filterCourses() {
    const q = searchInput.value.trim().toLowerCase();
    searchClear.hidden = q === '';
    let visible = 0;
    for (const [id, c] of Object.entries(COURSES)) {
      const li = $(`#courseGrid li[data-course="${id}"]`);
      const hay = (c.title + ' ' + c.zh + ' ' + c.keywords).toLowerCase();
      const show = q === '' || hay.includes(q);
      li.hidden = !show;
      if (show) visible += 1;
    }
    $('#courseEmpty').hidden = visible > 0;
    $('#courseGrid').hidden = visible === 0;
    $('#searchStatus').textContent = q === '' ? '' : (visible > 0 ? `找到 ${visible} 个匹配课程` : '没有找到匹配课程');
  }

  searchInput.addEventListener('input', filterCourses);
  $('#searchForm').addEventListener('submit', e => { e.preventDefault(); filterCourses(); });
  function clearSearch() {
    searchInput.value = '';
    filterCourses();
    searchInput.focus();
  }
  searchClear.addEventListener('click', clearSearch);
  $('#emptyClear').addEventListener('click', clearSearch);
  $('#showAllCourses').addEventListener('click', () => {
    clearSearch();
    $('#courses').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  /* ---------------- 音效开关 ---------------- */
  const soundToggle = $('#soundToggle');
  function renderSound() {
    soundToggle.setAttribute('aria-pressed', String(state.soundOn));
    soundToggle.setAttribute('aria-label', state.soundOn ? '音效：开，点击关闭' : '音效：关，点击打开');
    $('#soundIcon').textContent = state.soundOn ? '🔊' : '🔇';
    if (!state.soundOn) { stopSpeech(); stopSong(); }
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
    $('#startAdventureLabel').textContent = '开始冒险';
    $('#pronHint').hidden = true;
    confirmDialog.close();
    sfx.click();
    toast('↺ 演示进度已重置，重新开始冒险吧！');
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
  const sections = ['adventure', 'courses', 'word', 'games', 'stars']
    .map(id => document.getElementById(id)).filter(Boolean);
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        navLinks.forEach(l => l.setAttribute('aria-current', String(l.dataset.nav === entry.target.id)));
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
})();