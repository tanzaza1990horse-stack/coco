/* 句意具现引擎：咒语成功时把句子里的物体「变」到屏幕上（3D 精灵图 + 全屏动画层）
   同一批精灵也用作收藏卡正面图。新增物体：放图到 assets/conjure/ 并在 NAMES 登记。 */
(() => {
  'use strict';
  const V = '20261211-4';
  const NAMES = ['bus-red', 'bus-blue', 'pig', 'wig', 'cat', 'hat', 'pen-red', 'shell', 'pepper-green', 'pepper-red', 'bear', 'icecream', 'snail', 'chuck', 'log', 'fish', 'boat', 'sheep', 'sun', 'cloud', 'drop'];
  const EMOJI = { bus: '🚌', pig: '🐷', wig: '💇', cat: '🐱', hat: '🎩', pen: '🖊️', shell: '🐚', pepper: '🌶️', bear: '🐻', icecream: '🍦', snail: '🐌', log: '🪵', chuck: '🐹', fish: '🐟', boat: '⛵', sheep: '🐑', sun: '☀️', cloud: '☁️', drop: '💧' };
  const key = it => it.k === 'bus' ? 'bus-' + (it.c === 'blue' ? 'blue' : 'red')
    : it.k === 'pepper' ? 'pepper-' + (it.c === 'red' ? 'red' : 'green')
      : it.k === 'pen' ? 'pen-red' : it.k;
  const src = n => `assets/conjure/${n}.webp?v=${V}`;
  /* 图片缺失时降级为 emoji，保证演出不断 */
  function art(it) {
    const n = key(it), fb = EMOJI[it.k] || '✨';
    if (!NAMES.includes(n)) return `<span class="cj-emoji">${fb}</span>`;
    return `<img class="cj-img" src="${src(n)}" alt="" draggable="false" data-fb="${fb}" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'cj-emoji',textContent:this.dataset.fb}))">`;
  }

  const ANIM = { bus: 'drive', log: 'drive', boat: 'sail', fish: 'swim', snail: 'crawl', sun: 'float', cloud: 'float', drop: 'fall' };
  const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let layer = null, timer = 0;
  function unmount() {
    clearTimeout(timer);
    if (layer) { layer.remove(); layer = null; }
  }
  /* list: [{k,c}] 来自咒语 conjure 字段；全屏演出约 5.2s 后自清理 */
  function mount(list) {
    unmount();
    if (!list || !list.length) return;
    layer = document.createElement('div');
    layer.className = 'conjure-layer';
    layer.setAttribute('aria-hidden', 'true');
    const still = reduce();
    list.slice(0, 6).forEach((it, i) => {
      if (!EMOJI[it.k]) return;
      const anim = still ? 'still' : (it.anim || ANIM[it.k] || 'bob');
      const el = document.createElement('div');
      el.className = 'conjure-item cj-' + anim;
      const n = list.length;
      if (anim === 'drive' || anim === 'sail' || anim === 'swim' || anim === 'crawl') {
        el.style.top = (26 + (i * 37) % 46) + '%';
        el.style.setProperty('--dur', (anim === 'crawl' ? 4.6 : 3.6 + i * .3) + 's');
        el.style.setProperty('--delay', (i * .35) + 's');
      } else if (anim === 'fall') {
        el.style.left = (5 + i * 14) + '%';
        el.style.setProperty('--delay', (i * .2) + 's');
      } else {
        el.style.left = (6 + (i * 64) / Math.max(1, n - 1 || 1)) + '%';
        el.style.top = (24 + (i * 29) % 40) + '%';
        el.style.setProperty('--delay', (i * .18) + 's');
      }
      el.innerHTML = '<span class="cj-shadow"></span>' + art(it);
      const im = el.querySelector('img');
      if (im && !im.complete) im.fetchPriority = 'high';
      layer.appendChild(el);
    });
    document.body.appendChild(layer);
    timer = setTimeout(unmount, still ? 2600 : 5200);
  }
  /* 收藏卡正面：主物体大图 + 次物体小图 */
  function cardArt(spell) {
    const list = spell.conjure || [];
    const main = list[0], side = list[1];
    return `<div class="cc-art">${main ? art(main) : ''}${side ? `<span class="cc-art-side">${art(side)}</span>` : ''}</div>`;
  }
  /* 脚本执行即低优先级预加载全部精灵（不抢首屏资源），首次施法不等待下载 */
  function preload() { NAMES.forEach(n => { const im = new Image(); im.fetchPriority = 'low'; im.src = src(n); }); }
  preload();
  window.Conjure = { mount, unmount, cardArt, preload };
})();