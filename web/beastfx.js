/* ============================================================
   CoCo Orange · 神兽施法特效
   五只神兽各一套招式动画，主角一律是当前阶段的成长图（不是程序建模）：
   朱雀喷火 / 青龙俯冲万木 / 白虎扑击刃风 / 玄武砸海波澜 / 麒麟踏地晶涌。
   统一节拍：入场动作 → 蓄力环 → 起手震动+贴地冲击环 → 元素法术 → 收势离场。
   单 rAF 驱动的全屏 canvas 覆盖层，播完自动移除；尊重 prefers-reduced-motion。
   ============================================================ */
(() => {
  'use strict';

  const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  /* 每次施法的形态要稳定（不能每帧重掷），用带种子的伪随机 */
  function prng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  const SPELLS = {
    azure: { name: '青龙 · 万木生长', ms: 4800 },
    vermilion: { name: '朱雀 · 焚天喷火', ms: 5200 },
    tiger: { name: '白虎 · 庚金刃风', ms: 4400 },
    tortoise: { name: '玄武 · 镇海波澜', ms: 4800 },
    qilin: { name: '麒麟 · 厚土晶涌', ms: 4600 },
  };

  /* 魔法等级与种类的演出加成：只作用在元素法术层，神兽本尊保持识别色。
     五只神兽的粒子循环有二十多处，逐个改不现实，所以统一从外层放大/加密/加久/加震。 */
  const LEVEL_POWER = [
    { span: 1.00, emit: 1.00, extra: 0, shake: 1.00, long: 1.00 },
    { span: 1.08, emit: 1.30, extra: 1, shake: 1.30, long: 1.06 },
    { span: 1.17, emit: 1.60, extra: 2, shake: 1.60, long: 1.12 },
    { span: 1.28, emit: 2.00, extra: 3, shake: 1.95, long: 1.20 },
  ];
  let pw = LEVEL_POWER[0];
  const powerOf = level => LEVEL_POWER[clamp((level | 0) - 1, 0, LEVEL_POWER.length - 1)];

  /* 强度曲线：快起、稳燃、慢收 */
  const burn = t => (t < 0.14 ? t / 0.14 : t > 0.72 ? clamp((1 - t) / 0.28, 0, 1) : 1);
  const ss = x => x * x * (3 - 2 * x);
  const eOut = x => 1 - (1 - x) ** 3;
  const eIn = x => x * x;

  /* ============================================================
     舞台：特效全部工作在屏幕坐标（CSS px），ctx 已由 cast() 按 dpr 缩放；
     makeStage 只提供视口尺寸与「每帧衰减的镜头震动」，落点爆燃、踏地才有重量。
     ============================================================ */
  function makeStage(box, anchor) {
    const st = { W: box.w, H: box.h, ax: anchor.x, ay: anchor.y, sx: 0, sy: 0, shake: 0 };
    st.hit = () => { st.shake = Math.max(st.shake, 1); };
    st.tickShake = dt => { st.shake = Math.max(0, st.shake - dt / 420); };
    return st;
  }
  function applyShake(st, clock) {
    const a = st.shake * st.shake * 13;
    st.sx = Math.sin(clock * 61) * a;
    st.sy = Math.cos(clock * 47) * a;
  }
  /* 径向光晕：stops = [[位置, 'rgba(r,g,b,$)', 强度], ...]，$ 位写入 强度×al */
  function aura(ctx, x, y, r, stops, al) {
    const rad = Math.max(1, r);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1].replace('$', (stops[i][2] * al).toFixed(3)));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.2832); ctx.fill();
  }

  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  /* 二次贝塞尔与切线：入场走屏幕弧线，切线直接当作神兽的朝向 */
  const bez2 = (a, b, c, q) => {
    const u = (1 - q) * (1 - q), v = 2 * (1 - q) * q, w = q * q;
    return [a[0] * u + b[0] * v + c[0] * w, a[1] * u + b[1] * v + c[1] * w];
  };
  const bezT = (a, b, c, q) => [2 * (1 - q) * (b[0] - a[0]) + 2 * q * (c[0] - b[0]), 2 * (1 - q) * (b[1] - a[1]) + 2 * q * (c[1] - b[1])];

  /* 神兽本尊：羽化后的成长图。原图一律朝左，flip 负责把主体掰向运动方向；
     flip 之后 rot 仍按「屏幕视觉角」给，所以两种朝向可以共用同一套动作参数。 */
  function drawSprite(ctx, sp, x, y, rot, s, al, flip) {
    if (!sp.ready || !sp.mask || s <= 0) return;
    ctx.save();
    ctx.globalAlpha = clamp(al, 0, 1);
    ctx.translate(x, y);
    if (flip) { ctx.scale(-1, 1); ctx.rotate(-(rot || 0)); } else ctx.rotate(rot || 0);
    ctx.drawImage(sp.mask, -s / 2, -s / 2, s, s);
    ctx.restore();
  }

  /* ---------------- 朱雀 · 2D 喷火 ----------------
     当前阶段的成长图就是主角：弧线从远处飞入 → 悬停长鸣（金环声波）→ 对准召唤目标喷火
     （粒子火焰：白热核心→橙黄→暗红色温分层，落点舔火与升烟、噪声冲击波、镜头震动）→ 拉升离场。
     初生就放初生的火，凤凰就放凤凰的火。 */
  const GROWTH = new Map();
  function growthSprite(id, stage) {
    const key = id + '-' + stage;
    let s = GROWTH.get(key);
    if (s) return s;
    s = { ready: false, mask: null };
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      /* 径向羽化遮罩：方图直铺会露出奶油底边角，羽化后只剩柔光晕 */
      g.globalCompositeOperation = 'destination-in';
      const r = Math.max(c.width, c.height) / 2;
      const grd = g.createRadialGradient(c.width / 2, c.height / 2, r * 0.55, c.width / 2, c.height / 2, r * 0.99);
      grd.addColorStop(0, 'rgba(0,0,0,1)');
      grd.addColorStop(0.7, 'rgba(0,0,0,0.9)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, c.width, c.height);
      s.mask = c; s.ready = true;
    };
    img.src = 'assets/pets/' + key + '.jpg';
    GROWTH.set(key, s);
    return s;
  }

  /* 火焰粒子贴图：白热→橙→暗红→烟 四档色温，径向衰减预烘焙，避免每帧现造渐变 */
  const BLOBS = new Map();
  function flameBlob(kind) {
    let c = BLOBS.get(kind);
    if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    const P = {
      core: [[0, 'rgba(255,255,244,1)'], [0.3, 'rgba(255,238,178,0.95)'], [0.7, 'rgba(255,190,90,0.45)'], [1, 'rgba(255,160,60,0)']],
      mid: [[0, 'rgba(255,198,98,0.95)'], [0.4, 'rgba(255,128,34,0.72)'], [1, 'rgba(255,84,14,0)']],
      edge: [[0, 'rgba(255,118,38,0.75)'], [0.5, 'rgba(226,58,10,0.42)'], [1, 'rgba(150,22,2,0)']],
      smoke: [[0, 'rgba(116,98,86,0.34)'], [0.6, 'rgba(102,86,76,0.17)'], [1, 'rgba(88,74,66,0)']],
    }[kind];
    for (const [o, col] of P) grd.addColorStop(o, col);
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    BLOBS.set(kind, c);
    return c;
  }

  function vermilionFx(anchor, box, stage) {
    let st = null, clock = 0, lastT = 0;
    const R = prng(20261215);
    const spark = Array.from({ length: 46 }, () => ({ a: R() * 6.2832, v: 0.4 + R(), r: R(), sz: 2 + R() * 4 }));
    const PH = clamp(Math.round(stage || 0), 0, 4);
    /* 和白虎那四只一样：施法时借一级形态出场，蛋不会喷火 */
    const sprite = growthSprite('vermilion', Math.max(1, PH));
    const T = { fly: 0.32, cry: 0.46, breath: 0.82 };
    const trail = [];
    const parts = []; let emitJ = 0, emitL = 0;
    let bx = 0, by = 0, dx = 0, dy = 0, px = 0, py = 0;
    const qbez = (a, b, c, q) => (1 - q) * (1 - q) * a + 2 * (1 - q) * q * b + q * q * c;

    return {
      draw(ctx, t, dt, box2) {
        if (!st || st.W !== box2.w || st.H !== box2.h) st = makeStage(box2, anchor);
        clock += dt / 1000;
        st.tickShake(dt); applyShake(st, clock);
        const shx = st.sx, shy = st.sy;
        const fade = t > 0.94 ? clamp((1 - t) / 0.06, 0, 1) : 1;
        const tx = anchor.x + shx, ty = anchor.y + shy;
        const hx = anchor.x + st.W * 0.05 + shx, hy = anchor.y - st.H * 0.30 + shy;
        const sc = Math.min(st.W, st.H) * 0.4;
        const breathOn = t >= T.cry && t < T.breath;
        if (breathOn && lastT < T.cry) st.hit();
        lastT = t;
        const bq = clamp((t - T.cry) / (T.breath - T.cry), 0, 1);
        const eIn = breathOn ? clamp(bq / 0.14, 0, 1) * clamp((1 - bq) / 0.2, 0, 1) : 0;

        /* ---- 位置/缩放/朝向：飞入沿切线压坡度，喷火段喙尖对准落点 ---- */
        let cx, cy, scl, rot, al = fade;
        if (t < T.fly) {
          const q = eOut(t / T.fly);
          cx = qbez(st.W * 1.18, st.W * 0.86, hx, q);
          cy = qbez(-st.H * 0.26, st.H * 0.12, hy, q);
          const gx = 2 * (1 - q) * (st.W * 0.86 - st.W * 1.18) + 2 * q * (hx - st.W * 0.86);
          const gy = 2 * (1 - q) * (st.H * 0.12 + st.H * 0.26) + 2 * q * (hy - st.H * 0.12);
          rot = clamp(Math.atan2(gy, gx) - Math.PI, -0.5, 0.5);
          scl = 0.34 + 0.66 * q;
          trail.push([cx, cy]);
          if (trail.length > 24) trail.shift();
        } else if (t < T.breath) {
          cx = hx; cy = hy + Math.sin(clock * 2.4) * sc * 0.03;
          const cq = t < T.cry ? (t - T.fly) / (T.cry - T.fly) : 0;
          rot = breathOn ? clamp(Math.atan2(ty - cy, tx - cx) - Math.PI, -0.62, 0.62) : 0;
          scl = 1 + 0.06 * Math.sin(Math.PI * clamp(cq / 0.6, 0, 1));
        } else {
          const q = ss((t - T.breath) / (1 - T.breath));
          cx = hx - st.W * 0.62 * q; cy = hy - st.H * 0.5 * q * q;
          rot = -0.4 * q;
          scl = 1 - 0.2 * q; al = fade * (1 - q);
        }

        ctx.globalCompositeOperation = 'lighter';
        /* 飞入的火烬尾迹 */
        if (trail.length > 1 && t < T.cry) {
          const tf = 1 - clamp((t - T.fly) / (T.cry - T.fly), 0, 1);
          for (let i = 0; i < trail.length; i++) {
            const q = i / trail.length;
            ctx.globalAlpha = q * 0.4 * tf * fade;
            ctx.fillStyle = `rgba(255,${160 + Math.floor(q * 60)},70,0.9)`;
            ctx.beginPath(); ctx.arc(trail[i][0], trail[i][1], (1 - q) * sc * 0.06 + 2, 0, 6.2832); ctx.fill();
          }
        }
        /* 光环：喷火时最盛 */
        aura(ctx, cx, cy, sc * (1.0 + 0.3 * eIn), [[0, 'rgba(255,244,214,$)', 0.3], [0.5, 'rgba(255,166,84,$)', 0.11], [1, 'rgba(255,120,40,0)', 0]], fade * (t < T.fly ? 0.5 : 0.8));
        /* 长鸣声波：三圈错开的金环 */
        for (let k = 0; k < 3; k++) {
          const q = (t - T.fly - 0.045 * k) / 0.13;
          if (q <= 0 || q >= 1 || t >= T.cry) continue;
          ctx.globalAlpha = (1 - q) * 0.8 * fade;
          ctx.strokeStyle = 'rgba(255,226,150,0.9)';
          ctx.lineWidth = 5 * (1 - q) + 1;
          ctx.beginPath(); ctx.arc(cx, cy, sc * (0.42 + 0.95 * ss(q)), 0, 6.2832); ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
        /* 神兽本尊：羽化过的当前阶段成长图，带坡度旋转 */
        if (sprite.ready && sprite.mask) {
          ctx.save();
          ctx.globalAlpha = al;
          ctx.translate(cx, cy);
          ctx.rotate(rot);
          const s2 = sc * scl;
          ctx.drawImage(sprite.mask, -s2 / 2, -s2 / 2, s2, s2);
          ctx.restore();
        }

        /* 元素层换色：同一套朱雀喷火动画，靠色相旋转变成另一种魔法；神兽本尊已经画完了，不受影响 */
        if (pw.hue) ctx.filter = `hue-rotate(${pw.hue}deg)`;
        if (breathOn) {
          /* 喙尖作为喷火原点 */
          const lx = -0.24 * sc * scl, ly = -0.04 * sc * scl;
          bx = cx + lx * Math.cos(rot) - ly * Math.sin(rot);
          by = cy + lx * Math.sin(rot) + ly * Math.cos(rot);
          dx = tx - bx; dy = ty - by;
          const L = Math.hypot(dx, dy) || 1;
          px = -dy / L; py = dx / L;
          /* 连续喷吐：粒子沿喷轴飞行并烧尽，色温随射程由白热转暗红 */
          emitJ += dt * 240 * eIn * pw.emit;
          while (emitJ >= 1 && parts.length < 420) {
            emitJ -= 1;
            parts.push({ m: 0, b: clock, v: 2.7 + R() * 1.3, ph: R() * 6.2832, amp: 0.35 + R() * 1.1, s0: sc * (0.02 + R() * 0.024), s1: sc * (0.06 + R() * 0.07), a: 0.22 + R() * 0.2, ttl: 0 });
          }
          /* 落点舔火与升烟 */
          if (eIn > 0.25) {
            emitL += dt * 70 * eIn * pw.emit;
            while (emitL >= 1 && parts.length < 520) {
              emitL -= 1;
              parts.push({ m: R() < 0.22 ? 2 : 1, b: clock, x: tx + (R() - 0.5) * sc * 0.34, y: ty + (R() - 0.5) * sc * 0.08, vx: (R() - 0.5) * sc * 0.55, vy: -sc * (0.25 + R() * 0.5), ph: R() * 6.2832, s0: sc * (0.03 + R() * 0.03), s1: sc * (0.08 + R() * 0.08), a: 0.25 + R() * 0.2, ttl: 0.35 + R() * 0.3 });
            }
          }
          /* 两条细湍流火帘托住喷流主体，粒子负责表面纹理 */
          const jet = (k, wMul, stops) => {
            const N = 22;
            const wAt = s => sc * (0.012 + 0.05 * Math.sin(Math.PI * Math.min(1, s * 1.15))) * (1 + 0.3 * Math.sin(s * 12.7 + clock * 12 + k * 2.4)) * wMul * eIn;
            const offAt = s => (Math.sin(s * 9.1 + clock * 10.4 + k * 2.4) * 0.6 + Math.sin(s * 19.3 - clock * 6.2 + k) * 0.4) * sc * 0.045 * s;
            ctx.beginPath();
            for (let i = 0; i <= N; i++) {
              const s = i / N, w = wAt(s), off = offAt(s);
              const X = bx + dx * s + px * (off + w), Y = by + dy * s + py * (off + w);
              if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
            }
            for (let i = N; i >= 0; i--) {
              const s = i / N, off = offAt(s);
              ctx.lineTo(bx + dx * s + px * (off - wAt(s)), by + dy * s + py * (off - wAt(s)));
            }
            ctx.closePath();
            const g = ctx.createLinearGradient(bx, by, tx, ty);
            g.addColorStop(0, stops[0]); g.addColorStop(0.55, stops[1]); g.addColorStop(1, stops[2]);
            ctx.fillStyle = g; ctx.fill();
          };
          /* 火帘主体用正常混合：浅色页面上 additive 会把橙火洗成白雾，正常混合才保得住火焰饱和度 */
          ctx.globalCompositeOperation = 'source-over';
          jet(0, 1, [`rgba(226,72,12,${0.5 * eIn * al})`, `rgba(255,104,22,${0.42 * eIn * al})`, 'rgba(255,70,10,0)']);
          jet(1, 0.7, [`rgba(255,140,40,${0.5 * eIn * al})`, `rgba(255,120,30,${0.4 * eIn * al})`, 'rgba(255,90,16,0)']);
          jet(2, 0.24, [`rgba(255,214,120,${0.62 * eIn * al})`, `rgba(255,178,70,${0.5 * eIn * al})`, 'rgba(255,140,40,0)']);
        }
        /* 粒子层：火体正常混合保饱和，白热核心与火星才用 additive；喷火结束后余烬继续烧尽 */
        if (parts.length) {
          for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            const age = clock - p.b;
            if (p.m === 0) {
              const s = age * p.v;
              if (s > 1.25) { parts.splice(i, 1); continue; }
              const off = (Math.sin(s * 8.3 + clock * 9.5 + p.ph) * 0.55 + Math.sin(s * 17.7 - clock * 6.3 + p.ph * 2.1) * 0.3 + Math.sin(s * 29.3 + clock * 13.7 + p.ph * 3.1) * 0.15) * p.amp * sc * 0.065 * (0.2 + s);
              const x = bx + dx * s + px * off;
              const y = by + dy * s + py * off + s * s * sc * 0.015;
              const r = (p.s0 + (p.s1 - p.s0) * ss(Math.min(1, s))) * (s > 1 ? Math.max(0, 1 - (s - 1) / 0.25) : 1);
              if (r <= 0) continue;
              const spk = s < 0.2 ? 'core' : s < 0.55 ? 'mid' : 'edge';
              ctx.globalCompositeOperation = spk === 'core' ? 'lighter' : 'source-over';
              ctx.globalAlpha = p.a * clamp(s / 0.08, 0, 1) * (1 - ss((s - 0.35) / 0.5)) * al;
              const jang = Math.atan2(dy, dx);
              ctx.save(); ctx.translate(x, y); ctx.rotate(jang); ctx.scale(1.7, 0.75);
              ctx.drawImage(flameBlob(spk), -r, -r, r * 2, r * 2);
              ctx.restore();
            } else if (p.m === 1) {
              if (age > p.ttl) { parts.splice(i, 1); continue; }
              const q = age / p.ttl;
              const x = p.x + p.vx * age + Math.sin(clock * 11 + p.ph) * sc * 0.03;
              const y = p.y + p.vy * age + age * age * sc * 0.55;
              const r = p.s0 + (p.s1 - p.s0) * ss(q);
              ctx.globalCompositeOperation = 'lighter';
              ctx.globalAlpha = p.a * (1 - q) * (1 - q) * al;
              const lang = Math.atan2(p.vy + 1.1 * sc * age, p.vx);
              ctx.save(); ctx.translate(x, y); ctx.rotate(lang); ctx.scale(1.9, 0.7);
              ctx.drawImage(flameBlob(q < 0.35 ? 'mid' : 'edge'), -r, -r, r * 2, r * 2);
              ctx.restore();
            }
          }
        }
        if (breathOn) {
          /* 落点爆燃：横向光团＋噪声边缘冲击波＋闪烁火星＋高温闪，additive 光叠在火体之上 */
          ctx.globalCompositeOperation = 'lighter';
          ctx.save(); ctx.translate(tx, ty); ctx.scale(1, 0.45);
          aura(ctx, 0, 0, sc * (0.26 + 0.45 * eIn), [[0, 'rgba(255,250,220,$)', 0.45], [0.45, 'rgba(255,150,50,$)', 0.22], [1, 'rgba(255,80,20,0)', 0]], eIn * al);
          ctx.restore();
          for (let k = 0; k < 2; k++) {
            const rq = (bq * 2.2 + k * 0.5) % 1;
            const R0 = sc * (0.18 + 1.35 * ss(rq));
            ctx.globalAlpha = (1 - rq) * 0.55 * eIn * al;
            ctx.strokeStyle = 'rgba(255,206,120,0.9)';
            ctx.lineWidth = 5 * (1 - rq) + 1;
            ctx.beginPath();
            for (let i = 0; i <= 40; i++) {
              const a = (i / 40) * 6.2832;
              const rr = R0 * (1 + 0.13 * Math.sin(a * 3 + clock * 5 + k * 2) + 0.07 * Math.sin(a * 7 - clock * 3.7));
              const X = tx + Math.cos(a) * rr, Y = ty + 6 + Math.sin(a) * rr * 0.34;
              i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
            }
            ctx.closePath(); ctx.stroke();
          }
          for (const p of spark) {
            const d = sc * (0.1 + 0.9 * ss(bq) * p.v);
            const x = tx + Math.cos(p.a) * d, y = ty + Math.sin(p.a) * d * 0.7 - bq * sc * 0.3;
            const r = p.sz * (1 - bq * 0.4) * 1.6;
            ctx.globalAlpha = (1 - bq) * 0.6 * eIn * al * (0.6 + 0.4 * Math.sin(clock * 26 + p.a * 9));
            ctx.drawImage(flameBlob('core'), x - r, y - r, r * 2, r * 2);
          }
          /* 起喷瞬间的全屏高温闪 */
          const fl = clamp(1 - bq / 0.12, 0, 1) * 0.1;
          if (fl > 0) { ctx.globalAlpha = 1; ctx.fillStyle = `rgba(255,214,150,${fl})`; ctx.fillRect(0, 0, st.W, st.H); }
        }
        /* 升烟盖在火体之上，正常混合 */
        ctx.globalCompositeOperation = 'source-over';
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i];
          if (p.m !== 2) continue;
          const age = clock - p.b;
          if (age > p.ttl) { parts.splice(i, 1); continue; }
          const q = age / p.ttl;
          const r = (p.s0 + (p.s1 - p.s0) * ss(q)) * (1 + 1.6 * q);
          const x = p.x + p.vx * age * 0.35 + Math.sin(clock * 1.7 + p.ph) * sc * 0.06 * q;
          const y = p.y + p.vy * age * 0.5;
          ctx.globalAlpha = (1 - q) * (1 - q) * 0.18 * al;
          ctx.drawImage(flameBlob('smoke'), x - r, y - r, r * 2, r * 2);
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.filter = 'none';
      },
    };
  }

  /* ---------------- 青龙 · 万木生长 ----------------
     世界树爆发：落点炸根 → 主茎拔地（分段变宽 + 暗边/茎身/高光三层描边）→
     叶对自下而上展开 → 鞭梢卷须旋出 → 藤尖开花 → 孢子花瓣升腾。
     茎顶压在神兽脚下，读得出「神兽从炸开的林子里升起」而不是几根面条穿过画面。 */
  function azureFx(anchor, box) {
    const gy = anchor.y + box.h * 0.02;
    const stalks = [];
    for (let i = 0; i < 8; i++) {
      const R = prng(9137 + i * 91);
      stalks.push({
        h: box.h * (0.19 + R() * 0.2), lean: (i - 3.5) * box.w * 0.03 + (R() - 0.5) * box.w * 0.018,
        curl: (R() - 0.5) * 2.6, delay: Math.abs(i - 3.5) * 0.024 + R() * 0.05,
        w0: 10 + R() * 9, hue: 88 + R() * 52, phase: R() * 6.28, sway: 0.5 + R() * 0.8,
        flower: R() > 0.48, petals: 5 + ((R() * 2) | 0), petalHue: 320 + R() * 40,
        leaves: Array.from({ length: 10 }, (_, k) => ({
          at: 0.13 + k * 0.082 + R() * 0.026, side: k % 2 ? 1 : -1,
          size: 16 + R() * 18, tilt: (R() - 0.5) * 0.85,
        })).filter(L => L.at < 0.94),
      });
    }
    const tendrils = [];
    for (let i = 0; i < 11; i++) {
      const R = prng(5113 + i * 37);
      tendrils.push({ dir: i % 2 ? 1 : -1, len: box.w * (0.055 + R() * 0.12), delay: 0.06 + R() * 0.32, hue: 92 + R() * 46, w: 2.6 + R() * 3.4 });
    }
    const bits = [];
    for (let i = 0; i < 30; i++) {
      const R = prng(3301 + i * 17);
      bits.push({ a: -Math.PI / 2 + (R() - 0.5) * 2.6, v: 0.3 + R() * 0.9, sz: 3 + R() * 8, leaf: R() > 0.45, hue: R() > 0.45 ? 88 + R() * 54 : 26 + R() * 16, spin: (R() - 0.5) * 11, delay: R() * 0.12 });
    }
    const spore = []; let acc = 0;
    const N = 18;
    const sp = (v, u, t) => ({
      x: anchor.x + v.lean * u + Math.sin(u * 2.6 + v.curl) * v.h * 0.11 * u
        + Math.sin(t * 2.1 * v.sway + v.phase + u * 3.2) * v.h * 0.035 * u * u,
      y: gy - v.h * u,
    });
    const leafAt = (ctx, x, y, ang, sz, hue, al) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(sz * 0.52, -sz * 0.5, sz * 1.42, -sz * 0.06);
      ctx.quadraticCurveTo(sz * 0.52, sz * 0.5, 0, 0);
      const lg = ctx.createLinearGradient(0, 0, sz * 1.4, 0);
      lg.addColorStop(0, `hsla(${hue - 12},62%,28%,${0.95 * al})`);
      lg.addColorStop(0.55, `hsla(${hue},64%,44%,${0.95 * al})`);
      lg.addColorStop(1, `hsla(${hue + 16},72%,62%,${0.92 * al})`);
      ctx.fillStyle = lg; ctx.fill();
      ctx.strokeStyle = `hsla(${hue + 26},88%,84%,${0.5 * al})`;
      ctx.lineWidth = Math.max(0.8, sz * 0.06);
      ctx.beginPath(); ctx.moveTo(sz * 0.08, 0); ctx.lineTo(sz * 1.3, -sz * 0.04); ctx.stroke();
      ctx.restore();
    };
    return {
      draw(ctx, t, dt, box) {
        const k = burn(t);
        if (k <= 0) return;
        /* 落点绿地平光 */
        ctx.globalCompositeOperation = 'lighter';
        ctx.save(); ctx.translate(anchor.x, gy); ctx.scale(1, 0.3);
        aura(ctx, 0, 0, box.w * (0.16 + 0.24 * clamp(t / 0.28, 0, 1)), [[0, 'rgba(196,255,204,$)', 0.36], [0.5, 'rgba(64,196,116,$)', 0.15], [1, 'rgba(20,120,70,0)', 0]], k);
        ctx.restore();
        /* 炸起的土块与碎叶 */
        for (const b of bits) {
          const q = (t - b.delay) / 0.62;
          if (q <= 0 || q > 1) continue;
          const d = b.v * box.h * 0.2;
          const x = anchor.x + Math.cos(b.a) * d * q * 1.5;
          const y = gy + Math.sin(b.a) * d * q * 0.7 + box.h * 0.5 * q * q;
          if (y > gy + 6) continue;
          ctx.globalCompositeOperation = 'source-over';
          ctx.save(); ctx.translate(x, y); ctx.rotate(b.spin * q);
          ctx.globalAlpha = (1 - q) * k;
          if (b.leaf) { leafAt(ctx, 0, 0, 0, b.sz * 0.9, b.hue, 1); }
          else { ctx.fillStyle = `hsl(${b.hue},38%,30%)`; ctx.fillRect(-b.sz / 2, -b.sz / 2, b.sz, b.sz * 0.72); }
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        /* 主茎：暗边 → 茎身 → 高光，三层圆帽分段描边才有木质厚度。
           必须显式切回 source-over：上面 aura 包在 save/restore 里，混合模式会跟着被还原成 lighter，
           浅色底上 additive 会把绿茎叠成一根发白的黄柱子。 */
        ctx.globalCompositeOperation = 'source-over';
        for (const v of stalks) {
          const grow = clamp((t - v.delay) / (0.48 * (1 - v.delay)), 0, 1);
          if (grow <= 0) continue;
          const e = ss(grow);
          const pts = [];
          for (let i = 0; i <= N; i++) pts.push(sp(v, (i / N) * e, t));
          const pass = (mul, style) => {
            ctx.strokeStyle = style; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            for (let i = 1; i < pts.length; i++) {
              const u = i / N;
              /* 梢部再收一刀，生长中的尖端才是尖的而不是被切齐 */
              const near = Math.min(1, (e * N - i) / 2.2);
              ctx.lineWidth = Math.max(0.7, v.w0 * (1 - u * 0.78) * (0.3 + 0.7 * near) * mul);
              ctx.beginPath();
              ctx.moveTo(pts[i - 1].x, pts[i - 1].y); ctx.lineTo(pts[i].x, pts[i].y);
              ctx.stroke();
            }
          };
          pass(2.0, `hsla(${v.hue - 26},60%,15%,${0.92 * k})`);
          pass(1.0, `hsla(${v.hue},56%,37%,${0.96 * k})`);
          pass(0.34, `hsla(${v.hue + 24},74%,72%,${0.55 * k})`);
          /* 叶对：藤长到位才展开，逐片弹开 */
          for (const L of v.leaves) {
            if (L.at > e) continue;
            const pop = clamp((e - L.at) / 0.11, 0, 1);
            const p = sp(v, L.at, t), p2 = sp(v, Math.min(e, L.at + 0.06), t);
            const tang = Math.atan2(p2.y - p.y, p2.x - p.x);
            const sz = L.size * (0.3 + 0.7 * pop) * (1 + Math.sin(t * 6 + L.at * 9) * 0.05);
            leafAt(ctx, p.x, p.y, tang - L.side * (1.05 + L.tilt) - Math.sin(t * 1.8 + L.at * 5) * 0.09, sz * L.side, v.hue + 8, 0.95 * k);
          }
          /* 藤尖：先卷成 fiddlehead，再开花 */
          const tip = pts[pts.length - 1];
          if (e > 0.62) {
            const cq = clamp((e - 0.62) / 0.3, 0, 1);
            ctx.beginPath();
            for (let i = 0; i <= 16; i++) {
              const u = i / 16, a = u * 5.2 * cq + v.curl;
              const rr = v.w0 * (1.5 - 1.1 * u) * cq;
              const X = tip.x + Math.cos(a) * rr, Y = tip.y - Math.abs(Math.sin(a)) * rr * 0.7 - rr * 0.4;
              i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
            }
            ctx.strokeStyle = `hsla(${v.hue + 14},70%,58%,${0.9 * k * cq})`;
            ctx.lineWidth = Math.max(1, v.w0 * 0.42 * cq); ctx.lineCap = 'round'; ctx.stroke();
            if (v.flower && e > 0.9) {
              const fq = clamp((e - 0.9) / 0.1, 0, 1);
              ctx.save(); ctx.translate(tip.x, tip.y - v.w0 * 0.9);
              for (let i = 0; i < v.petals; i++) {
                const a = (i / v.petals) * 6.2832 + t * 0.6;
                ctx.beginPath();
                ctx.ellipse(Math.cos(a) * v.w0 * 0.9 * fq, Math.sin(a) * v.w0 * 0.9 * fq, v.w0 * 1.15 * fq, v.w0 * 0.5 * fq, a, 0, 6.2832);
                ctx.fillStyle = `hsla(${v.petalHue},86%,${72 - fq * 8}%,${0.9 * k})`; ctx.fill();
              }
              ctx.beginPath(); ctx.arc(0, 0, v.w0 * 0.55 * fq, 0, 6.2832);
              ctx.fillStyle = `hsla(48,96%,72%,${0.95 * k})`; ctx.fill();
              ctx.restore();
            }
          }
        }
        /* 卷须：从根部甩出的贝塞尔鞭梢，末端绕一小圈 */
        for (const T of tendrils) {
          const q = clamp((t - T.delay) / 0.42, 0, 1);
          if (q <= 0) continue;
          const e = ss(q);
          const x0 = anchor.x + T.dir * box.w * 0.012, y0 = gy - 3;
          const x1 = anchor.x + T.dir * T.len * 0.24, y1 = gy - T.len * 1.2;
          const x2 = anchor.x + T.dir * T.len, y2 = gy - T.len * 0.66;
          ctx.beginPath();
          for (let i = 0; i <= 16; i++) {
            const u = (i / 16) * e, a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
            const X = a * x0 + b * x1 + c * x2, Y = a * y0 + b * y1 + c * y2;
            i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
          }
          ctx.strokeStyle = `hsla(${T.hue},62%,46%,${0.85 * k})`;
          ctx.lineWidth = T.w * (0.4 + 0.6 * e); ctx.lineCap = 'round'; ctx.stroke();
          if (e > 0.75) {
            const cq = (e - 0.75) / 0.25;
            ctx.beginPath();
            for (let i = 0; i <= 14; i++) {
              const u = i / 14, a = u * 4.4 * cq;
              const rr = T.len * 0.12 * (1 - u * 0.65) * cq;
              const X = x2 + Math.cos(a + 1.2) * rr * T.dir, Y = y2 - rr * 0.5 + Math.sin(a) * rr * 0.8;
              i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
            }
            ctx.strokeStyle = `hsla(${T.hue + 16},74%,64%,${0.8 * k * cq})`;
            ctx.lineWidth = Math.max(1, T.w * 0.62); ctx.stroke();
          }
        }
        /* 孢子与花瓣 */
        acc += dt * k;
        while (acc > 46) {
          acc -= 46;
          const R = prng((spore.length * 977) | 0);
          spore.push({ x: anchor.x + (R() - 0.5) * box.w * 0.5, y: gy - R() * box.h * 0.34, vy: rnd(-52, -18), vx: rnd(-16, 16), life: 0, ttl: rnd(1.3, 2.6), r: rnd(1.2, 3.2), petal: R() > 0.7, hue: 92 + R() * 60, rot: R() * 6.28 });
        }
        ctx.globalCompositeOperation = 'lighter';
        for (let i = spore.length - 1; i >= 0; i--) {
          const p = spore[i];
          p.life += dt / 1000;
          if (p.life >= p.ttl) { spore.splice(i, 1); continue; }
          const q = p.life / p.ttl;
          p.y += p.vy * dt / 1000; p.x += (p.vx + Math.sin(p.life * 2.6 + p.rot) * 22) * dt / 1000;
          if (p.petal) {
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + q * 3);
            ctx.fillStyle = `hsla(${p.hue + 210},84%,80%,${(1 - q) * 0.8 * k})`;
            ctx.beginPath(); ctx.ellipse(0, 0, p.r * 2.6, p.r * 1.1, 0, 0, 6.2832); ctx.fill();
            ctx.restore();
          } else {
            ctx.fillStyle = `rgba(198,255,208,${(1 - q) * 0.8 * k})`;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
          }
        }
        ctx.globalCompositeOperation = 'source-over';
      },
    };
  }

  /* ---------------- 白虎 · 庚金刃风 ----------------
     绕虎肩扫出三道同心爪痕 → 月牙刃风劈向远处 → 菱形风速线掠过 → 收尾一主两副三道平行重斩。 */
  function tigerFx(anchor, box) {
    /* 爪痕、刃风、重斩全部走同一个 gash 渲染器：三道招式共用一套色带，才像同一只虎的同一股金气。
       刃身一律 source-over 上饱和金，只有辉光走 lighter：浅色底上 additive 会把金刃洗成白雾。 */
    const SWIPE = -2.92;
    const marks = [];
    for (let i = 0; i < 3; i++) {
      const R = prng(4409 + i * 31);
      marks.push({ at: i * 0.08, dur: 0.34, rad: 0.56 + i * 0.26 + (R() - 0.5) * 0.04,
        sweep: 1.42 + R() * 0.46, off: (R() - 0.5) * 0.1, th: 0.05 + R() * 0.028, hue: 40 + R() * 16 });
    }
    /* 刃风：从爪痕尖端劈出去的短月牙，直接复用 gash 渲染，和主体挥击同一套色带 */
    const waves = [];
    for (let i = 0; i < 5; i++) {
      const R = prng(9137 + i * 17);
      waves.push({ at: 0.04 + i * 0.09, ang: SWIPE + (R() - 0.5) * 0.5, sp: 0.3 + R() * 0.34,
        sz: 0.14 + R() * 0.11, hue: 36 + R() * 26, arc: 1.5 + R() * 0.5, th: 0.09 + R() * 0.05,
        dur: 0.5 + R() * 0.28 });
    }
    const streaks = [];
    for (let i = 0; i < 26; i++) {
      const R = prng(5501 + i * 23);
      streaks.push({ x0: 0.1 + R() * 0.95, y0: 0.16 + R() * 0.68, ang: -Math.PI + (R() - 0.5) * 0.5,
        len: 0.09 + R() * 0.2, w: 3 + R() * 10, travel: 0.2 + R() * 0.55, at: R() * 0.42, dur: 0.3 + R() * 0.3,
        al: 0.45 + R() * 0.45, hue: 36 + R() * 26 });
    }
    const shards = [];
    /* 一条爪痕：沿弧推进，径向厚度两头尖中段厚，外缘一道硬白刃口 */
    function gash(ctx, ox, oy, rad, a0, a1, p, th, hue, al) {
      const N = 34, L = [], Rr = [];
      for (let i = 0; i <= N; i++) {
        const u = (i / N) * p;
        const a = a0 + (a1 - a0) * u;
        const ww = th * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.96)), 0.7) * (0.3 + 0.7 * u);
        const cx = ox + Math.cos(a) * rad, cy = oy + Math.sin(a) * rad;
        L.push([cx + Math.cos(a) * ww, cy + Math.sin(a) * ww, a]);
        Rr.push([cx - Math.cos(a) * ww, cy - Math.sin(a) * ww, a]);
      }
      const s0 = L[0], s1 = L[L.length - 1];
      const lg = ctx.createLinearGradient(s0[0], s0[1], s1[0], s1[1]);
      lg.addColorStop(0, `hsla(${hue - 18},90%,34%,${0.02 * al})`);
      lg.addColorStop(0.18, `hsla(${hue - 8},96%,46%,${0.55 * al})`);
      lg.addColorStop(0.46, `hsla(${hue},98%,58%,${0.86 * al})`);
      lg.addColorStop(0.74, `hsla(${hue + 10},100%,72%,${0.96 * al})`);
      lg.addColorStop(0.93, `hsla(${hue + 20},100%,88%,${0.98 * al})`);
      lg.addColorStop(1, `hsla(${hue + 26},100%,97%,${0.55 * al})`);
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(L[0][0], L[0][1]);
      for (let i = 1; i < L.length; i++) ctx.lineTo(L[i][0], L[i][1]);
      for (let i = Rr.length - 1; i >= 0; i--) ctx.lineTo(Rr[i][0], Rr[i][1]);
      ctx.closePath();
      ctx.fillStyle = lg; ctx.fill();
      /* 外缘一道深铜色硬边：米色底上没它，刃带就糊成一片浅黄 */
      ctx.beginPath();
      for (let i = 0; i < Rr.length; i++) i ? ctx.lineTo(Rr[i][0], Rr[i][1]) : ctx.moveTo(Rr[i][0], Rr[i][1]);
      ctx.strokeStyle = `hsla(${hue - 26},74%,26%,${0.42 * al})`;
      ctx.lineWidth = Math.max(1, th * 0.16); ctx.stroke();
      /* 白热刃芯沿弧推进，只有前半段已划过的地方才亮 */
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < L.length; i++) {
        const u = i / N;
        if (u > p * 0.92) break;
        const m = [(L[i][0] + Rr[i][0]) / 2, (L[i][1] + Rr[i][1]) / 2];
        if (!started) { ctx.moveTo(m[0], m[1]); started = true; } else ctx.lineTo(m[0], m[1]);
      }
      if (started) {
        ctx.strokeStyle = `rgba(255,252,238,${0.95 * al})`;
        ctx.lineWidth = Math.max(1.4, th * 0.42 * (0.5 + 0.5 * p)); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      ctx.moveTo(L[0][0], L[0][1]);
      for (let i = 1; i < L.length; i++) ctx.lineTo(L[i][0], L[i][1]);
      ctx.strokeStyle = `rgba(255,236,176,${0.55 * al})`;
      ctx.lineWidth = Math.max(1.1, th * 0.26); ctx.stroke();
      return L[L.length - 1];
    }
    return {
      draw(ctx, t, dt, box) {
        const O = this.at || { x: anchor.x, y: anchor.y, s: box.w * 0.2 };
        const S = O.s;
        /* 肩点在身体后上方，爪痕绕它扫出来才有挥击的圆心 */
        const px = O.x + S * 0.16, py = O.y - S * 0.06;
        for (const G of marks) {
          const q = (t - G.at) / G.dur;
          if (q <= 0 || q > 2.1) continue;
          const e = clamp(q, 0, 1), fade = q > 1 ? clamp(1 - (q - 1) / 1.1, 0, 1) : 1;
          const p = eOut(e);
          const rad = S * G.rad, th = S * G.th * (0.55 + 0.45 * e);
          const a0 = SWIPE - G.sweep * 0.5 + G.off, a1 = SWIPE + G.sweep * 0.5 + G.off;
          const tip = gash(ctx, px, py, rad, a0, a1, p, th, G.hue, fade);
          ctx.globalCompositeOperation = 'lighter';
          if (tip && e < 1) aura(ctx, tip[0], tip[1], th * 2.6, [[0, 'rgba(255,252,236,$)', 0.8], [0.42, 'rgba(255,206,110,$)', 0.3], [1, 'rgba(255,168,40,0)', 0]], fade);
          if (e > 0.1 && e < 1) {
            for (let i = 0; i < 3; i++) {
              const a = tip[2] + (Math.random() - 0.5) * 1.4;
              shards.push({ x: tip[0], y: tip[1], vx: Math.cos(a) * S * rnd(1.1, 3), vy: Math.sin(a) * S * rnd(1.1, 3),
                life: 0, ttl: rnd(0.3, 0.8), len: rnd(4, 15), w: rnd(0.9, 3.2), hue: G.hue + rnd(-8, 20) });
            }
          }
        }
        /* 刃风：凸面朝前的月牙沿横扫方向劈出去。
           贴近视口边缘就先淡掉——被屏幕切一半的月牙看起来像渲染故障而不是飞行道具。 */
        for (const W of waves) {
          const q = (t - W.at) / W.dur;
          if (q <= 0 || q >= 1) continue;
          const d = S * (0.42 + eOut(q) * W.sp * 1.6);
          const cx = px + Math.cos(W.ang) * d, cy = py + Math.sin(W.ang) * d;
          const al = Math.sin(Math.PI * Math.min(1, q * 1.2)) * clamp(Math.min(cx, box.w - cx, cy, box.h - cy) / (box.w * 0.055), 0, 1);
          if (al <= 0.02) continue;
          const sz = S * W.sz * (0.7 + 0.45 * q);
          const tip = gash(ctx, cx - Math.cos(W.ang) * sz, cy - Math.sin(W.ang) * sz, sz,
            W.ang - W.arc * 0.5, W.ang + W.arc * 0.5, 1, sz * W.th, W.hue, al);
          ctx.globalCompositeOperation = 'lighter';
          if (tip) aura(ctx, tip[0], tip[1], sz * 0.5, [[0, 'rgba(255,244,206,$)', 0.3], [1, 'rgba(255,190,70,0)', 0]], al);
        }
        /* 风速线：两头尖的菱形，顺着横扫方向掠过。
           底色必须是饱和金（source-over），纯白在米色页面上等于没画。 */
        ctx.globalCompositeOperation = 'source-over';
        for (const P of streaks) {
          const q = (t - P.at) / P.dur;
          if (q <= 0 || q >= 1) continue;
          const al = Math.sin(Math.PI * q) * P.al;
          const cx = box.w * P.x0 + Math.cos(P.ang) * box.w * P.travel * ss(q);
          const cy = box.h * P.y0 + Math.sin(P.ang) * box.h * P.travel * 0.5 * ss(q);
          const len = box.w * P.len * (0.55 + 0.45 * q), hh = P.w * (1 - q * 0.35);
          ctx.save();
          ctx.translate(cx, cy); ctx.rotate(P.ang);
          const lg = ctx.createLinearGradient(-len / 2, 0, len / 2, 0);
          lg.addColorStop(0, `hsla(${P.hue},100%,60%,0)`);
          lg.addColorStop(0.55, `hsla(${P.hue + 6},98%,72%,${al})`);
          lg.addColorStop(1, `hsla(${P.hue + 20},100%,94%,${al * 0.35})`);
          ctx.beginPath();
          ctx.moveTo(-len / 2, 0);
          ctx.quadraticCurveTo(0, -hh, len / 2, 0);
          ctx.quadraticCurveTo(0, hh, -len / 2, 0);
          ctx.fillStyle = lg; ctx.fill();
          ctx.restore();
        }
        /* 收尾重斩：一主两副三道平行弯爪痕贯穿画面。
           直线劈砍贴在 UI 上像渲染故障，带弧度的爪形才认得出是白虎最后那一抓。 */
        const fq = (t - 0.5) / 0.34;
        if (fq > 0 && fq < 1) {
          const vx = anchor.x + box.w * 0.66, vy = anchor.y - box.h * 0.52;
          const vr = Math.hypot(anchor.x - vx, anchor.y - vy);
          const va = Math.atan2(anchor.y - vy, anchor.x - vx);
          const al = Math.pow(Math.sin(Math.PI * clamp(fq / 0.88, 0, 1)), 0.55);
          const p = eOut(clamp(fq / 0.32, 0, 1));
          let tip = null;
          for (const L of [[-1, 0.44], [1, 0.36], [0, 1]]) {
            const main = L[0] === 0;
            const g = gash(ctx, vx, vy, vr + L[0] * vr * 0.075, va - 0.44 + L[0] * 0.035, va + 0.44 + L[0] * 0.035,
              p, box.h * (main ? 0.05 : 0.022), 44 + L[0] * 6, al * L[1]);
            if (main) tip = g;
          }
          ctx.globalCompositeOperation = 'lighter';
          if (tip) aura(ctx, tip[0], tip[1], box.h * 0.1, [[0, 'rgba(255,252,236,$)', 0.6], [0.4, 'rgba(255,206,110,$)', 0.2], [1, 'rgba(255,168,40,0)', 0]], al * p);
        }
        /* 崩出的金属碎片 */
        for (let i = shards.length - 1; i >= 0; i--) {
          const p = shards[i];
          p.life += dt / 1000;
          if (p.life >= p.ttl) { shards.splice(i, 1); continue; }
          const q = p.life / p.ttl;
          p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000;
          p.vx *= 0.955; p.vy = p.vy * 0.955 + 1100 * dt / 1000;
          const ang = Math.atan2(p.vy, p.vx);
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = `hsla(${p.hue},100%,${90 - q * 30}%,${(1 - q) * 0.95})`;
          ctx.beginPath(); ctx.moveTo(-p.len, 0); ctx.lineTo(0, -p.w); ctx.lineTo(p.len * 1.6, 0); ctx.lineTo(0, p.w); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        ctx.globalCompositeOperation = 'source-over';
      },
    };
  }

  /* ---------------- 玄武 · 镇海波澜 ----------------
     护罩以龟甲为球心：三道不同倾角旋转的虚线环 + 一层半透穹顶 →
     身下水柱撑开 → 三层浪墙推近，浪尖翻沫 → 水珠溅起回落。 */
  function tortoiseFx(anchor, box) {
    const R = prng(7717);
    const layers = [0, 1, 2].map(i => ({ amp: 18 + i * 11, len: 150 + i * 90, sp: 0.9 + i * 0.55, y: box.h * (0.86 - i * 0.055), hue: 196 + i * 14, a: 0.42 - i * 0.08 }));
    const rings = [0, 1, 2, 3].map(i => ({ tilt: 0.3 + i * 0.22, spin: (i % 2 ? -1 : 1) * (0.5 + R() * 0.5), ph: R() * 6.28, rad: 0.86 + i * 0.14, hue: 192 + i * 12, dash: [30 - i * 4, 18 + i * 3] }));
    const drop = [];
    let acc = 0;
    return {
      draw(ctx, t, dt, box) {
        const k = burn(t);
        const rise = clamp(t / 0.3, 0, 1);
        const O = this.at || { x: anchor.x, y: anchor.y, s: box.w * 0.2 };
        const cx = O.x, cy = O.y, cr = O.s * 0.62;
        /* 穹顶：一层薄冰壳把神兽包住，护盾才读得出是「罩子」而不是同心圆 */
        ctx.globalCompositeOperation = 'lighter';
        ctx.save(); ctx.translate(cx, cy);
        const dg = ctx.createRadialGradient(-cr * 0.3, -cr * 0.4, cr * 0.1, 0, 0, cr * 1.5);
        dg.addColorStop(0, `rgba(214,250,255,${0.1 * k * rise})`);
        dg.addColorStop(0.72, `rgba(120,214,255,${0.14 * k * rise})`);
        dg.addColorStop(0.94, `rgba(232,252,255,${0.4 * k * rise})`);
        dg.addColorStop(1, 'rgba(120,200,255,0)');
        ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(0, 0, cr * 1.5, 0, 6.2832); ctx.fill();
        ctx.restore();
        /* 旋转护环：椭圆按倾角压扁，dashOffset 推着走 */
        const open = clamp(t / 0.5, 0, 1);
        for (const G of rings) {
          const rr = cr * G.rad * (0.35 + 0.65 * ss(open));
          if (rr <= 2) continue;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(Math.sin(t * G.spin * 2 + G.ph) * 0.22);
          ctx.beginPath(); ctx.ellipse(0, 0, rr, rr * (0.3 + G.tilt * 0.5), G.tilt * 0.5, 0, 6.2832);
          ctx.strokeStyle = `hsla(${G.hue},88%,${72 - G.tilt * 12}%,${(0.62 - G.tilt * 0.12) * k * (1 - clamp(t / 0.96, 0, 1))})`;
          ctx.lineWidth = Math.max(1.4, cr * 0.045 * (1 - G.tilt * 0.4));
          ctx.setLineDash(G.dash); ctx.lineDashOffset = -t * 320 * G.spin; ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();
        }
        ctx.setLineDash([]);
        aura(ctx, cx, cy, cr * 2.6, [[0, 'rgba(178,240,255,$)', 0.12], [0.5, 'rgba(52,150,226,$)', 0.14], [1, 'rgba(20,90,180,0)', 0]], k);
        /* 冰壳纹理：几道随时间游走的焦散弧，穹顶才不会是一坨发白的圆斑 */
        ctx.save(); ctx.translate(cx, cy);
        ctx.beginPath(); ctx.arc(0, 0, cr * 1.42, 0, 6.2832); ctx.clip();
        for (let i = 0; i < 5; i++) {
          const a = t * (1.1 + i * 0.3) + i * 1.27;
          const rr = cr * (0.72 + 0.5 * ((i % 3) * 0.2));
          ctx.beginPath();
          ctx.arc(Math.cos(a) * cr * 0.2, Math.sin(a) * cr * 0.2, rr, a, a + 1.1);
          ctx.strokeStyle = `rgba(226,252,255,${(0.3 - i * 0.04) * k * rise})`;
          ctx.lineWidth = 1.4 + (i % 2); ctx.stroke();
        }
        ctx.restore();
        /* 水柱：从浪面顶到龟甲底，撑开时带一道收腰 */
        if (open < 1) {
          const top = cy + cr * 0.5, bot = box.h * 0.94;
          const wq = ss(open), wh = bot - top;
          ctx.beginPath();
          for (let i = 0; i <= 12; i++) {
            const u = i / 12, y = top + wh * u;
            const w = cr * (0.34 + 0.5 * Math.sin(Math.PI * u) * (1 - wq * 0.4));
            ctx.lineTo(cx - w + Math.sin(u * 7 + t * 9) * cr * 0.05, y);
          }
          for (let i = 12; i >= 0; i--) {
            const u = i / 12, y = top + wh * u;
            const w = cr * (0.34 + 0.5 * Math.sin(Math.PI * u) * (1 - wq * 0.4));
            ctx.lineTo(cx + w + Math.sin(u * 6 - t * 8) * cr * 0.05, y);
          }
          ctx.closePath();
          const pg = ctx.createLinearGradient(0, top, 0, bot);
          pg.addColorStop(0, `rgba(226,252,255,${0.5 * (1 - wq) * k})`);
          pg.addColorStop(0.5, `rgba(120,214,255,${0.42 * (1 - wq) * k})`);
          pg.addColorStop(1, `rgba(40,130,210,${0.2 * (1 - wq) * k})`);
          ctx.fillStyle = pg; ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
        /* 三层浪 */
        for (const L of layers) {
          const base = box.h - (box.h - L.y) * rise;
          ctx.beginPath();
          ctx.moveTo(0, box.h);
          for (let x = 0; x <= box.w; x += 12) {
            const y = base
              + Math.sin(x / L.len * 6.28 + t * L.sp * 6.28) * L.amp * k
              + Math.sin(x / (L.len * 0.43) * 6.28 - t * L.sp * 4) * L.amp * 0.35 * k;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(box.w, box.h); ctx.closePath();
          const wg = ctx.createLinearGradient(0, base - L.amp, 0, box.h);
          wg.addColorStop(0, `hsla(${L.hue},84%,66%,${L.a * k})`);
          wg.addColorStop(1, `hsla(${L.hue + 14},80%,34%,${(L.a + 0.2) * k})`);
          ctx.fillStyle = wg; ctx.fill();
          /* 浪尖白沫 + 波峰卷须 */
          ctx.strokeStyle = `hsla(${L.hue - 8},100%,93%,${0.45 * k})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let x = 0; x <= box.w; x += 12) {
            const y = base + Math.sin(x / L.len * 6.28 + t * L.sp * 6.28) * L.amp * k;
            x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          }
          ctx.stroke();
          ctx.globalCompositeOperation = 'lighter';
          for (let x = 20; x < box.w; x += 118) {
            const ph = x / L.len * 6.28 + t * L.sp * 6.28;
            if (Math.sin(ph) < 0.82) continue;
            const y = base + Math.sin(ph) * L.amp * k;
            ctx.beginPath();
            for (let i = 0; i <= 8; i++) {
              const a = (i / 8) * 4.2;
              const rr = L.amp * 0.42 * (1 - i / 9);
              const X = x + Math.cos(a) * rr, Y = y - rr * 0.5 + Math.sin(a) * rr * 0.5;
              i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
            }
            ctx.strokeStyle = `rgba(240,254,255,${0.55 * k})`; ctx.lineWidth = 2; ctx.stroke();
          }
          ctx.globalCompositeOperation = 'source-over';
        }
        /* 水珠 */
        acc += dt * k;
        while (acc > 52) {
          acc -= 52;
          drop.push({ x: anchor.x + rnd(-210, 210), y: box.h * rnd(0.7, 0.9), vx: rnd(-52, 52), vy: rnd(-460, -220), life: 0, ttl: rnd(0.7, 1.5), r: rnd(1.6, 4.6) });
        }
        ctx.globalCompositeOperation = 'lighter';
        for (let i = drop.length - 1; i >= 0; i--) {
          const p = drop[i];
          p.life += dt / 1000;
          if (p.life >= p.ttl) { drop.splice(i, 1); continue; }
          const q = p.life / p.ttl;
          p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; p.vy += 780 * dt / 1000;
          ctx.fillStyle = `rgba(196,244,255,${(1 - q) * 0.9})`;
          ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 0.75, p.r * (1 + Math.abs(p.vy) / 520), 0, 0, 7); ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      },
    };
  }

  /* ---------------- 麒麟 · 厚土晶涌 ----------------
     前蹄落点炸开地脉：放射状裂纹沿地面爬开 → 晶石环生（后圈小暗、前圈大亮，四面拼出宝石体积）
     → 根部岩屑崩起 + 暖光 → 金尘升腾 → 收尾一道贴地环爆。 */
  function qilinFx(anchor, box) {
    /* 晶簇沿麒麟脚下的椭圆地面环生：后半圈小、暗、先画，前半圈大、亮、后画，
       这样才有纵深，而不是一排等高的高度一致的黄色三角板。 */
    const RXF = 0.23, RYF = 0.05;
    const crys = [];
    for (let i = 0; i < 13; i++) {
      const R = prng(6011 + i * 53);
      const th = (i / 13) * 6.2832 + (R() - 0.5) * 0.34;
      const front = Math.sin(th);
      /* 正前方两根当「主角晶石」，其余矮一档，环生才有主次而不是一圈等高栅栏 */
      const hero = front > 0.55 && Math.abs(Math.cos(th)) < 0.45;
      crys.push({
        th, front,
        h: box.h * (hero ? 0.12 + R() * 0.05 : 0.05 + R() * 0.055) * (0.74 + 0.46 * (front * 0.5 + 0.5)),
        ar: (hero ? 0.19 : 0.15) + R() * 0.06,
        tilt: (R() - 0.5) * 0.3,
        delay: 0.02 + (1 - front * 0.5 - 0.5) * 0.09 + R() * 0.08,
        hue: 32 + R() * 24, back: 1 - (front * 0.5 + 0.5),
      });
    }
    crys.sort((a, b) => a.front - b.front);
    const cracks = [];
    for (let i = 0; i < 11; i++) {
      const R = prng(2207 + i * 29);
      const a = (i / 11) * 6.2832 + R() * 0.4;
      /* 折线要明显拐折：不交替变向的话沿水平方向爬出去就是一条直线，贴在卡片上像界面分割线 */
      const segs = [];
      for (let k = 0; k < 5; k++) segs.push({ turn: (k % 2 ? -1 : 1) * (0.34 + R() * 0.32), frac: (k + 1) / 5 });
      cracks.push({ a, segs, len: box.w * (0.075 + R() * 0.1), delay: R() * 0.08, w: 1.5 + R() * 2.4 });
    }
    const chips = [];
    for (let i = 0; i < 34; i++) {
      const R = prng(8821 + i * 11);
      chips.push({ u: (R() - 0.5) * 2, a: -Math.PI / 2 + (R() - 0.5) * 2.2, v: 0.35 + R() * 0.8, sz: 3 + R() * 9, spin: (R() - 0.5) * 10, delay: R() * 0.14, hue: 30 + R() * 22 });
    }
    const mote = []; let acc = 0;
    /* 单根晶石：左暗面 / 右亮面 / 棱线 / 顶冠小面，四面拼出宝石体积 */
    function gem(ctx, h, w, hue, k, dim) {
      const ap = [-w * 0.06, -h], tl = [-w * 0.5, -h * 0.8], tr = [w * 0.54, -h * 0.76];
      const ml = [-w * 0.94, -h * 0.4], mr = [w * 0.96, -h * 0.38];
      const bl = [-w, 0], br = [w, 0], cb = [w * 0.04, -h * 0.05], cf = [w * 0.16, -h * 0.46];
      const poly = pts => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); };
      /* 左暗面 */
      poly([bl, ml, tl, ap, cf, cb]);
      const lg = ctx.createLinearGradient(-w, 0, 0, -h);
      lg.addColorStop(0, `hsla(${hue - 14},${64 - dim * 16}%,${27 + dim * 5}%,${0.96 * k})`);
      lg.addColorStop(0.6, `hsla(${hue - 4},${78 - dim * 18}%,${44 - dim * 8}%,${0.96 * k})`);
      lg.addColorStop(1, `hsla(${hue + 8},${88 - dim * 20}%,${58 - dim * 12}%,${0.96 * k})`);
      ctx.fillStyle = lg; ctx.fill();
      /* 右亮面 */
      poly([cb, cf, ap, tr, mr, br]);
      const rg = ctx.createLinearGradient(0, -h, w, 0);
      rg.addColorStop(0, `hsla(${hue + 18},${100 - dim * 16}%,${79 - dim * 20}%,${0.97 * k})`);
      rg.addColorStop(0.45, `hsla(${hue + 6},${98 - dim * 18}%,${58 - dim * 14}%,${0.96 * k})`);
      rg.addColorStop(1, `hsla(${hue - 4},${84 - dim * 18}%,${36 - dim * 8}%,${0.96 * k})`);
      ctx.fillStyle = rg; ctx.fill();
      /* 顶冠小面：最亮的一刀，宝石感来自它 */
      poly([tl, ap, tr, [0, -h * 0.7]]);
      const tg = ctx.createLinearGradient(-w * 0.5, -h, w * 0.5, -h * 0.7);
      tg.addColorStop(0, `hsla(${hue + 26},${100 - dim * 14}%,${94 - dim * 20}%,${0.95 * k})`);
      tg.addColorStop(1, `hsla(${hue + 12},${96 - dim * 18}%,${70 - dim * 18}%,${0.9 * k})`);
      ctx.fillStyle = tg; ctx.fill();
      /* 内部辉光：从根部往上透 */
      ctx.save();
      poly([bl, ml, tl, ap, tr, mr, br]); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      aura(ctx, w * 0.1, -h * 0.34, h * 0.55, [[0, 'rgba(255,226,140,$)', 0.34], [0.55, 'rgba(236,160,52,$)', 0.12], [1, 'rgba(180,104,16,0)', 0]], k * (1 - dim * 0.5));
      /* 一道竖向高光贴右棱走，宝石的「抛光面」全靠它 */
      const sg = ctx.createLinearGradient(w * 0.2, -h, w * 0.7, 0);
      sg.addColorStop(0, `rgba(255,255,246,${(0.5 - dim * 0.2) * k})`);
      sg.addColorStop(1, 'rgba(255,220,140,0)');
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      ctx.moveTo(w * 0.3, -h * 0.9); ctx.lineTo(w * 0.52, -h * 0.62);
      ctx.lineTo(w * 0.4, -h * 0.1); ctx.lineTo(w * 0.22, -h * 0.34);
      ctx.closePath(); ctx.fillStyle = sg; ctx.fill();
      /* 横向解理纹 */
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = `hsla(${hue + 24},100%,90%,${0.2 * k})`;
      ctx.lineWidth = 1;
      for (let f = 1; f <= 3; f++) {
        const y = -h * (f / 4.4), ww = w * 0.7 * (1 - f / 5);
        ctx.beginPath(); ctx.moveTo(-ww, y); ctx.lineTo(ww, y * 1.03); ctx.stroke();
      }
      ctx.restore();
      /* 轮廓 + 棱线 */
      ctx.lineJoin = 'round';
      poly([bl, ml, tl, ap, tr, mr, br]);
      ctx.strokeStyle = `hsla(${hue + 26},100%,92%,${(0.7 - dim * 0.25) * k})`;
      ctx.lineWidth = 1.7; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cb[0], cb[1]); ctx.lineTo(cf[0], cf[1]); ctx.lineTo(ap[0], ap[1]);
      ctx.strokeStyle = `hsla(${hue + 30},100%,97%,${(0.62 - dim * 0.3) * k})`;
      ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ml[0], ml[1]); ctx.lineTo(tl[0], tl[1]);
      ctx.strokeStyle = `hsla(${hue + 30},100%,96%,${(0.4 - dim * 0.2) * k})`;
      ctx.lineWidth = 1; ctx.stroke();
    }
    return {
      draw(ctx, t, dt, box) {
        const k = burn(t);
        if (k <= 0) return;
        const O = this.at || { x: anchor.x, y: anchor.y, s: box.w * 0.2 };
        const gy = O.y + O.s * 0.42, cx0 = O.x;
        const rx = box.w * RXF, ry = box.h * RYF;
        ctx.globalCompositeOperation = 'lighter';
        ctx.save(); ctx.translate(cx0, gy); ctx.scale(1, 0.26);
        aura(ctx, 0, 0, box.w * (0.14 + 0.3 * clamp(t / 0.3, 0, 1)), [[0, 'rgba(255,236,176,$)', 0.42], [0.5, 'rgba(226,158,54,$)', 0.17], [1, 'rgba(160,92,16,0)', 0]], k);
        ctx.restore();
        /* 地裂：折线一段段往前爬，越靠外越细越暗，末端自己收掉而不是硬截断 */
        for (const C of cracks) {
          const q = clamp((t - C.delay) / 0.45, 0, 1);
          if (q <= 0) continue;
          const e = ss(q);
          let px = cx0, py = gy, ang = C.a;
          ctx.lineCap = 'round';
          for (const S of C.segs) {
            if (S.frac > e) break;
            ang += S.turn;
            const sx = px, sy = py;
            px += Math.cos(ang) * C.len * 0.2;
            py += Math.sin(ang) * C.len * 0.2 * 0.42;
            const f = S.frac, lw = C.w * (1 - f * 0.6);
            ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(px, py);
            ctx.globalCompositeOperation = 'source-over';
            ctx.strokeStyle = `rgba(126,78,20,${0.48 * k * (1 - f * 0.5)})`;
            ctx.lineWidth = lw * 1.9; ctx.stroke();
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = `rgba(255,214,120,${0.8 * k * (1 - f * 0.55)})`;
            ctx.lineWidth = lw; ctx.stroke();
            ctx.strokeStyle = `rgba(255,248,214,${0.45 * k * (1 - f * 0.6)})`;
            ctx.lineWidth = Math.max(0.6, lw * 0.4); ctx.stroke();
          }
        }
        /* 晶簇 */
        for (const c of crys) {
          const grow = clamp((t - c.delay) / 0.34, 0, 1);
          if (grow <= 0) continue;
          /* 出鞘回弹：冲过头再落回，破土才有冲力 */
          const e = grow < 1 ? 1 + 2.2 * (grow - 1) ** 3 - 1.2 * (grow - 1) : 1;
          const dim = c.back;
          const h = c.h * clamp(e, 0, 1.08), w = h * c.ar * (0.55 + 0.45 * clamp(e, 0, 1));
          const x = cx0 + Math.cos(c.th) * rx, y = gy + Math.sin(c.th) * ry;
          /* 根部：一圈崩口亮边 + 极淡的土窝，重色椭圆会把米色页面糊成一摊泥 */
          ctx.globalCompositeOperation = 'source-over';
          ctx.beginPath(); ctx.ellipse(x, y, h * 0.2, h * 0.06, 0, 0, 6.2832);
          ctx.fillStyle = `hsla(${c.hue - 18},40%,${30 + dim * 8}%,${0.26 * k})`; ctx.fill();
          ctx.globalCompositeOperation = 'lighter';
          aura(ctx, x, y, h * 0.34, [[0, 'rgba(255,214,120,$)', 0.3], [1, 'rgba(200,120,20,0)', 0]], k * (1 - dim * 0.5) * clamp(e, 0, 1));
          ctx.beginPath(); ctx.ellipse(x, y, h * 0.26, h * 0.09, 0, 0, 6.2832);
          ctx.strokeStyle = `rgba(255,226,150,${(0.55 - dim * 0.24) * k * clamp(e, 0, 1)})`;
          ctx.lineWidth = 1.8; ctx.stroke();
          ctx.save();
          ctx.translate(x, y); ctx.rotate(c.tilt);
          ctx.globalCompositeOperation = 'source-over';
          gem(ctx, h, w, c.hue, k * (1 - dim * 0.22), dim);
          ctx.restore();
          ctx.globalCompositeOperation = 'lighter';
          aura(ctx, x, y - h, h * 0.3, [[0, 'rgba(255,248,214,$)', 0.5], [0.45, 'rgba(255,196,80,$)', 0.18], [1, 'rgba(200,120,20,0)', 0]], k * clamp(e, 0, 1) * (1 - dim * 0.4));
        }
        /* 根部崩起的岩屑 */
        for (const b of chips) {
          const q = (t - b.delay) / 0.7;
          if (q <= 0 || q > 1) continue;
          const d = b.v * box.h * 0.19;
          const x = cx0 + b.u * box.w * 0.26 + Math.cos(b.a) * d * q * 0.5;
          const y = gy + Math.sin(b.a) * d * q * 0.4 + box.h * 0.42 * q * q;
          if (y > gy + 10) continue;
          ctx.save(); ctx.translate(x, y); ctx.rotate(b.spin * q);
          ctx.globalAlpha = (1 - q) * k;
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = `hsl(${b.hue},42%,${34 + q * 14}%)`;
          ctx.beginPath(); ctx.moveTo(-b.sz / 2, b.sz * 0.3); ctx.lineTo(-b.sz * 0.2, -b.sz * 0.5); ctx.lineTo(b.sz * 0.5, -b.sz * 0.1); ctx.lineTo(b.sz * 0.2, b.sz * 0.5); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        /* 金尘 */
        acc += dt * k;
        while (acc > 34) {
          acc -= 34;
          const R = prng((mote.length * 613) | 0);
          mote.push({ x: cx0 + (R() - 0.5) * box.w * 0.62, y: gy - R() * box.h * 0.1, vy: rnd(-110, -36), life: 0, ttl: rnd(1, 2.3), r: 1 + R() * 3.2, ph: R() * 6.28 });
        }
        ctx.globalCompositeOperation = 'lighter';
        for (let i = mote.length - 1; i >= 0; i--) {
          const p = mote[i];
          p.life += dt / 1000;
          if (p.life >= p.ttl) { mote.splice(i, 1); continue; }
          const q = p.life / p.ttl;
          p.y += p.vy * dt / 1000; p.x += Math.sin(p.life * 2.4 + p.ph) * 22 * dt / 1000;
          ctx.fillStyle = `hsla(${44 + q * 12},100%,${74 - q * 14}%,${(1 - q) * 0.9})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - q * 0.4), 0, 7); ctx.fill();
        }
        /* 收尾：贴地环爆 + 中心柱光 */
        if (t > 0.6) {
          const b = clamp((t - 0.6) / 0.36, 0, 1);
          const rr = box.w * (0.08 + 0.46 * ss(b));
          ctx.globalAlpha = (1 - b) * 0.85 * k;
          ctx.strokeStyle = 'rgba(255,226,146,0.95)';
          ctx.lineWidth = Math.max(1.5, 9 * (1 - b));
          ctx.beginPath(); ctx.ellipse(cx0, gy, rr, rr * 0.3, 0, 0, 6.2832); ctx.stroke();
          ctx.globalAlpha = 1;
          aura(ctx, cx0, gy, box.w * 0.4 * b, [[0, 'rgba(255,244,206,$)', 0.34], [0.5, 'rgba(230,164,60,$)', 0.12], [1, 'rgba(180,110,24,0)', 0]], (1 - b) * k);
        }
        ctx.globalCompositeOperation = 'source-over';
      },
    };
  }

  /* ============================================================
     另外四只 · 游戏大招式编排
     当前阶段的成长图就是主角，一只一招：
       青龙 破空俯冲 → 悬停蓄力 → 压身向地，万木自落点爆生
       白虎 凌空扑落 → 前爪踏地 → 朝目标横扫出爪，庚金刃风随爪迹劈开
       玄武 破水而出 → 稳住龟甲 → 沉身砸海，护环与三层波澜同时铺开
       麒麟 疾驰入场 → 人立 → 前蹄踏地裂土，厚土晶涌自裂缝爆出
     入场→蓄力环→起手震动+贴地冲击环→后半段交给元素法术→收势离场。
     motion(t, clock, st, anchor, sc) 只返回神兽的屏幕位姿，画面交给 staged。
     ============================================================ */

  /* ---- 青龙 ---- */
  function azureMotion(t, clock, st, a, sc) {
    const hv = [a.x + st.W * 0.06, a.y - st.H * 0.28];
    const p0 = [st.W * 1.22, -st.H * 0.14], p1 = [st.W * 0.58, st.H * 0.34];
    if (t < 0.3) {
      const q = eOut(t / 0.3);
      const P = bez2(p0, p1, hv, q), T = bezT(p0, p1, hv, q);
      const L = Math.hypot(T[0], T[1]) || 1;
      /* 沿法向叠一道衰减摆动，俯冲才读得出是活物而不是滑进来的贴纸 */
      const wob = Math.sin(q * 9.4) * sc * 0.17 * (1 - q);
      return { x: P[0] - (T[1] / L) * wob, y: P[1] + (T[0] / L) * wob, s: 0.42 + 0.58 * q,
        rot: clamp(Math.atan2(T[1], T[0]) - Math.PI, -0.6, 0.6), a: 1, trail: 1 };
    }
    if (t < 0.46) {
      const q = seg(t, 0.3, 0.46);
      /* 蓄力：昂首后仰，像深吸一口气 */
      return { x: hv[0] + Math.sin(clock * 2.1) * sc * 0.025, y: hv[1] + Math.sin(clock * 1.6) * sc * 0.032 - sc * 0.03 * eIn(q),
        s: 1 + 0.09 * Math.sin(Math.PI * q), rot: 0.24 * Math.sin(Math.PI * q), a: 1, pulse: q };
    }
    if (t < 0.88) {
      const q = seg(t, 0.46, 0.88);
      /* 起手低头看向爆生点，随后被林冠顶起来悬住，不再下沉穿过藤蔓 */
      const dip = Math.sin(Math.PI * Math.min(1, q * 2.4));
      return { x: hv[0] - st.W * 0.02 * ss(q), y: hv[1] - sc * 0.12 * eIn(clamp(q / 0.4, 0, 1)) + sc * 0.07 * dip,
        s: 1 + 0.05 * Math.sin(Math.PI * q),
        rot: 0.24 - 0.62 * eIn(clamp(q / 0.22, 0, 1)) + 0.2 * eIn(clamp((q - 0.2) / 0.5, 0, 1)), a: 1, pulse: 1 };
    }
    const q = ss(seg(t, 0.88, 1));
    return { x: hv[0] - st.W * 0.2 * q, y: hv[1] - sc * 0.12 - st.H * 0.3 * q * q,
      s: 1 - 0.2 * q, rot: -0.38 - 0.28 * q, a: 1 - q };
  }

  /* ---- 白虎 ---- */
  function tigerMotion(t, clock, st, a, sc) {
    const ld = [a.x + st.W * 0.16, a.y - st.H * 0.02];
    const p0 = [st.W * 1.26, st.H * 0.03], p1 = [a.x + st.W * 0.48, a.y - st.H * 0.44];
    if (t < 0.26) {
      const q = eOut(t / 0.26);
      const P = bez2(p0, p1, ld, q), T = bezT(p0, p1, ld, q);
      return { x: P[0], y: P[1], s: 0.46 + 0.54 * q, rot: clamp(Math.atan2(T[1], T[0]) - Math.PI, -0.5, 0.5),
        a: 1, trail: 1, shadow: q };
    }
    if (t < 0.44) {
      const q = seg(t, 0.26, 0.44);
      const c = Math.sin(Math.PI * q);
      /* 落地一沉，随即压后腿蓄力 */
      return { x: ld[0] + Math.sin(clock * 1.9) * sc * 0.012, y: ld[1] + sc * 0.055 * c,
        s: 1 - 0.12 * c, rot: 0.06 * c, a: 1, shadow: 1, pulse: q };
    }
    if (t < 0.84) {
      const q = seg(t, 0.44, 0.84);
      const sw = Math.sin(Math.PI * Math.min(1, q * 1.7));
      /* 横扫：整个身体压过落点再收回来，刃风弧影像爪迹 */
      return { x: ld[0] - st.W * 0.12 * ss(Math.min(1, q * 1.5)) + Math.sin(clock * 7) * sc * 0.01,
        y: ld[1] - sc * 0.04 * sw, s: 1 - 0.06 * sw, rot: -0.24 * sw, a: 1, shadow: 1, pulse: 1 };
    }
    const q = ss(seg(t, 0.84, 1));
    return { x: ld[0] - st.W * 0.3 * q, y: ld[1] - st.H * 0.1 * q, s: 1 - 0.2 * q,
      rot: 0.34 * q, a: 1 - q, shadow: 1 - q };
  }

  /* ---- 玄武 ---- */
  function tortoiseMotion(t, clock, st, a, sc) {
    const hv = [a.x, a.y - st.H * 0.16];
    if (t < 0.3) {
      const q = eOut(t / 0.3);
      return { x: hv[0] + Math.sin(q * 5.2) * sc * 0.07, y: hv[1] + st.H * 0.6 * (1 - q),
        s: 0.5 + 0.5 * q, rot: Math.sin(q * 6.4) * 0.18, a: clamp(q * 2.6, 0, 1), trail: 1, shadow: q };
    }
    if (t < 0.42) {
      const q = seg(t, 0.3, 0.42);
      return { x: hv[0], y: hv[1] + Math.sin(clock * 1.8) * sc * 0.022,
        s: 1 + 0.07 * Math.sin(Math.PI * q), rot: Math.sin(clock * 1.2) * 0.03, a: 1, shadow: 1, pulse: q };
    }
    if (t < 0.86) {
      const q = seg(t, 0.42, 0.86);
      const dip = Math.sin(Math.PI * Math.min(1, q * 1.5));
      /* 沉身砸海：护环与浪墙都在这一下才撑开 */
      return { x: hv[0] + Math.sin(clock * 1.4) * sc * 0.016, y: hv[1] + sc * 0.1 * dip + Math.sin(clock * 2) * sc * 0.014,
        s: 1 - 0.07 * dip, rot: Math.sin(clock * 1.1) * 0.03, a: 1, shadow: 1, pulse: 1 };
    }
    const q = ss(seg(t, 0.86, 1));
    return { x: hv[0], y: hv[1] + st.H * 0.12 * q, s: 1 - 0.14 * q, rot: 0, a: 1 - q, shadow: 1 - q };
  }

  /* ---- 麒麟 ---- */
  function qilinMotion(t, clock, st, a, sc) {
    const sd = [a.x - st.W * 0.13, a.y - st.H * 0.02];
    const p0 = [-st.W * 0.26, st.H * 0.05], p1 = [a.x - st.W * 0.44, a.y - st.H * 0.34];
    if (t < 0.24) {
      const q = eOut(t / 0.24);
      const P = bez2(p0, p1, sd, q), T = bezT(p0, p1, sd, q);
      const gallop = Math.abs(Math.sin(clock * 12)) * sc * 0.035 * (1 - q);
      return { x: P[0], y: P[1] - gallop, s: 0.44 + 0.56 * q, rot: clamp(Math.atan2(T[1], T[0]), -0.45, 0.45),
        a: 1, flip: 1, trail: 1, shadow: q };
    }
    if (t < 0.36) {
      const q = seg(t, 0.24, 0.36);
      /* 人立：前半身上扬，蹄下扬起尘环 */
      return { x: sd[0], y: sd[1] - sc * 0.12 * eIn(q), s: 1, rot: -0.36 * eIn(q), a: 1, shadow: 1 - q * 0.5 };
    }
    if (t < 0.44) {
      const q = seg(t, 0.36, 0.44);
      return { x: sd[0], y: sd[1] + sc * 0.08 * ss(q), s: 1 - 0.13 * Math.sin(Math.PI * q),
        rot: -0.36 + 0.46 * ss(q), a: 1, shadow: 1, pulse: q };
    }
    if (t < 0.86) {
      const q = seg(t, 0.44, 0.86);
      return { x: sd[0] + st.W * 0.03 * ss(q), y: sd[1] + Math.sin(clock * 6.5) * sc * 0.012,
        s: 1 + 0.04 * Math.sin(Math.PI * q), rot: -0.1 * Math.sin(Math.PI * q), a: 1, shadow: 1, pulse: 1 };
    }
    const q = ss(seg(t, 0.86, 1));
    return { x: sd[0] + st.W * 0.24 * q, y: sd[1] - st.H * 0.18 * q, s: 1 - 0.2 * q,
      rot: 0.3 * q, a: 1 - q, shadow: 1 - q, flip: 1 };
  }

  /* 通用招式壳：入场动作 + 起手反馈 + 后半段元素法术 */
  function staged(id, buildFx, motion, o) {
    return (anchor, box, stage) => {
      const inner = buildFx(anchor, box);
      const PH = clamp(Math.round(stage || 0), 0, 4);
      /* 施法主角必须已经破壳：Lv.1 的蛋不会挥爪，借一级形态出场，
         否则整段大招只有风刃在飞，看不见神兽本身。 */
      const sprite = growthSprite(id, Math.max(1, PH));
      let st = null, clock = 0, ip = 0;
      const rings = [], hist = [];
      return {
        draw(ctx, t, dt, box2) {
          if (!st || st.W !== box2.w || st.H !== box2.h) st = makeStage(box2, anchor);
          clock += dt / 1000;
          st.tickShake(dt); applyShake(st, clock);
          const sc = Math.min(st.W, st.H) * o.scale;
          const m = motion(t, clock, st, anchor, sc);
          const al = m.a * (t > 0.94 ? clamp((1 - t) / 0.06, 0, 1) : 1);
          const X = m.x + st.sx * pw.shake, Y = m.y + st.sy * pw.shake, S = sc * m.s;
          const rot = m.rot || 0;
          /* 招式起手：镜头震动 + 数道错相的贴地冲击环（等级越高环越多、震得越狠） */
          while (ip < o.impact.length && t >= o.impact[ip]) {
            st.hit();
            for (let k = 0; k < 3 + pw.extra; k++) rings.push({ b: clock + k * 0.06, sp: 1 + k * 0.48 });
            ip++;
          }
          hist.push([X, Y, rot, S, m.flip]);
          while (hist.length > 7) hist.shift();

          /* 落地投影：把神兽钉在地面上，悬浮的纸片感就没了 */
          if (m.shadow) {
            ctx.save(); ctx.translate(X, Y + S * 0.4); ctx.scale(1, 0.26);
            aura(ctx, 0, 0, S * 0.42, [[0, 'rgba(56,44,50,$)', 0.34], [0.6, 'rgba(56,44,50,$)', 0.12], [1, 'rgba(56,44,50,0)', 0]], m.shadow * al);
            ctx.restore();
          }
          ctx.globalCompositeOperation = 'lighter';
          if (m.trail && sprite.ready) for (let i = 0; i < hist.length - 2; i++) {
            const q = (i + 1) / hist.length;
            aura(ctx, hist[i][0], hist[i][1], hist[i][3] * 0.44, [[0, o.afterglow, 0.5], [1, 'rgba(255,255,255,0)', 0]], q * q * 0.55 * al);
          }
          aura(ctx, X, Y, S * (1.04 + 0.32 * (m.pulse || 0)), o.aura, al * (0.72 + 0.28 * (m.pulse || 0)));
          /* 蓄力环：技能开始前两道由外向内收拢，等于给玩家一个读条 */
          const cq = (t - (o.split - 0.18)) / 0.18;
          if (cq > 0 && cq < 1) for (let k = 0; k < 2; k++) {
            const q = clamp(cq * 1.3 - k * 0.3, 0.001, 0.999);
            ctx.globalAlpha = (1 - q) * 0.85 * al;
            ctx.strokeStyle = o.charge; ctx.lineWidth = 4 - k * 1.2;
            ctx.beginPath(); ctx.arc(X, Y, S * (1.55 - 1.1 * ss(q)), 0, 6.2832); ctx.stroke();
          }
          ctx.globalAlpha = 1;
          for (let i = rings.length - 1; i >= 0; i--) {
            const r = rings[i], q = (clock - r.b) / 0.55;
            if (q < 0) continue;
            if (q >= 1) { rings.splice(i, 1); continue; }
            ctx.globalAlpha = (1 - q) * (1 - q) * 0.85 * al;
            ctx.strokeStyle = o.ring; ctx.lineWidth = Math.max(1, 7 * (1 - q));
            const rr = S * (0.34 + 1.3 * ss(q)) * r.sp;
            ctx.beginPath(); ctx.ellipse(X, Y + S * 0.32, rr, rr * 0.3, 0, 0, 6.2832); ctx.stroke();
          }
          ctx.globalAlpha = 1;
          const it = clamp((t - o.split) / (1 - o.split), 0, 1);
          /* 起手爆闪：以神兽为中心的径向光，比整屏铺白少一点「瞎眼」多一点「击中」。
             必须铺在成长图身后——画在上面的话浅色底上就是一坨把神兽洗白的球。 */
          const onset = clamp(1 - it / 0.1, 0, 1);
          if (onset > 0) {
            ctx.globalCompositeOperation = 'lighter';
            aura(ctx, X, Y, S * (0.7 + 1.7 * (1 - onset)), [[0, o.flash, 0.26], [0.5, o.flash, 0.08], [1, 'rgba(255,255,255,0)', 0]], onset * onset * al);
          }
          ctx.globalCompositeOperation = 'source-over';
          if (m.trail && sprite.ready) for (let i = 0; i < hist.length - 2; i++) {
            const q = (i + 1) / hist.length;
            drawSprite(ctx, sprite, hist[i][0], hist[i][1], hist[i][2], hist[i][3], q * q * 0.24 * al, hist[i][4]);
          }
          drawSprite(ctx, sprite, X, Y, rot, S, al, m.flip);

          if (it > 0) {
            /* 把神兽当前的位姿交给元素法术，刃风/晶簇才认得出是从它身上发出来的 */
            inner.at = { x: X, y: Y, s: S };
            /* 等级=以神兽为原点放大元素层；魔法种类=整层色相旋转。神兽本尊在这段之外，不受影响 */
            ctx.save();
            if (pw.hue) ctx.filter = `hue-rotate(${pw.hue}deg)`;
            if (pw.span !== 1) { ctx.translate(X, Y); ctx.scale(pw.span, pw.span); ctx.translate(-X, -Y); }
            inner.draw(ctx, it, dt, box2);
            ctx.restore();
          }
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
          ctx.filter = 'none';
        },
      };
    };
  }

  const BUILD = {
    vermilion: vermilionFx,
    azure: staged('azure', azureFx, azureMotion, {
      split: 0.46, impact: [0.46], scale: 0.42,
      aura: [[0, 'rgba(206,255,228,$)', 0.3], [0.5, 'rgba(66,206,142,$)', 0.12], [1, 'rgba(24,140,96,0)', 0]],
      ring: 'rgba(186,255,212,0.9)', charge: 'rgba(224,255,204,0.95)', flash: 'rgba(226,255,214,$)', afterglow: 'rgba(112,238,178,$)',
    }),
    tiger: staged('tiger', tigerFx, tigerMotion, {
      split: 0.44, impact: [0.26, 0.44], scale: 0.44,
      aura: [[0, 'rgba(255,250,232,$)', 0.3], [0.5, 'rgba(216,226,250,$)', 0.12], [1, 'rgba(150,170,214,0)', 0]],
      ring: 'rgba(255,246,220,0.92)', charge: 'rgba(255,255,255,0.95)', flash: 'rgba(255,250,228,$)', afterglow: 'rgba(226,238,255,$)',
    }),
    tortoise: staged('tortoise', tortoiseFx, tortoiseMotion, {
      split: 0.42, impact: [0.3, 0.42], scale: 0.46,
      aura: [[0, 'rgba(196,244,255,$)', 0.16], [0.5, 'rgba(56,158,226,$)', 0.13], [1, 'rgba(20,92,180,0)', 0]],
      ring: 'rgba(184,240,255,0.92)', charge: 'rgba(214,250,255,0.95)', flash: 'rgba(206,248,255,$)', afterglow: 'rgba(138,222,255,$)',
    }),
    qilin: staged('qilin', qilinFx, qilinMotion, {
      split: 0.44, impact: [0.24, 0.38], scale: 0.44,
      aura: [[0, 'rgba(255,242,196,$)', 0.32], [0.5, 'rgba(226,168,66,$)', 0.12], [1, 'rgba(178,110,28,0)', 0]],
      ring: 'rgba(255,224,140,0.92)', charge: 'rgba(255,238,186,0.95)', flash: 'rgba(255,238,182,$)', afterglow: 'rgba(255,214,124,$)',
    }),
  };
  /* 成长卷轴预载：首次施法不必等图片解码（单张 ~10–34KB，25 张不到 600KB） */
  for (const id of ['vermilion', 'azure', 'tiger', 'tortoise', 'qilin']) for (let s = 0; s <= 4; s++) growthSprite(id, s);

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

  /* 施法：anchor 传神兽在视口中的位置，不传则用屏幕中下 */
  function cast(id, opts = {}) {
    const sp = SPELLS[id];
    if (!sp) return false;
    stop();
    /* 种类决定色相偏移，等级决定强度；不传则退回各神兽的一级默认魔法 */
    const book = window.CoCoSpells ? window.CoCoSpells.get(id, opts.slot) : null;
    pw = Object.assign({ hue: (book && book.hue) || 0 }, powerOf(opts.level));
    const canvas = document.createElement('canvas');
    canvas.className = 'beast-fx';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    let anchor = opts.anchor;
    if (!anchor || !isFinite(anchor.x)) anchor = { x: w / 2, y: h * 0.66 };
    const fx = BUILD[id](anchor, { w, h }, opts.stage | 0);
    const ms = reduced() ? 620 : Math.round(sp.ms * pw.long);
    const onResize = () => resize();
    window.addEventListener('resize', onResize);
    let last = performance.now();
    const t0 = last;
    live = { canvas, raf: 0, onResize, onDone: opts.onDone || null };
    const frame = nowT => {
      const dt = Math.min(64, nowT - last); last = nowT;
      const t = clamp((nowT - t0) / ms, 0, 1);
      ctx.clearRect(0, 0, w, h);
      fx.draw(ctx, t, dt, { w, h });
      if (t >= 1) { stop(); return; }
      live.raf = requestAnimationFrame(frame);
    };
    live.raf = requestAnimationFrame(frame);
    return true;
  }

  /* 展示名优先取分配表里的咒语名，让「施展的是哪一种魔法」和动画保持一致 */
  function spellName(id, slot) {
    const book = window.CoCoSpells ? window.CoCoSpells.get(id, slot) : null;
    return (book && book.spell) || (SPELLS[id] || {}).name || '';
  }

  window.BeastFX = { cast, stop, SPELLS, LEVEL_POWER, name: (id, slot) => spellName(id, slot) };
})();
