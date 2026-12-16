/* ============================================================
   CoCo Orange · 神兽学魔法
   朗读地图课文《魔法苹果》(l1_001) 的四句话，用读音准确度积累魔法能量：
   读准一个单词 +1⚡，读准一句话 +10⚡，四句全读通即学会一级魔法并补满 100⚡。
   能量记在每只神兽身上（coco-pets-v1），施法一次消耗 50⚡，动画由 BeastFX 负责。
   识别全部在本机完成（CoCoASR + 自托管 Whisper），录音不上传。
   ============================================================ */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const A = () => window.CoCoASR || null;
  const V = () => window.CoCoVoice || null;
  const P = () => window.CoCoPets || null;
  const br = () => window.CoCoBridge || null;

  const STORY_ID = 'l1_001';
  const STORY_TITLE = '魔法苹果';

  let lines = null;      /* [{ t, zh, words: [] }] */
  let petId = null;
  let busy = -1;         /* 正在录音/评分的句子序号 */
  let session = null;    /* 本次朗读的临时命中记录，用于逐词上色 */

  /* 课文取自地图数据，避免同一篇故事存两份 */
  async function loadStory() {
    const res = await fetch('assets/map/mapdata.json?v=20261213-8');
    if (!res.ok) throw new Error('mapdata ' + res.status);
    const data = await res.json();
    const story = (data.levels || []).flatMap(l => l.stories || []).find(s => s.id === STORY_ID);
    if (!story || !(story.paras || []).length) throw new Error('story missing');
    const asr = A();
    return story.paras.map(p => ({ t: p.t, zh: p.zh || '', words: asr ? asr.words(p.t) : String(p.t).toLowerCase().split(/\s+/) }));
  }

  function magicOf() { const p = P(); return p && petId ? p.magic(petId) : null; }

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

  function syncEnergy() {
    const m = magicOf();
    if (!m || !lines) return;
    const done = m.lines.filter(Boolean).length;
    $('#bmEnergy').textContent = `${m.energy} / ${P().max} ⚡`;
    $('#bmEnergyFill').style.width = m.energy + '%';
    $('#bmProgress').innerHTML = m.level >= 1
      ? `✅ 已学会一级魔法 · 四句全读通 · 施展过 <strong>${m.casts}</strong> 次`
      : `已读准 <strong>${done}</strong> / ${lines.length} 句 · 四句全读通就学会一级魔法`;
    const cast = $('#bmCast');
    cast.hidden = m.level < 1;
    cast.disabled = m.energy < P().castCost;
    cast.textContent = `🪄 施展魔法（-${P().castCost}⚡）`;
    const lack = $('#bmLack');
    lack.hidden = !(m.level >= 1 && m.energy < P().castCost);
    if (!lack.hidden) lack.textContent = `⚡ 能量还差 ${P().castCost - m.energy} 点，再读一遍课文就能补满。`;
    if (petId) { const p = P(); p.refresh(petId); }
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
    const res = p.grantEnergy(petId, hitWords, lineOK ? i : null);
    const gained = p.magic(petId).energy - before;
    const heard = $(`#bmLine${i} .bm-heard`);
    if (heard) { heard.hidden = false; heard.textContent = `🎧 我听到：${r.transcript}`; }
    if (lineOK) {
      verdict(i, `✅ 正确度 ${r.pct}% · 读准 ${hitWords}/${line.words.length} 词 · +${gained}⚡`, 'good');
      const b = br(); if (b) b.sfx.star();
    } else {
      const hard = line.words.filter((w, k) => (r.per[k] || 0) < asr.FULL);
      verdict(i, `💫 正确度 ${r.pct}% · +${gained}⚡ · 把 ${hard.slice(0, 4).join('、') || '每个词'} 再读清楚一点`, 'bad');
      const b = br(); if (b) b.sfx.click();
    }
    syncEnergy();
    if (res && res.learned) celebrate();
  }

  function celebrate() {
    const p = P(), b = br();
    const name = p.beast(petId).name;
    const spell = window.BeastFX ? window.BeastFX.name(petId) : '神兽魔法';
    if (b) { b.confetti(130); b.sfx.win(); b.toast(`🪄 ${name} 学会了「${spell}」！魔法能量补满 ${p.max}⚡`); }
    $('#bmLearned').hidden = false;
    $('#bmLearned').innerHTML = `🎉 <strong>${name}</strong> 完整读出了《${STORY_TITLE}》，学会一级魔法「<strong>${spell}</strong>」，能量补满 ${p.max}⚡！施展一次消耗 ${p.castCost}⚡。`;
  }

  function degradeIfNoMic() {
    const asr = A();
    if (asr && asr.canMic()) return;
    const note = $('#bmNote');
    note.hidden = false;
    note.textContent = '🔇 这台设备用不了麦克风，可以点「听一遍」跟着念；魔法能量要靠读准发音才能累积。';
    for (let k = 0; k < (lines || []).length; k++) {
      const mic = $(`#bmLine${k} [data-read]`);
      if (mic) { mic.disabled = true; mic.dataset.blocked = '1'; }
    }
  }

  function renderLines() {
    const wrap = $('#bmLines');
    wrap.innerHTML = lines.map((l, i) => `
      <li class="bm-line" id="bmLine${i}">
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

  async function open(id) {
    const p = P();
    if (!p) return;
    petId = id;
    session = {};
    const dlg = $('#beastMagicDialog');
    const note = $('#bmNote');
    if (!lines) {
      note.hidden = false; note.textContent = '📖 正在取课文《魔法苹果》…';
      try { lines = await loadStory(); }
      catch { note.hidden = false; note.textContent = '😥 课文《魔法苹果》加载失败，稍后再试一次。'; return; }
      note.hidden = true;
    }
    const b = p.beast(id);
    $('#bmKicker').textContent = `Beast Magic · Level 1 · The Magic Apple`;
    $('#bmTitle').textContent = `教 ${b.name} 学魔法`;
    $('#bmIntro').innerHTML = `把《${STORY_TITLE}》四句话完整读出来，<strong>${b.name}</strong>就学会一级魔法「<strong>${window.BeastFX ? window.BeastFX.name(id) : '神兽魔法'}</strong>」。读准一个词 +${p.wordPt}⚡，读准一句 +${p.linePt}⚡，全文读通直接补满 ${p.max}⚡；施法一次消耗 ${p.castCost}⚡。`;
    $('#bmLearned').hidden = true;
    renderLines();
    degradeIfNoMic();
    syncEnergy();
    if (!dlg.open) dlg.showModal();
  }

  function close() { const d = $('#beastMagicDialog'); if (d && d.open) d.close(); }

  function init() {
    const dlg = $('#beastMagicDialog');
    if (!dlg) return;
    dlg.addEventListener('click', e => {
      const listen = e.target.closest('[data-listen]');
      if (listen) {
        const i = +listen.dataset.listen, v = V();
        if (v && lines) v.speak(lines[i].t);
        return;
      }
      const read = e.target.closest('[data-read]');
      if (read && !read.disabled) { readLine(+read.dataset.read); return; }
      if (e.target.closest('#bmCast') && !$('#bmCast').disabled) {
        const p = P();
        const r = p.castMagic(petId);
        if (r && r.ok) close();
      }
    });
    dlg.addEventListener('close', () => { const v = V(); if (v) v.stop(); busy = -1; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.CoCoBeastMagic = { open, close, storyTitle: STORY_TITLE, lines: () => lines };
})();
