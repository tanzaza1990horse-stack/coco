/* ============================================================
   CoCo Orange · 动画角（Cartoon Corner）
   只做一件事：把核实过入口的英文动画/绘本朗读列成清单，家长带孩子看完后
   手动点「看完了」领 1 颗星并点亮对应的剑桥 YLE 主题贴纸。
   站内不内嵌任何第三方播放器、不加载外部脚本、不记录观看时长。
   进度只存本机 localStorage，不上传任何信息。
   ============================================================ */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const bridge = () => window.CoCoBridge || null;
  const STORE_KEY = 'coco-watch-v1';
  const DATA_URL = 'assets/videos/videodata.json?v=20261218-10';

  let data = null;
  let st = load();
  let filter = 'all';

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return { seen: {}, awarded: {} };
      const parsed = JSON.parse(raw);
      const clean = src => (src && typeof src === 'object' ? src : {});
      return { seen: clean(parsed && parsed.seen), awarded: clean(parsed && parsed.awarded) };
    } catch {
      return { seen: {}, awarded: {} };
    }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch { /* 隐私模式下静默降级 */ }
  }

  const seenIds = () => Object.keys(st.seen).filter(id => st.seen[id]);
  const itemsOf = lvl => (lvl === 'all' ? data.items : data.items.filter(i => i.level === lvl));
  const earnedTopics = () => {
    const set = new Set();
    data.items.forEach(i => { if (st.seen[i.id]) i.topics.forEach(t => set.add(t)); });
    return set;
  };

  /* ---------------- 渲染 ---------------- */
  function chip(text, cls) {
    return `<span class="w-chip${cls ? ' ' + cls : ''}">${text}</span>`;
  }

  function cardOf(item) {
    const done = !!st.seen[item.id];
    const paid = !!st.awarded[item.id];
    const lv = data.levels[item.level] || { name: item.level };
    const topics = item.topics.map(t => chip(`${data.topics[t] || '⭐'} ${t}`, 'w-chip-topic')).join('');
    const go = item.mode === 'link'
      ? `<a class="w-go" href="${item.url}" target="_blank" rel="noopener noreferrer" aria-label="在新标签页打开 ${item.title} 官网">↗ 打开官方页面</a>`
      : `<span class="w-go w-go-search" title="${item.where || ''}">🔎 境内自行搜索：<b>${item.search}</b></span>`;
    return `<li class="w-card${done ? ' is-done' : ''}" data-card="${item.id}">
      <div class="w-card-top">
        <span class="w-badge">${lv.name}</span>
        <span class="w-age">${lv.age}</span>
        ${done ? '<span class="w-tick" aria-hidden="true">✓ 已看完</span>' : ''}
      </div>
      <h3 class="w-title">${item.title}</h3>
      <p class="w-title-cn">${item.titleCn}</p>
      <p class="w-meta">${chip(item.accent)}${chip(item.len)}</p>
      <p class="w-why">${item.why}</p>
      <div class="w-topics">${topics}</div>
      <div class="w-foot">
        ${go}
        <button class="w-btn" type="button" data-seen="${item.id}" aria-pressed="${done}">${done ? '已记下 ✓' : paid ? '看完了（星星已领过）' : '看完了 +1⭐'}</button>
      </div>
    </li>`;
  }

  function renderTabs() {
    const wrap = $('#watchTabs');
    if (!wrap) return;
    const defs = [['all', '全部']].concat(Object.keys(data.levels).map(k => [k, data.levels[k].name]));
    wrap.innerHTML = defs.map(([k, name]) => {
      const on = filter === k;
      return `<button class="w-tab${on ? ' is-on' : ''}" type="button" role="tab" aria-selected="${on}" data-filter="${k}">${name}<span class="w-tab-n">${itemsOf(k).length}</span></button>`;
    }).join('');
  }

  function renderStickers() {
    const box = $('#watchStickers');
    if (!box) return;
    const earned = earnedTopics();
    const keys = Object.keys(data.topics);
    box.hidden = seenIds().length === 0;
    box.innerHTML = `<p class="w-sticker-title">🎖 主题贴纸 ${earned.size} / ${keys.length}<span>看完一部动画，就点亮它涉及的所有主题</span></p><ul class="w-sticker-row" aria-label="已点亮的主题贴纸">${keys.map(t =>
      `<li class="w-sticker${earned.has(t) ? ' is-on' : ''}" title="${t}${earned.has(t) ? ' · 已点亮' : ' · 还没点亮'}"><span aria-hidden="true">${data.topics[t]}</span><em>${t}</em></li>`
    ).join('')}</ul>`;
  }

  function render() {
    const grid = $('#watchGrid');
    if (!grid || !data) return;
    renderTabs();
    grid.innerHTML = itemsOf(filter).map(cardOf).join('');
    const done = seenIds().length;
    $('#watchProgress').innerHTML = `已看完 <strong>${done}</strong> / ${data.items.length} 部`;
    $('#watchHint').textContent = filter === 'all'
      ? '按孩子的听力底子挑一档：先看能不能坐得住，再看能不能跟读。'
      : (data.levels[filter] || {}).hint || '';
    renderStickers();
  }

  /* ---------------- 交互 ---------------- */
  function markSeen(id, btn) {
    const item = data.items.find(i => i.id === id);
    if (!item) return;
    const b = bridge();
    if (st.seen[id]) {
      st.seen[id] = 0;
      save();
      render();
      if (b) b.toast('↩ 已取消这一部的记录（已领的星星不回收，重看不重复加分）');
      return;
    }
    const firstTime = !st.awarded[id];
    st.seen[id] = 1;
    if (firstTime) st.awarded[id] = 1;
    save();
    const before = new Set();
    data.items.forEach(i => { if (i.id !== id && st.seen[i.id]) i.topics.forEach(x => before.add(x)); });
    const fresh = item.topics.filter(t => !before.has(t));
    if (b && firstTime) {
      /* 先领奖再重绘：飞星动画需要按钮还在文档里 */
      b.confetti && b.confetti(50);
      b.awardStars(1, btn);
    }
    render();
    if (!b) return;
    if (!firstTime) {
      b.toast(`⭐ 《${item.titleCn}》这一份奖励已经领过啦，重看不重复加分`);
      return;
    }
    /* awardStars 内部已含飞星动画、星星音效与 +5 金币 */
    b.toast(fresh.length
      ? `🎖 看完《${item.titleCn}》，点亮新主题贴纸：${fresh.map(t => data.topics[t]).join(' ')}`
      : `⭐ +1 星星，已记下《${item.titleCn}》`);
  }

  function bind() {
    const wrap = $('#watchTabs');
    wrap && wrap.addEventListener('click', e => {
      const tab = e.target.closest('[data-filter]');
      if (!tab) return;
      filter = tab.dataset.filter;
      const b = bridge();
      b && b.sfx && b.sfx.click();
      render();
    });
    const grid = $('#watchGrid');
    grid && grid.addEventListener('click', e => {
      const btn = e.target.closest('[data-seen]');
      if (!btn) return;
      markSeen(btn.dataset.seen, btn);
    });
    window.addEventListener('coco:reset', () => { st = { seen: {}, awarded: {} }; save(); render(); });
  }

  /* ---------------- 启动 ---------------- */
  fetch(DATA_URL)
    .then(r => { if (!r.ok) throw new Error('watch http ' + r.status); return r.json(); })
    .then(d => {
      data = d;
      bind();
      render();
      window.CoCoWatch = {
        data: () => data,
        stats: () => ({ total: data.items.length, seen: seenIds().length, awarded: Object.keys(st.awarded).filter(k => st.awarded[k]).length, topics: [...earnedTopics()] }),
        mark: id => { st.seen[id] = 1; save(); render(); },
        clear: () => { st = { seen: {}, awarded: {} }; save(); render(); }
      };
    })
    .catch(e => {
      console.warn('[coco] 动画角数据加载失败:', e);
      const grid = $('#watchGrid');
      if (grid) grid.innerHTML = '<li class="w-error">📺 动画清单加载失败，请刷新重试。</li>';
    });
})();
