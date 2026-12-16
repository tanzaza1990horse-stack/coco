/* 趣味魔法 · 咒语动画引擎：由句子内容推导配色与粒子母题，单 rAF 驱动，可整体替换/调参 */
(() => {
  'use strict';

  const COLOR_HUES = {
    red: 355, orange: 24, yellow: 48, green: 140, blue: 210,
    purple: 275, pink: 330, white: 45, black: 265, brown: 28,
  };
  const MOTIF_WORDS = [
    ['waves', ['sea', 'seashell', 'seashells', 'seashore', 'shell', 'shells', 'boat', 'water']],
    ['bubbles', ['fish', 'sea', 'cream', 'scream', 'bubble']],
    ['snow', ['ice', 'snow', 'cream']],
    ['ribbon', ['snake', 'snail', 'snails', 'slime', 'slick']],
    ['leaves', ['wood', 'woodchuck', 'tree', 'peck']],
    ['vine', ['pepper', 'peppers', 'pickled', 'piper', 'picked']],
    ['fluff', ['bear', 'fuzzy', 'wuzzy', 'sheep', 'pig', 'cat', 'hat']],
    ['stars', ['star', 'stars', 'sky', 'moon']],
    ['sun', ['sun', 'fine']],
    ['rain', ['rain', 'weather']],
    ['swirl', ['whether', 'wind', 'weather']],
  ];
  const DEFAULT_HUES = [45, 275, 320];

  const norm = t => String(t).toLowerCase().replace(/[^a-z0-9\s']/g, ' ').replace(/\s+/g, ' ').trim();
  const tokens = t => norm(t).split(' ').filter(Boolean);

  /* 由句子内容生成动画配方：颜色词定配色，名物词定母题，叠音定火花；spell.fx 可人工覆盖 */
  function recipeFor(text, override = {}) {
    const words = tokens(text);
    const hues = [];
    words.forEach(w => { if (COLOR_HUES[w] != null && !hues.includes(COLOR_HUES[w])) hues.push(COLOR_HUES[w]); });
    const motifs = new Set(['sigil', 'runes', 'burst']);
    MOTIF_WORDS.forEach(([m, keys]) => { if (words.some(w => keys.includes(w))) motifs.add(m); });
    const sCount = words.filter(w => w[0] === 's').length;
    const pCount = words.filter(w => w[0] === 'p').length;
    if (sCount >= 3) motifs.add('spark');
    if (pCount >= 3) motifs.add('pop');
    if (motifs.size <= 3) motifs.add('stars');
    (override.motifs || []).forEach(m => motifs.add(m));
    return {
      text, words,
      hues: (override.hues && override.hues.length ? override.hues : (hues.length ? hues : DEFAULT_HUES)).slice(0, 4),
      motifs: [...motifs],
    };
  }

  const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[(Math.random() * arr.length) | 0];

  let live = null;

  function stop() {
    if (!live) return;
    cancelAnimationFrame(live.raf);
    window.removeEventListener('resize', live.onResize);
    live.canvas.remove();
    const done = live.onDone;
    live = null;
    if (done) done();
  }

  function cast(recipe, opts = {}) {
    stop();
    const canvas = document.createElement('canvas');
    canvas.className = 'spell-fx';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    let W = 0, H = 0;
    const onResize = () => {
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    onResize();
    window.addEventListener('resize', onResize);

    const hues = recipe.hues.length ? recipe.hues : DEFAULT_HUES;
    const glow = hues.map(h => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d');
      const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      rg.addColorStop(0, `hsla(${h},100%,90%,1)`);
      rg.addColorStop(.3, `hsla(${h},95%,66%,.8)`);
      rg.addColorStop(1, `hsla(${h},95%,55%,0)`);
      g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
      return c;
    });
    const sprite = () => pick(glow);
    const hue = () => pick(hues);
    const M = new Set(recipe.motifs);
    const P = [];
    const CAP = 460;
    const add = p => { if (P.length < CAP) P.push(p); };
    const cx = () => W / 2, cy = () => H * 0.46;

    function spawnBurst(n, x, y, speed) {
      for (let i = 0; i < n; i++) {
        const a = rnd(0, Math.PI * 2), v = rnd(.25, 1) * speed;
        const si = (Math.random() * glow.length) | 0;
        add({ k: 'glow', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * .18, s: rnd(10, 34), life: rnd(1.1, 2.2), t: 0, sp: glow[si], h: hues[si], tw: rnd(4, 9) });
      }
    }
    const systems = {
      burst(t, dt) {
        if (t > .12 && !this.f1) { this.f1 = 1; spawnBurst(150, cx(), cy(), 340); }
        if (t > 2.6 && !this.f2) { this.f2 = 1; spawnBurst(120, cx(), cy(), 420); }
      },
      sigil() {},
      runes(t, dt) {
        this.acc = (this.acc || 0) + dt;
        const words = recipe.words.length ? recipe.words : ['abracadabra'];
        if (this.acc > .22 && (this.n || 0) < words.length * 2) {
          this.acc = 0; this.n = (this.n || 0) + 1;
          const w = words[this.n % words.length];
          add({ k: 'rune', x: cx() + rnd(-W * .22, W * .22), y: H * .82, vy: -rnd(46, 86), wob: rnd(0, 6), s: rnd(20, 34), life: rnd(2.4, 3.4), t: 0, w, h: hue() });
        }
      },
      stars(t, dt) {
        this.acc = (this.acc || 0) + dt;
        if (this.acc > .06) { this.acc = 0; add({ k: 'tw', x: rnd(0, W), y: rnd(0, H * .8), s: rnd(4, 12), life: rnd(.8, 1.8), t: 0, sp: sprite(), tw: rnd(6, 12) }); }
        if (Math.random() < dt * .8) add({ k: 'streak', x: rnd(W * .1, W * .9), y: rnd(0, H * .3), vx: rnd(-260, 260), vy: rnd(120, 240), life: .9, t: 0, h: hue() });
      },
      bubbles(t, dt) {
        this.acc = (this.acc || 0) + dt;
        if (this.acc > .07) { this.acc = 0; add({ k: 'bub', x: rnd(0, W), y: H + 20, vy: -rnd(60, 150), wob: rnd(0, 6), s: rnd(8, 30), life: rnd(2, 3.6), t: 0, h: pick([190, 200, 210]) }); }
      },
      waves() {},
      snow(t, dt) {
        this.acc = (this.acc || 0) + dt;
        if (this.acc > .05) { this.acc = 0; add({ k: 'flake', x: rnd(0, W), y: -14, vx: rnd(-24, 10), vy: rnd(46, 110), rot: rnd(0, 6), vr: rnd(-2, 2), s: rnd(6, 15), life: rnd(3, 4.5), t: 0 }); }
      },
      ribbon(t, dt) {
        this.heads = this.heads || hues.slice(0, 3).map((h, i) => ({ h, ph: i * 2.1, pts: [] }));
        this.heads.forEach((hd, i) => {
          const x = cx() + Math.sin(t * 1.7 + hd.ph) * W * .3 + Math.sin(t * 3.1 + i) * 40;
          const y = cy() + Math.cos(t * 1.3 + hd.ph * 1.7) * H * .22;
          hd.pts.push({ x, y });
          if (hd.pts.length > 46) hd.pts.shift();
        });
      },
      leaves(t, dt) {
        this.acc = (this.acc || 0) + dt;
        if (this.acc > .06) { this.acc = 0; add({ k: 'leaf', x: rnd(0, W), y: -16, vx: rnd(-40, 20), vy: rnd(60, 130), rot: rnd(0, 6), vr: rnd(-3, 3), s: rnd(8, 18), life: rnd(2.6, 4), t: 0, h: pick([28, 40, 90, 140]) }); }
      },
      vine(t, dt) {
        this.acc = (this.acc || 0) + dt;
        if (this.acc > .3) {
          this.acc = 0;
          const left = Math.random() < .5;
          add({ k: 'pod', x: left ? rnd(0, W * .25) : rnd(W * .75, W), y: H - rnd(0, H * .3), s: rnd(7, 14), life: rnd(1.2, 2), t: 0, h: pick([355, 140, 48]) });
        }
      },
      fluff(t, dt) {
        this.acc = (this.acc || 0) + dt;
        if (this.acc > .25) { this.acc = 0; add({ k: 'fluff', x: rnd(W * .1, W * .9), y: H * .8, vx: rnd(-60, 60), vy: -rnd(120, 240), s: rnd(16, 34), life: rnd(1.6, 2.6), t: 0, h: pick([330, 28, 45, 275]) }); }
      },
      sun() {},
      rain(t, dt) {
        this.acc = (this.acc || 0) + dt;
        if (this.acc > .02) { this.acc = 0; add({ k: 'drop', x: rnd(0, W), y: -20, vy: rnd(420, 640), s: rnd(10, 22), life: 2, t: 0 }); }
      },
      swirl() {},
      spark(t, dt) {
        this.acc = (this.acc || 0) + dt;
        if (this.acc > .12) { this.acc = 0; add({ k: 'zap', x: rnd(W * .12, W * .88), y: rnd(H * .12, H * .7), s: rnd(18, 42), life: .34, t: 0, h: pick([48, 45, 190]) }); }
      },
      pop(t, dt) {
        this.acc = (this.acc || 0) + dt;
        if (this.acc > .09) { this.acc = 0; add({ k: 'conf', x: cx() + rnd(-60, 60), y: H * .7, vx: rnd(-160, 160), vy: -rnd(220, 420), rot: rnd(0, 6), vr: rnd(-6, 6), s: rnd(6, 12), life: rnd(1.2, 2), t: 0, h: hue() }); }
      },
    };

    const DUR = 4.2;
    let start = 0, last = 0, raf = 0;
    const state = { raf: 0, canvas, onResize, onDone: opts.onDone };
    live = state;

    function env(t) {
      if (t < .3) return t / .3;
      if (t > DUR - .9) return Math.max(0, (DUR - t) / .9);
      return 1;
    }

    function drawStatics(t, e) {
      const x = cx(), y = cy();
      if (M.has('sun')) {
        ctx.save(); ctx.translate(x, H * .16); ctx.rotate(t * .3);
        ctx.strokeStyle = `hsla(45,100%,70%,${.5 * e})`; ctx.lineWidth = 3;
        for (let i = 0; i < 12; i++) {
          ctx.rotate(Math.PI / 6);
          ctx.beginPath(); ctx.moveTo(70, 0); ctx.lineTo(70 + 26 + Math.sin(t * 3 + i) * 10, 0); ctx.stroke();
        }
        ctx.restore();
        ctx.drawImage(glow[0] || sprite(), x - 130, H * .16 - 130, 260, 260);
      }
      if (M.has('waves')) {
        for (let r = 0; r < 3; r++) {
          ctx.beginPath();
          const base = H * .82 + r * 26;
          for (let px = 0; px <= W; px += 14) {
            const py = base + Math.sin(px * .014 + t * (2 + r * .5) + r) * (12 - r * 3);
            px === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
          }
          ctx.strokeStyle = `hsla(${195 + r * 12},90%,${62 + r * 8}%,${(.55 - r * .12) * e})`;
          ctx.lineWidth = 4 - r; ctx.stroke();
        }
      }
      if (M.has('swirl')) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(-t * .8);
        ctx.strokeStyle = `hsla(180,80%,80%,${.35 * e})`; ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          for (let a = 0; a < Math.PI * 2.4; a += .12) {
            const rr = 40 + a * 46 + i * 14;
            const px = Math.cos(a + i * 2) * rr, py = Math.sin(a + i * 2) * rr * .6;
            a === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
      if (M.has('vine')) {
        ctx.strokeStyle = `hsla(140,70%,55%,${.6 * e})`; ctx.lineWidth = 3;
        [[0, H], [W, H]].forEach(([bx, by], i) => {
          ctx.beginPath(); ctx.moveTo(bx, by);
          const grow = Math.min(1, t / 1.6);
          ctx.bezierCurveTo(bx + (i ? -1 : 1) * W * .18 * grow, by - H * .3 * grow, bx + (i ? -1 : 1) * W * .1 * grow, by - H * .5 * grow, bx + (i ? -1 : 1) * W * .3 * grow, by - H * .62 * grow);
          ctx.stroke();
        });
      }
      if (M.has('ribbon')) {
        (systems.ribbon.heads || []).forEach(hd => {
          if (hd.pts.length < 2) return;
          for (let i = 1; i < hd.pts.length; i++) {
            const a = i / hd.pts.length;
            ctx.beginPath();
            ctx.moveTo(hd.pts[i - 1].x, hd.pts[i - 1].y);
            ctx.lineTo(hd.pts[i].x, hd.pts[i].y);
            ctx.strokeStyle = `hsla(${hd.h},90%,66%,${a * .8 * e})`;
            ctx.lineWidth = 2 + a * 10; ctx.lineCap = 'round'; ctx.stroke();
          }
        });
      }
      if (M.has('sigil')) {
        const R = Math.min(W, H) * .27 * (1 + Math.sin(t * 2.2) * .03);
        ctx.save(); ctx.translate(x, y);
        ctx.strokeStyle = `hsla(45,100%,72%,${.8 * e})`; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
        ctx.rotate(t * .6);
        ctx.strokeStyle = `hsla(45,100%,80%,${.55 * e})`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, 0, R * .82, 0, Math.PI * 1.5); ctx.stroke();
        for (let i = 0; i < 16; i++) {
          ctx.rotate(Math.PI / 8);
          ctx.beginPath(); ctx.moveTo(R * .9, 0); ctx.lineTo(R * (i % 2 ? 1.06 : 1.12), 0); ctx.stroke();
        }
        ctx.restore();
      }
    }

    function step(p, dt, t) {
      p.t += dt;
      switch (p.k) {
        case 'glow': p.vy += 60 * dt; p.vx *= (1 - .6 * dt); p.x += p.vx * dt; p.y += p.vy * dt; break;
        case 'tw': break;
        case 'streak': p.x += p.vx * dt; p.y += p.vy * dt; break;
        case 'rune': p.y += p.vy * dt; p.x += Math.sin(t * 2 + p.wob) * 22 * dt; break;
        case 'bub': p.y += p.vy * dt; p.x += Math.sin(t * 2.4 + p.wob) * 30 * dt; break;
        case 'flake': p.x += p.vx * dt + Math.sin(t + p.rot) * 18 * dt; p.y += p.vy * dt; p.rot += p.vr * dt; break;
        case 'leaf': p.x += p.vx * dt + Math.sin(t * 2 + p.rot) * 40 * dt; p.y += p.vy * dt; p.rot += p.vr * dt; break;
        case 'fluff': p.vy += 300 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y > H * .82 && p.vy > 0) p.vy *= -.62; break;
        case 'drop': p.y += p.vy * dt; break;
        case 'conf': p.vy += 420 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; break;
        case 'pod': case 'zap': break;
      }
    }

    function draw(p, e, t) {
      const a = Math.max(0, 1 - p.t / p.life) * e;
      if (a <= 0) return;
      switch (p.k) {
        case 'glow': {
          const s = p.s * (1 + p.t * .5) * (0.8 + .2 * Math.sin(p.t * p.tw));
          ctx.globalAlpha = a; ctx.drawImage(p.sp, p.x - s / 2, p.y - s / 2, s, s);
          ctx.fillStyle = `hsla(${p.h},100%,94%,${a})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, s * .1), 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
          break;
        }
        case 'tw': {
          const s = p.s * (0.6 + .4 * Math.sin(p.t * p.tw));
          ctx.globalAlpha = a; ctx.drawImage(p.sp, p.x - s / 2, p.y - s / 2, s, s); ctx.globalAlpha = 1;
          break;
        }
        case 'streak': {
          ctx.strokeStyle = `hsla(${p.h},100%,80%,${a})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * .12, p.y - p.vy * .12); ctx.stroke();
          break;
        }
        case 'rune': {
          ctx.globalAlpha = a * .35;
          ctx.drawImage(sprite(), p.x - p.s * 1.3, p.y - p.s * 1.3, p.s * 2.6, p.s * 2.6);
          ctx.globalAlpha = 1;
          ctx.font = `800 ${p.s}px ui-rounded, "Segoe UI", system-ui, sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = `hsla(${p.h},100%,97%,${a})`;
          ctx.fillText(p.w, p.x, p.y);
          break;
        }
        case 'bub': {
          ctx.strokeStyle = `hsla(${p.h},90%,78%,${a * .9})`; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.s / 2, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.arc(p.x - p.s * .16, p.y - p.s * .16, p.s * .12, 0, Math.PI * 2);
          ctx.fillStyle = `hsla(${p.h},100%,92%,${a * .8})`; ctx.fill();
          break;
        }
        case 'flake': {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.strokeStyle = `hsla(190,100%,92%,${a})`; ctx.lineWidth = 1.4;
          for (let i = 0; i < 6; i++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(p.s, 0); ctx.stroke(); }
          ctx.restore();
          break;
        }
        case 'leaf': {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = `hsla(${p.h},75%,58%,${a})`;
          ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * .45, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
          break;
        }
        case 'fluff': {
          ctx.globalAlpha = a * .95;
          ctx.fillStyle = `hsla(${p.h},80%,80%,1)`;
          const sq = p.vy > 0 ? 1.12 : .92;
          ctx.beginPath(); ctx.ellipse(p.x, p.y, p.s * .6 * sq, p.s * .5 / sq, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = `hsla(${p.h},90%,94%,.9)`;
          ctx.beginPath(); ctx.ellipse(p.x - p.s * .16, p.y - p.s * .18, p.s * .2, p.s * .14, 0, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
          break;
        }
        case 'drop': {
          ctx.strokeStyle = `hsla(205,95%,75%,${a * .8})`; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 2, p.y - p.s); ctx.stroke();
          break;
        }
        case 'conf': {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = `hsla(${p.h},95%,66%,${a})`;
          ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
          ctx.restore();
          break;
        }
        case 'pod': {
          const s = p.s * Math.min(1, p.t * 4);
          ctx.globalAlpha = a; ctx.drawImage(sprite(), p.x - s * 2, p.y - s * 2, s * 4, s * 4);
          ctx.fillStyle = `hsla(${p.h},90%,60%,${a})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, s * .5, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
          break;
        }
        case 'zap': {
          ctx.strokeStyle = `hsla(${p.h},100%,85%,${a})`; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(p.x - p.s / 2, p.y);
          ctx.lineTo(p.x - p.s * .1, p.y - p.s * .28);
          ctx.lineTo(p.x + p.s * .08, p.y + p.s * .1);
          ctx.lineTo(p.x + p.s / 2, p.y - p.s * .2);
          ctx.stroke();
          break;
        }
      }
    }

    function frame(ts) {
      if (!live || live !== state) return;
      if (!start) { start = ts; last = ts; }
      const t = (ts - start) / 1000;
      const dt = Math.min(.05, (ts - last) / 1000);
      last = ts;
      const e = env(t);
      ctx.clearRect(0, 0, W, H);
      const veil = ctx.createRadialGradient(cx(), cy(), 0, cx(), cy(), Math.max(W, H) * .75);
      veil.addColorStop(0, `rgba(38,20,70,${.34 * e})`);
      veil.addColorStop(1, `rgba(12,6,28,${.72 * e})`);
      ctx.fillStyle = veil; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      M.forEach(m => { const s = systems[m]; if (s) s.call(s, t, dt); });
      drawStatics(t, e);
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i];
        step(p, dt, t);
        if (p.t >= p.life || p.y > H + 60) { P.splice(i, 1); continue; }
        draw(p, e, t);
      }
      ctx.globalCompositeOperation = 'source-over';
      if (t >= DUR) { stop(); return; }
      state.raf = requestAnimationFrame(frame);
    }

    if (reduced()) {
      const e = 1, t = 1.2;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(12,6,28,.6)'; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      spawnBurst(90, cx(), cy(), 200);
      P.forEach(p => { p.t = .4; draw(p, e, t); });
      drawStatics(t, e);
      ctx.globalCompositeOperation = 'source-over';
      setTimeout(stop, 1100);
      state.raf = requestAnimationFrame(() => {});
      return;
    }
    state.raf = requestAnimationFrame(frame);
  }

  window.SpellFX = { recipeFor, cast, stop, COLOR_HUES, MOTIF_WORDS };
})();