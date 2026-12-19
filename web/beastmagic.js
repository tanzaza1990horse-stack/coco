/* ============================================================
   CoCo Orange · 神兽学魔法
   每只神兽四种魔法，课文按魔法地图的出现顺序轮转分配（分配表见 spells.js）。
   读准一个单词 +1⚡，读准一句 +10⚡，首次把一篇课文读通就学会该魔法（Lv.1）并补满 100⚡。
   之后再读同一篇，按本次整篇平均正确度挑战升级，门槛逐级抬高；
   前一种魔法升到 Lv.4 才解锁下一种。四种魔法共用一条能量槽，施法一次消耗 50⚡，动画由 BeastFX 负责。
   识别全部在本机完成（CoCoASR + 自托管 Whisper），录音不上传。
   ============================================================ */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const A = () => window.CoCoASR || null;
  const V = () => window.CoCoVoice || null;
  const P = () => window.CoCoPets || null;
  const SP = () => window.CoCoSpells || null;
  const br = () => window.CoCoBridge || null;

  let petId = null;
  let slot = -1;
  let info = null;      /* 当前魔法槽：{ slot, storyId, cn, en, n, spell, hue } */
  let lines = null;     /* [{ t, zh, words: [] }] */
  let busy = -1;        /* 正在录音/评分的句子序号 */
  let session = null;   /* 本次打开期间的逐句成绩，用于上色与升级判定 */
  let rolled = false;   /* 一篇课文一次会话只掷一次碎片，防止反复点同一句刷片 */
  let mapData = null;
  const storyCache = {};

  function slotState() {
    const p = P();
    const m = p && petId ? p.magic(petId) : null;
    return (m && m.slots[slot]) || null;
  }

  /* 课文取自地图数据，避免同一篇故事存两份；只 fetch 一次，按篇缓存 */
  async function loadStory(storyId) {
    if (storyCache[storyId]) return storyCache[storyId];
    if (!mapData) {
      const res = await fetch('assets/map/mapdata.json?v=20261219-4');
      if (!res.ok) throw new Error('mapdata ' + res.status);
      mapData = await res.json();
    }
    const story = (mapData.levels || []).flatMap(l => l.stories || []).find(s => s.id === storyId);
    if (!story || !(story.paras || []).length) throw new Error('story missing');
    const asr = A();
    storyCache[storyId] = story.paras.map(p => ({
      t: p.t,
      zh: p.zh || '',
      words: asr ? asr.words(p.t) : String(p.t).toLowerCase().split(/\s+/),
    }));
    return storyCache[storyId];
  }

  function sessionAvg() {
    if (!lines || !session) return null;
    let sum = 0;
    for (let i = 0; i < lines.length; i++) {
      if (!session[i]) return null;
      sum += session[i].pct;
    }
    return Math.round(sum / lines.length);
  }

  function paintChips(i) {
    const box = $(`#bmLine${i} .bm-chips`);
    if (!box || !lines) return;
    const r = session && session[i];
    box.innerHTML = lines[i].words.map((w, k) => {
      const sc = r ? (r.per[k] || 0) : null;
      const cls = sc == null ? '' : sc >= (A() ? A().FULL : 0.9) ? ' hit' : sc >= 0.5 ? ' near' : ' miss';
      return `<span class="bm-word${cls}">${w}</span>`;
    }).join('');
  }

  function syncSlots() {
    const box = $('#bmSlots'), p = P();
    if (!box || !p || !petId) return;
    const list = p.magics(petId);
    box.innerHTML = list.map(m => `<li>
        <button class="bm-slot-btn${m.slot === slot ? ' is-cur' : ''}${m.level >= p.maxLevel ? ' is-max' : ''}${m.unlocked ? '' : ' is-locked'}"
          type="button" data-slot="${m.slot}" ${m.unlocked && busy < 0 ? '' : 'disabled'} aria-current="${m.slot === slot}">
          <span class="bm-slot-book">${m.unlocked ? `《${m.cn}》` : '？'}</span>
          <span class="bm-slot-spell">${m.unlocked ? m.spell : '未解锁'}</span>
          <span class="bm-slot-lv">${m.unlocked ? (m.level ? `Lv.${m.level}/${p.maxLevel}` : '待学') : '🔒'}</span>
        </button></li>`).join('');
  }

  function syncEnergy() {
    const p = P();
    const m = p && petId ? p.magic(petId) : null;
    if (!m || !info) return;
    const s = m.slots[slot] || { level: 0, lines: [] };
    const total = (s.lines || []).length || info.n;
    const done = (s.lines || []).filter(Boolean).length;
    const avg = sessionAvg();
    $('#bmEnergy').textContent = `${m.energy} / ${p.max} ⚡`;
    $('#bmEnergyFill').style.width = m.energy + '%';
    $('#bmProgress').innerHTML = !s.level
      ? `已读准 <strong>${done}</strong> / ${total} 句 · 全部读通就学会「${info.spell}」`
      : s.level >= p.maxLevel
        ? `✅「${info.spell}」已满级 <strong>Lv.${p.maxLevel}</strong> · 施展过 <strong>${s.casts}</strong> 次 · 最佳 <strong>${s.best}%</strong>`
        : `当前 <strong>Lv.${s.level}</strong>/${p.maxLevel} · 本次整篇平均 <strong>${avg == null ? '—' : avg + '%'}</strong> · 升 Lv.${s.level + 1} 需 ≥ <strong>${p.thresholds[s.level]}</strong>%`;

    const adv = $('#bmAdvance');
    adv.hidden = !s.level || s.level >= p.maxLevel;
    adv.disabled = avg == null;
    if (!adv.hidden) adv.textContent = `⬆️ 挑战升级 Lv.${s.level + 1}（需 ≥${p.thresholds[s.level]}%）`;

    const cast = $('#bmCast');
    cast.hidden = !s.level;
    cast.disabled = m.energy < p.castCost;
    cast.textContent = `🪄 施展「${info.spell}」Lv.${s.level}（-${p.castCost}⚡）`;

    const lack = $('#bmLack');
    const short = s.level > 0 && m.energy < p.castCost;
    lack.hidden = !short;
    if (short) lack.textContent = `⚡ 能量还差 ${p.castCost - m.energy} 点，再读一遍任意课文就能补满。`;
    syncSlots();
    if (petId) p.refresh(petId);
  }

  function verdict(i, text, kind) {
    const el = $(`#bmLine${i} .bm-verdict`);
    if (el) { el.textContent = text; el.className = 'bm-verdict' + (kind ? ' is-' + kind : ''); }
  }

  function meter(i, v) {
    const el = $(`#bmLine${i} .bm-level`);
    if (!el) return;
    if (v === false) { el.hidden = true; return; }
    el.hidden = false;
    el.firstElementChild.style.width = Math.round(Math.min(1, v) * 100) + '%';
  }

  function setBusy(i) {
    busy = i;
    for (let k = 0; k < (lines || []).length; k++) {
      const mic = $(`#bmLine${k} [data-read]`);
      if (mic) mic.disabled = (i >= 0) || mic.dataset.blocked === '1';
      if (i === k && mic) mic.classList.add('is-listening'); else if (mic) mic.classList.remove('is-listening');
    }
    if (i >= 0) verdict(i, '🎙 正在听…', '');
  }

  function hint(text, kind) {
    const el = $('#bmHint');
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || '';
    el.className = 'bm-lack' + (kind ? ' is-' + kind : '');
  }

  async function readLine(i) {
    const asr = A(), p = P();
    if (busy >= 0 || !asr || !p || !lines) return;
    const line = lines[i];
    setBusy(i);
    meter(i, 0.02);
    const v = V(); if (v) v.stop();
    let blob = null, why = '';
    try { blob = await asr.capture({ maxMs: 9000, onLevel: lv => meter(i, lv) }); }
    catch (e) { why = e && e.name === 'NotAllowedError' ? '麦克风权限没开' : '没录到声音'; }
    meter(i, false);
    if (!$('#beastMagicDialog').open) { setBusy(-1); return; }
    if (!blob) {
      setBusy(-1);
      verdict(i, `🎙 ${why || '没录到声音'}，再点一次试试`, 'bad');
      degradeIfNoMic();
      return;
    }
    verdict(i, '🧠 正在打分…', '');
    const r = await asr.hear(blob, line.words);
    setBusy(-1);
    if (!$('#beastMagicDialog').open) return;
    if (!r) { verdict(i, '😶 没听清，凑近麦克风再读一次', 'bad'); return; }
    session = session || {};
    session[i] = r;
    paintChips(i);
    const hitWords = r.per.filter(x => x >= asr.FULL).length;
    const lineOK = r.pct >= asr.PASS;
    const before = p.magic(petId).energy;
    const res = p.grantEnergy(petId, slot, hitWords, lineOK ? i : null);
    if (!res) { verdict(i, '😅 魔法状态没读到，重新打开小屋试试', 'bad'); return; }
    if (res.locked) { verdict(i, '🔒 这种魔法还没解锁', 'bad'); return; }
    const gained = p.magic(petId).energy - before;
    const heard = $(`#bmLine${i} .bm-heard`);
    if (heard) { heard.hidden = false; heard.textContent = `🎧 我听到：${r.transcript}`; }
    $(`#bmLine${i}`).classList.toggle('is-passed', Boolean(res.slot && res.slot.lines[i]));
    const b = br();
    if (lineOK) {
      verdict(i, `✅ 正确度 ${r.pct}% · 读准 ${hitWords}/${line.words.length} 词 · +${gained}⚡`, 'good');
      if (b) b.sfx.star();
    } else {
      const hard = line.words.filter((w, k) => (r.per[k] || 0) < asr.FULL);
      verdict(i, `💫 正确度 ${r.pct}% · +${gained}⚡ · 把 ${hard.slice(0, 4).join('、') || '每个词'} 再读清楚一点`, 'bad');
      if (b) b.sfx.click();
    }
    syncEnergy();
    const avgAll = sessionAvg();
    if (avgAll != null && !rolled) { rolled = true; const rl = window.CoCoRelics; if (rl) rl.drop(avgAll, 'magic'); }
    const st = slotState();
    if (res.learned) celebrate('learn', 1);
    else if (st && st.level && st.level < p.maxLevel) {
      const avg = sessionAvg();
      if (avg == null) hint(`📖 把剩下 ${lines.length - Object.keys(session).length} 句也读一遍，就能挑战升 Lv.${st.level + 1}。`);
      else if (avg < p.thresholds[st.level]) hint(`🎯 本次整篇平均 ${avg}%，离 Lv.${st.level + 1} 的 ${p.thresholds[st.level]}% 还差 ${p.thresholds[st.level] - avg}%，把错词读清楚再试。`);
      else hint(`🌟 本次整篇平均 ${avg}%，已经达标！点「挑战升级」就能升到 Lv.${st.level + 1}。`, 'good');
    }
  }

  function tryAdvance() {
    const p = P(), avg = sessionAvg();
    if (!p || !petId || avg == null) return;
    const r = p.advance(petId, slot, avg);
    const b = br();
    if (r.ok) {
      if (b) { b.confetti(110); b.sfx.win(); }
      celebrate(r.maxed ? 'max' : 'level', r.level);
    } else if (r.max) hint(`🏆「${info.spell}」已经是满级 Lv.${p.maxLevel}，去学下一种魔法吧。`, 'good');
    else {
      hint(`💫 整篇平均 ${r.pct}%，还差 ${Math.max(1, r.need - r.pct)}% 才能升级——把没读准的词再读一遍。`, 'bad');
      if (b) b.sfx.wrong();
    }
    syncEnergy();
  }

  function celebrate(kind, level) {
    const p = P(), b = br();
    const pet = p.beast(petId), name = pet.name, next = SP().get(petId, slot + 1);
    const spell = info ? info.spell : '神兽魔法';
    const st = slotState() || {};
    let msg = '';
    if (kind === 'learn') {
      msg = `🎉 <strong>${name}</strong> 完整读出了《${info.cn}》，学会「<strong>${spell}</strong>」Lv.1，能量补满 ${p.max}⚡！施展一次消耗 ${p.castCost}⚡。`;
      if (b) { b.confetti(130); b.sfx.win(); b.toast(`🪄 ${name} 学会了「${spell}」！魔法能量补满 ${p.max}⚡`); }
    } else if (kind === 'max') {
      msg = `🏆「<strong>${spell}</strong>」升到满级 <strong>Lv.${level}</strong>！` +
        (next ? `下一本魔法书《${next.cn}》·「<strong>${next.spell}</strong>」已解锁。` : `四种魔法全部满级，${name}已经是小魔法师了！`);
      if (b) b.toast(next ? `🏆 Lv.${p.maxLevel} 达成！解锁新魔法「${next.spell}」` : `🏆 ${name} 的四种魔法全部满级！`);
    } else {
      msg = `⬆️「<strong>${spell}</strong>」升到 <strong>Lv.${level}</strong>（最佳 ${st.best}%），施法效果更强了！`;
      if (b) b.toast(`⬆️ ${name} 的「${spell}」升到 Lv.${level}！`);
    }
    const box = $('#bmLearned');
    box.hidden = false;
    box.innerHTML = msg;
  }

  function degradeIfNoMic() {
    const asr = A();
    if (!asr) return;
    const gate = asr.heavy ? asr.heavy() : { ok: true, why: '' };
    const why = !asr.canMic() ? '🔇 这台设备用不了麦克风'
      : !gate.ok ? `🔇 ${gate.why}` : null;
    if (!why) return;
    const note = $('#bmNote');
    note.hidden = false;
    note.textContent = `${why}，可以点「听一遍」跟着念；魔法能量要靠读准发音才能累积。`;
    for (let k = 0; k < (lines || []).length; k++) {
      const mic = $(`#bmLine${k} [data-read]`);
      if (mic) { mic.disabled = true; mic.dataset.blocked = '1'; }
    }
  }

  function renderLines() {
    const wrap = $('#bmLines'), st = slotState();
    wrap.innerHTML = lines.map((l, i) => `
      <li class="bm-line${st && st.lines[i] ? ' is-passed' : ''}" id="bmLine${i}">
        <div class="bm-line-main">
          <span class="bm-idx">${i + 1}</span>
          <div>
            <p class="bm-en">${l.t}</p>
            <p class="bm-zh">${l.zh}</p>
          </div>
        </div>
        <div class="bm-chips"></div>
        <p class="bm-heard" hidden></p>
        <div class="bm-line-actions">
          <button class="btn-mini" type="button" data-listen="${i}">🔊 听一遍</button>
          <button class="btn-mini bm-mic" type="button" data-read="${i}">🎙 我来读</button>
          <span class="bm-level" hidden><i></i></span>
        </div>
        <p class="bm-verdict"></p>
      </li>`).join('');
    lines.forEach((_, i) => paintChips(i));
  }

  async function selectSlot(k) {
    const p = P(), next = SP().get(petId, k);
    if (!p || !next) return;
    slot = k; info = next; session = {}; lines = null; rolled = false;
    $('#bmLearned').hidden = true;
    hint('');
    const note = $('#bmNote');
    note.hidden = true;
    note.textContent = '';
    $('#bmLines').innerHTML = '';
    $('#bmKicker').textContent = `Beast Magic · ${info.en} · Slot ${slot + 1} / ${SP().slotCount}`;
    $('#bmTitle').textContent = `教 ${p.beast(petId).name} 学「${info.spell}」`;
    syncSlots();
    note.hidden = false;
    note.textContent = `📖 正在取课文《${info.cn}》…`;
    try { lines = await loadStory(info.storyId); }
    catch { note.textContent = `😥 课文《${info.cn}》加载失败，稍后再试一次。`; return; }
    note.hidden = true;
    const st = slotState() || { level: 0 };
    const pet = p.beast(petId).name;
    const th = p.thresholds;
    const ladder = st.level >= p.maxLevel
      ? `这种魔法已经满级 <strong>Lv.${p.maxLevel}</strong>，去解锁下一本魔法书。`
      : st.level
        ? `已经会了 Lv.${st.level}：重读整篇，用本次平均正确度挑战 Lv.${st.level + 1}（需 ≥ <strong>${th[st.level]}%</strong>）。`
        : `整篇读完就学会 Lv.1，之后靠整篇平均正确度继续升级：` + th.slice(1).map((v, k) => `Lv.${k + 2} ≥${v}%`).join('、') + '。';
    $('#bmIntro').innerHTML = `把《${info.cn}》的 <strong>${lines.length}</strong> 句话完整读出来，<strong>${pet}</strong>的「<strong>${info.spell}</strong>」就会进步。`
      + `读准一个词 +${p.wordPt}⚡，读准一句 +${p.linePt}⚡，第一次读通直接补满 ${p.max}⚡。${ladder}`
      + `四种魔法共用一条能量槽，施展一次消耗 ${p.castCost}⚡。`;
    renderLines();
    degradeIfNoMic();
    syncEnergy();
  }

  async function open(id, k) {
    const p = P(), s = SP();
    const dlg = $('#beastMagicDialog');
    if (!p || !s || !dlg) return;
    const want = k == null || k < 0 ? p.currentSlot(id) : +k;
    petId = id;
    if (want < 0) return;
    if (!s.get(id, want)) return;
    if (!p.slotUnlocked(id, want)) {
      const prev = s.get(id, want - 1) || {};
      const b = br();
      if (b) b.toast(`🔒 先把「${prev.spell || '上一种魔法'}」升到 Lv.${p.maxLevel}，才会解锁这本魔法书`);
      return;
    }
    if (!dlg.open) dlg.showModal();
    await selectSlot(want);
  }

  function close() { const d = $('#beastMagicDialog'); if (d && d.open) d.close(); }

  function init() {
    const dlg = $('#beastMagicDialog');
    if (!dlg) return;
    dlg.addEventListener('click', e => {
      const chip = e.target.closest('[data-slot]');
      if (chip && busy < 0 && +chip.dataset.slot !== slot) { selectSlot(+chip.dataset.slot); return; }
      const listen = e.target.closest('[data-listen]');
      if (listen) {
        const i = +listen.dataset.listen, v = V();
        if (v && lines && lines[i]) v.speak(lines[i].t);
        return;
      }
      const read = e.target.closest('[data-read]');
      if (read && !read.disabled && lines) { readLine(+read.dataset.read); return; }
      if (e.target.closest('#bmAdvance') && !$('#bmAdvance').disabled) { tryAdvance(); return; }
      if (e.target.closest('#bmCast') && !$('#bmCast').disabled) {
        const r = P().castMagic(petId, slot);
        if (r && r.ok) close();
      }
    });
    dlg.addEventListener('close', () => { const v = V(); if (v) v.stop(); busy = -1; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.CoCoBeastMagic = { open, close, slot: () => slot, info: () => info, lines: () => lines };
})();
