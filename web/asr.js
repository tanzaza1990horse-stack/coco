/* ============================================================
   CoCoASR · 本地语音识别与词级对齐（魔法跟读与地图课堂共用）
   识别：自托管 transformers.js + whisper-tiny.en（WASM，运行时零外部请求）
   评分：目标与转写转成音素流后对齐（同音/近音/拆词按近似度给分），≥75% 视为读对；
   模型不可用时由调用方决定降级策略。
   仅本机运算：音频不上传、不落盘、无登录、无外部服务。
   ============================================================ */
(() => {
  'use strict';

  const PASS = 75;      // 句级通过线
  const FULL = 0.9;     // 词级视为完全读准

  /* 识别引擎可能把口语数字转写为阿拉伯数字（ten → 10），归一回单词再对齐 */
  const NUM = { 0: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'eleven', 12: 'twelve', 13: 'thirteen', 14: 'fourteen', 15: 'fifteen', 16: 'sixteen', 17: 'seventeen', 18: 'eighteen', 19: 'nineteen', 20: 'twenty', 30: 'thirty', 40: 'forty', 50: 'fifty', 60: 'sixty', 70: 'seventy', 80: 'eighty', 90: 'ninety' };
  const norm = t => String(t).toLowerCase().replace(/[^a-z0-9\s']/g, ' ').replace(/\b\d{1,3}\b/g, d => NUM[d] || [...d].map(c => NUM[c] || c).join(' ')).replace(/\s+/g, ' ').trim();
  const words = t => norm(t).split(' ').filter(Boolean);

  /* chips（可见词块）→ 对齐用 token 序列，并记录每个 token 属于第几块 */
  function tokenize(chips) {
    const target = [], chipOf = [];
    chips.forEach((c, i) => words(c).forEach(tk => { target.push(tk); chipOf.push(i); }));
    return { target, chipOf };
  }

  /* ASR 会把念对的词“纠正”成高频近形词（bus→boss、boat→bolt、slick→lix），
     所以逐词按相似度给分：整句精确匹配等于把模型的语言先验算成孩子的发音错误 */
  const EQ = { u: 'you', r: 'are', th: 'the', y: 'why', im: 'am', ur: 'your', cant: 'cannot' };
  const lex = t => EQ[t] || t;
  function dist(a, b) {
    if (Math.abs(a.length - b.length) > 3) return 9;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++)
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  function sim(a, b) {
    if (!a || !b) return 0;
    if (lex(a) === lex(b)) return 1;
    if (a.length < 3 || b.length < 3) return 0;
    return Math.max(0, 1 - dist(a, b) / Math.max(a.length, b.length));
  }
  /* Needleman-Wunsch：目标词必须被覆盖，多说/漏说的词按 0 分跳过 */
  function align(target, said) {
    const n = target.length, m = said.length;
    const dp = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
    const bk = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
    for (let i = 1; i <= n; i++) bk[i][0] = 1;
    for (let j = 1; j <= m; j++) bk[0][j] = 2;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      const sub = dp[i - 1][j - 1] + sim(target[i - 1], said[j - 1]);
      const up = dp[i - 1][j], left = dp[i][j - 1];
      if (sub >= up && sub >= left) { dp[i][j] = sub; bk[i][j] = 0; }
      else if (up >= left) { dp[i][j] = up; bk[i][j] = 1; }
      else { dp[i][j] = left; bk[i][j] = 2; }
    }
    const credit = new Array(n).fill(0);
    let i = n, j = m, guard = n + m + 2;
    while (i > 0 && guard--) {
      const b = bk[i][j];
      if (b === 0) { credit[i - 1] = sim(target[i - 1], said[j - 1]); i--; j--; }
      else if (b === 1) i--;
      else j--;
    }
    return { pct: n ? Math.round(dp[n][m] / n * 100) : 0, credit };
  }
  /* ---------------- 音素对齐：按「读音」而不是「拼写」比对 ----------------
     Whisper 会把念对的词纠正成近形词（bus→boss、boat→bolt），也会把复合词拆碎
     （woodchuck→wood chug）。逐词比字符串等于把模型的语言先验算成孩子的发音错误。
     这里把目标与转写都过同一条粗 G2P 变成音素流再对齐：系统性误差互相抵消，
     同音词/拆词/近音自然拿到高分，而念错、念半句、静音仍然低分。 */
  const PHON = { the: 'D S', a: 'S', an: 'a n', of: 'o v', to: 't u', and: 'a n d', or: 'O r',
    is: 'I z', was: 'w o z', were: 'w R', be: 'b i', been: 'b I n', you: 'j u', i: 'a i', he: 'h i',
    she: 'S i', we: 'w i', they: 'D e i', my: 'm a i', by: 'b a i', one: 'w V n', once: 'w V n s',
    two: 't u', who: 'h u', do: 'd u', does: 'd V z', come: 'k V m', some: 's V m', love: 'l V v',
    move: 'm u v', what: 'w o t', want: 'w o n t', water: 'w o t R', would: 'w U d', could: 'k U d',
    should: 'S U d', wood: 'w U d', good: 'g U d', book: 'b U k', look: 'l U k', foot: 'f U t',
    put: 'p U t', full: 'f U l', pull: 'p U l', bear: 'b e R', pear: 'p e R', wear: 'w e R',
    know: 'n o', show: 'S o', low: 'l o', slow: 's l o', own: 'o n', grow: 'g r o', throw: 'T r o',
    though: 'D o', through: 'T r u', thought: 'T o t', bought: 'b o t', caught: 'k o t',
    laugh: 'l a f', enough: 'I n V f', young: 'j V N', touch: 't V tʃ', much: 'm V tʃ', such: 's V tʃ',
    busy: 'b I z i', build: 'b I l d', built: 'b I l t', friend: 'f r e n d', said: 's e d',
    says: 's e z', again: 'S g e n', any: 'e n i', many: 'm e n i', women: 'w I m I n',
    island: 'a i l S n d', listen: 'l I s S n', castle: 'k a s S l', often: 'o f S n',
    four: 'f O r', your: 'j O r', sure: 'S O r', sugar: 'S U g R', ocean: 'o S S n',
    special: 's p e S S l', nation: 'n e i S S n', station: 's t e i S S n', question: 'k w e s tʃ S n',
    measure: 'm e Z R', pleasure: 'p l e Z R', vision: 'v I Z S n', usual: 'j u Z u S l',
    machine: 'm S S i n', chef: 'S e f', school: 's k u l', scheme: 's k i m', stomach: 's t V m S k',
    character: 'k a r S k t R', echo: 'e k o', anchor: 'a N k R', monarch: 'm o n S k',
    queue: 'k j u', unique: 'j u n i k', antique: 'a n t i k', quit: 'k w I t', quick: 'k w I k',
    queen: 'k w i n', guess: 'g e s', guide: 'g a i d', guitar: 'g I t a r', guard: 'g a r d',
    guest: 'g e s t', get: 'g e t', give: 'g I v', gift: 'g I f t', girl: 'g R l',
    giant: 'dʒ a i S n t', gym: 'dʒ I m', page: 'p e i dʒ', cage: 'k e i dʒ', change: 'tʃ e i n dʒ',
    large: 'l a r dʒ', edge: 'e dʒ', bridge: 'b r I dʒ', judge: 'dʒ V dʒ', badge: 'b a dʒ',
    orange: 'o r I n dʒ', engine: 'e n dʒ I n', imagine: 'I m a dʒ I n', magic: 'm a dʒ I k',
    gentle: 'dʒ e n t S l', gesture: 'dʒ e s tʃ R', ginger: 'dʒ I n dʒ R', genius: 'dʒ i n i S s',
    gene: 'dʒ i n', gem: 'dʒ e m', jest: 'dʒ e s t', jet: 'dʒ e t', jelly: 'dʒ e l i',
    jeep: 'dʒ i p', jeans: 'dʒ i n z', cheese: 'tʃ i z', chief: 'tʃ i f', child: 'tʃ a i l d',
    children: 'tʃ I l d r S n', chicken: 'tʃ I k I n', church: 'tʃ R tʃ', chair: 'tʃ e R',
    choose: 'tʃ u z', chose: 'tʃ o z', christmas: 'k r I s m S s', ache: 'e i k',
    headache: 'h e d e i k', parachute: 'p a r S S u t', niche: 'n i S', quiche: 'k i S',
    cache: 'k a S', schedule: 's k e dʒ u l', scholar: 's k o l R', chaos: 'k e i o s',
    choir: 'k w a i R', chord: 'k O r d', chore: 'tʃ O r', chronic: 'k r o n I k',
    epoch: 'e p o k', technical: 't e k n I k l', technique: 't e k n i k', mechanic: 'm S k a n I k',
    mechanism: 'm e k S n I z S m', economy: 'I k o n S m i', ecology: 'I k o l S dʒ i',
    yacht: 'j o t', language: 'l a N g w I d Z', colonel: 'k R n l', pretty: 'p r I t i',
    great: 'g r e i t', break: 'b r e i k', steak: 's t e i k', heart: 'h a r t', earth: 'R T',
    learn: 'l R n', earn: 'R n', early: 'R l i', search: 's R tʃ', dear: 'd I R', hear: 'h I R',
    near: 'n I R', fear: 'f I R', year: 'j I R', clear: 'k l I R', field: 'f i l d', yield: 'j i l d',
    shield: 'S i l d', piece: 'p i s', niece: 'n i s', pierce: 'p I R s', fierce: 'f I R s',
    science: 's a i S n s', quiet: 'k w a i S t', diary: 'd a i S r i', lion: 'l a i S n',
    prior: 'p r a i R', trial: 't r a i S l', via: 'v a i S', media: 'm i d i S', radio: 'r e i d i o',
    video: 'v I d i o', patio: 'p a t i o', ratio: 'r e i S i o', pioneer: 'p a i S n I R',
    poet: 'p o S t', poem: 'p o S m', going: 'g o I N', doing: 'd u I N', being: 'b i I N',
    seeing: 's i I N', ski: 's k i', skiing: 's k i I N', taxi: 't a k s i', exit: 'e g z I t',
    exist: 'I g z I s t', example: 'I g z a m p S l', exam: 'I g z a m', exhaust: 'I g z O s t',
    exhibit: 'I g z I b I t', exotic: 'I g z o t I k', anxiety: 'a N z a i S t i', anxious: 'a N k S S s',
    luxury: 'l V k S R i', six: 's I k s', sixth: 's I k s T', sick: 's I k', sheik: 'S i k',
    sheep: 'S i p', slick: 's l I k', slime: 's l a i m', snails: 's n e i l z', sells: 's e l z',
    seashells: 's i S e l z', seashore: 's i S O r', shells: 'S e l z', shell: 'S e l',
    bus: 'b V s', boss: 'b o s', boat: 'b o t', bolt: 'b o l t', toy: 't O i',
    pig: 'p I g', wig: 'w I g', big: 'b I g', hat: 'h a t', cat: 'k a t',
    pen: 'p e n', pans: 'p a n z', pens: 'p e n z', red: 'r e d', blue: 'b l u',
    fuzzy: 'f V z i', wuzzy: 'w V z i', picked: 'p I k t', pickled: 'p I k S l d',
    peppers: 'p e p R z', pepper: 'p e p R', piper: 'p a i p R', peter: 'p i t R',
    peck: 'p e k', pack: 'p a k', whether: 'w e D R', weather: 'w e D R', fine: 'f a i n',
    not: 'n o t', woodchuck: 'w U d tʃ V k', chuck: 'tʃ V k', chug: 'tʃ V g',
    how: 'h aʊ', in: 'I n', fish: 'f I S', fresh: 'f r e S', fried: 'f r a i d',
    scream: 's k r i m', ice: 'a i s', cream: 'k r i m', use: 'j u z',
    legs: 'l e g z', line: 'l a i n', tig: 't I g', wazie: 'w o z i', sheet: 'S i t' };
  const D3 = { tch: ['tʃ'], dge: ['dʒ'], sch: ['s', 'k'], ear: ['I', 'R'], air: ['e', 'R'], are: ['e', 'R'],
    ore: ['O', 'r'], ure: ['U', 'R'], ire: ['a i', 'R'], our: ['aʊ', 'R'], oar: ['O', 'r'], eer: ['I', 'R'], ere: ['I', 'R'] };
  const D2 = { sh: ['S'], ch: ['tʃ'], th: ['T'], ph: ['f'], ck: ['k'], ng: ['N'], qu: ['k', 'w'], wh: ['w'],
    ee: ['i'], ea: ['i'], oo: ['u'], ou: ['aʊ'], ow: ['aʊ'], ai: ['e i'], ay: ['e i'], oa: ['o'], oy: ['O i'], oi: ['O i'],
    au: ['O'], aw: ['O'], ew: ['u'], ue: ['u'], ui: ['u'], ie: ['a i'], ei: ['e i'], ey: ['e i'],
    ir: ['R'], er: ['R'], ur: ['R'], or: ['O'], ar: ['a'], ed: ['d'], es: ['z'], le: ['S', 'l'],
    ll: ['l'], ss: ['s'], tt: ['t'], pp: ['p'], bb: ['b'], dd: ['d'], gg: ['g'], mm: ['m'], nn: ['n'], ff: ['f'], rr: ['r'], zz: ['z'], cc: ['k'], kk: ['k'] };
  const LONG = { a: 'e i', e: 'i', i: 'a i', o: 'o', u: 'u' };
  const SHORT = { a: 'a', e: 'e', i: 'I', o: 'o', u: 'V' };
  const VOICED_TH = /^(the|this|that|these|those|they|them|then|than|whether|weather|with|there|their|thus)$/;
  function phonWord(w0) {
    let w = String(w0).toLowerCase().replace(/[^a-z']/g, '');
    if (!w) return [];
    if (PHON[w]) return PHON[w].split(' ');
    w = w.replace(/'s$/, 'z').replace(/'re$/, 'r').replace(/'ll$/, 'l').replace(/'ve$/, 'v').replace(/'d$/, 'd').replace(/n't$/, 'nt').replace(/'/g, '');
    if (PHON[w]) return PHON[w].split(' ');
    const magicE = /[^aeiou]e$/.test(w) && w.length > 2;
    if (magicE) w = w.slice(0, -1);
    const out = [];
    let i = 0;
    while (i < w.length) {
      const three = w.slice(i, i + 3), two = w.slice(i, i + 2), c = w[i], next = w[i + 1] || '';
      if (D3[three]) { out.push(...D3[three]); i += 3; continue; }
      if (two === 'th') { out.push(VOICED_TH.test(w0) ? 'D' : 'T'); i += 2; continue; }
      if (two === 'ou' && /^(would|could|should)$/.test(w0)) { out.push('U'); i += 2; continue; }
      if (two === 'oo' && /^(book|look|good|wood|foot|cook|hook|took|shook|brook)$/.test(w0)) { out.push('U'); i += 2; continue; }
      if (two === 'ow' && /^(know|show|low|slow|own|bowl|grow|throw|though|blow|flow|glow|snow)$/.test(w0)) { out.push('o'); i += 2; continue; }
      if (D2[two]) {
        if (two === 'ed') { const p = w[i - 1]; out.push(...(p === 't' || p === 'd' ? ['I', 'd'] : ['d'])); i += 2; continue; }
        if (two === 'es') { out.push(...(/[sz]$|sh$|ch$|x$/.test(w.slice(0, i)) ? ['I', 'z'] : ['z'])); i += 2; continue; }
        if (two === 'le' && i === w.length - 2 && !/[aeiou]/.test(w[i - 1] || '')) { out.push('S', 'l'); i += 2; continue; }
        if (two === 'ie' && i === w.length - 2) { out.push('a i'); i += 2; continue; }
        out.push(...D2[two]); i += 2; continue;
      }
      if (c === 'c') { out.push(/[eiy]/.test(next) ? 's' : 'k'); i++; continue; }
      if (c === 'g') { out.push(/[eiy]/.test(next) && !/^(get|give|gift|girl|gear|geese|goose)/.test(w0) ? 'dʒ' : 'g'); i++; continue; }
      if (c === 'x') { out.push('k', 's'); i++; continue; }
      if (c === 'y') { out.push(i === 0 ? 'j' : 'i'); i++; continue; }
      if (c === 's') { out.push(/[aeiou]/.test(w[i - 1] || '') && /[aeiou]/.test(next) ? 'z' : 's'); i++; continue; }
      if (/[aeiou]/.test(c)) {
        const closed = !/[aeiou]/.test(next) && i + 1 < w.length && !/[aeiou]/.test(w[i + 1] || '') && (i + 2 >= w.length || !/[aeiou]/.test(w[i + 2] || ''));
        out.push(magicE && closed ? LONG[c] : SHORT[c]); i++; continue;
      }
      if (out.length && out[out.length - 1] === c) { i++; continue; }
      out.push(c); i++;
    }
    return out;
  }
  const VOWELS = new Set(['a', 'e', 'i', 'I', 'o', 'u', 'U', 'V', 'R', 'S', 'O', 'a i', 'e i', 'O i', 'aʊ']);
  const PAIRS = [['p', 'b'], ['t', 'd'], ['k', 'g'], ['f', 'v'], ['s', 'z'], ['S', 'Z'], ['T', 'D'], ['tʃ', 'dʒ'],
    ['m', 'n'], ['n', 'N'], ['l', 'r'], ['w', 'j'], ['i', 'I'], ['u', 'U'], ['e', 'a'], ['o', 'O'], ['V', 'a'], ['R', 'S'],
    ['e i', 'e'], ['a i', 'a'], ['aʊ', 'o'], ['O i', 'O'], ['I', 'S'], ['e', 'S'], ['a', 'S'], ['V', 'S'], ['o', 'S'],
    ['U', 'S'], ['u', 'S'], ['i', 'S'], ['D', 'T'], ['Z', 'S'], ['tʃ', 'S'], ['dʒ', 'Z'], ['j', 'i'], ['w', 'u'], ['r', 'R']];
  const pairKey = new Set(PAIRS.flatMap(([a, b]) => [a + '|' + b, b + '|' + a]));
  function psim(a, b) {
    if (a === b) return 1;
    if (pairKey.has(a + '|' + b)) return 0.7;
    const av = VOWELS.has(a), bv = VOWELS.has(b);
    if (av && bv) return 0.4;
    if (!av && !bv) return 0.15;
    return 0;
  }
  function alignPhon(target, said) {
    const n = target.length, m = said.length;
    const dp = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
    const bk = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
    for (let i = 1; i <= n; i++) bk[i][0] = 1;
    for (let j = 1; j <= m; j++) bk[0][j] = 2;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      const sub = dp[i - 1][j - 1] + psim(target[i - 1], said[j - 1]);
      const up = dp[i - 1][j], left = dp[i][j - 1];
      if (sub >= up && sub >= left) { dp[i][j] = sub; bk[i][j] = 0; }
      else if (up >= left) { dp[i][j] = up; bk[i][j] = 1; }
      else { dp[i][j] = left; bk[i][j] = 2; }
    }
    const credit = new Array(n).fill(0);
    let i = n, j = m, guard = n + m + 2;
    while (i > 0 && guard--) {
      const b = bk[i][j];
      if (b === 0) { credit[i - 1] = psim(target[i - 1], said[j - 1]); i--; j--; }
      else if (b === 1) i--;
      else j--;
    }
    return { pct: n ? Math.round(dp[n][m] / n * 100) : 0, credit };
  }
  /* 词块 + 转写 → 句级正确度与每个词块的得分（音素流对齐） */
  function judge(chips, transcript) {
    const { target, chipOf } = tokenize(chips);
    const said = words(transcript);
    const spans = target.map(t => phonWord(t));
    const tStream = spans.flat();
    const r = alignPhon(tStream, said.flatMap(phonWord));
    let off = 0;
    const credit = spans.map(sp => {
      const len = sp.length;
      let sum = 0;
      for (let k = 0; k < len; k++) sum += r.credit[off + k] || 0;
      off += len;
      return len ? sum / len : 0;
    });
    const per = new Array(chips.length).fill(0);
    credit.forEach((c, ti) => { per[chipOf[ti]] = Math.max(per[chipOf[ti]] || 0, c); });
    return { pct: r.pct, credit, per, target, chipOf, said };
  }
  /* 从若干候选里挑「孩子最可能在念的那个」：候选词与所说词的最高相似度 */
  function closest(cands, said) {
    let pick = { text: '', sc: 0 };
    cands.forEach(c => {
      const t = words(c.text);
      const sc = t.length ? Math.max(...t.map(x => Math.max(...said.map(y => sim(x, y)), 0))) : 0;
      if (sc > pick.sc) pick = { text: c.text, sc, ref: c };
    });
    return pick;
  }

  /* ---------------- Whisper 加载（模型与运行时均自托管） ---------------- */
  const state = { promise: null, failed: false, note: '' };
  /* 模型落盘缓存名：换模型或改分片切法时一并改掉，否则老用户会一直命中旧缓存 */
  const DISK_CACHE = 'coco-whisper-v1';
  const MERGED_NAME = 'decoder_model_merged_quantized.onnx';

  /* ---------------- 弱设备门控 ----------------
     51MB 权重加上推理峰值会顶穿手机浏览器给单个标签页的内存上限，华为上的表现就是听读时页面被系统关掉。
     deviceMemory 只分档（6GB 的机器也报 4），拿它当唯一判据必然误伤，所以主判据换成「上次是不是死在加载/识别里」：
     正常离开页面会写下 idle 留痕，渲染进程被强杀时 JS 来不及留痕，下次进来就看到上轮停在 load 或 run。
     攒够两次就把语音打分关掉（朗读、点选都不受影响），家长可用 ?asr=on 强行恢复。 */
  const GUARD_KEY = 'coco-asr-guard-v1';
  const STRIKES = 2;
  let guard = {};
  try { guard = JSON.parse(localStorage.getItem(GUARD_KEY) || '{}') || {}; } catch { guard = {}; }
  if (guard.phase === 'load' || guard.phase === 'run') {
    guard.kills = (guard.kills || 0) + 1;
    if (guard.kills >= STRIKES) guard.off = true;
    /* 记账后立刻归位，否则同一次崩溃会被后面每次刷新重复计数 */
    guard.phase = 'idle';
  }
  if (guard.phase == null) guard.phase = 'idle';
  /* 手动开关：?asr=off 强制只点选，?asr=on 忽略历史崩溃重新启用 */
  const FORCE = (new URLSearchParams(location.search).get('asr') || '').toLowerCase();
  if (FORCE === 'on') { guard.off = false; guard.kills = 0; }
  const flush = () => { try { localStorage.setItem(GUARD_KEY, JSON.stringify(guard)); } catch { /* 隐私模式下只剩内存判据 */ } };
  flush();
  const mark = p => { guard.phase = p; flush(); };
  addEventListener('pagehide', () => { if (guard.phase === 'load' || guard.phase === 'run') mark('idle'); });
  function heavy() {
    if (FORCE === 'off') return { ok: false, why: '已按 ?asr=off 关闭语音打分' };
    if (guard.off) return { ok: false, why: '这台设备上次加载听取模型时页面被系统关掉了，已停用语音打分' };
    const mem = navigator.deviceMemory || 0;
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') && mem && mem <= 2) {
      return { ok: false, why: '这台手机运行内存偏小，已停用语音打分' };
    }
    if (navigator.connection && navigator.connection.saveData) return { ok: false, why: '系统开着省流量，先不下 51MB 听取模型' };
    return { ok: true, why: mem ? `本机内存约 ${mem}GB` : '取不到内存参数，按可用处理' };
  }

  function init() {
    if (!state.promise) {
      const gate = heavy();
      if (!gate.ok) { state.note = gate.why; return Promise.reject(new Error('gated: ' + gate.why)); }
      state.promise = (async () => {
        mark('load');
        const { pipeline, env } = await import(new URL('assets/vendor/transformers.min.js', document.baseURI).href);
        env.allowRemoteModels = false;
        env.allowLocalModels = true;
        env.localModelPath = new URL('assets/whisper/', document.baseURI).href;
        env.backends.onnx.wasm.wasmPaths = new URL('assets/vendor/', document.baseURI).href;
        env.backends.onnx.wasm.numThreads = 1;
        /* decoder 单文件超 Cloudflare 静态资源 25MiB 上限，拆成两片在此拼回。
           原先两片各 arrayBuffer 再拼成一个大 Uint8Array，同一份权重瞬时堆里存在三份，
           手机浏览器就是在这一步被系统杀掉渲染进程，所以改走 Blob 视图（只持引用、不合并）。 */
        const base = new URL('assets/whisper/whisper-tiny.en/onnx/', document.baseURI).href;
        const mergedBlob = async () => {
          const parts = [];
          for (const n of ['decoder.part0', 'decoder.part1']) {
            const r = await fetch(base + n);
            if (!r.ok) throw new Error('model part missing: ' + n);
            parts.push(await r.blob());
          }
          return new Blob(parts, { type: 'application/octet-stream' });
        };
        /* 51MB 权重只在本机磁盘存一份，重进页面不再重新下载与重新分配。
           transformers.js 里 customCache 与 useBrowserCache 互斥（前者启用后不再看后者），
           所以由 customCache 直接代理 Cache API。 */
        let disk = null;
        try { if (typeof caches !== 'undefined') disk = await caches.open(DISK_CACHE); } catch { disk = null; }
        env.useBrowserCache = false;
        env.useCustomCache = true;
        env.customCache = {
          async match(url) {
            const u = String(url);
            if (!u.endsWith(MERGED_NAME)) return disk ? disk.match(u).catch(() => undefined) : undefined;
            if (disk) {
              const hit = await disk.match(u).catch(() => undefined);
              if (hit) return hit;
            }
            const blob = await mergedBlob();
            /* 显式给出长度：读取端按 Content-Length 一次分配，否则会按分片反复扩容复制整份权重 */
            const head = { 'Content-Type': 'application/octet-stream', 'Content-Length': String(blob.size) };
            if (disk) disk.put(u, new Response(blob, { headers: head })).catch(() => {});
            return new Response(blob, { headers: head });
          },
          async put(url, res) {
            if (!disk) return;
            const u = String(url);
            if (u.endsWith(MERGED_NAME)) return;   // 两片已在磁盘上，合并体不再存第二份
            try { await disk.put(u, res); } catch { /* 配额不够就不缓存，不影响本次加载 */ }
          },
        };
        return pipeline('automatic-speech-recognition', 'whisper-tiny.en', {
          quantized: true,
          device: 'wasm',
          progress_callback: p => {
            if (p.status === 'progress' && p.total) state.note = `听取模型加载 ${Math.round(p.loaded / p.total * 100)}%`;
          },
        });
      })().then(pipe => { mark('idle'); return pipe; })
        .catch(err => {
          mark('idle');
          state.failed = true;
          console.warn('[coco] Whisper 加载失败:', err && err.message || err);
          throw err;
        });
    }
    return state.promise;
  }
  async function transcribe(blob) {
    const asr = await init();
    const buf = await blob.arrayBuffer();
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    let audio;
    try { audio = await ctx.decodeAudioData(buf); } finally { ctx.close().catch(() => {}); }
    const off = new OfflineAudioContext(1, Math.max(1600, Math.ceil(audio.duration * 16000)), 16000);
    const src = off.createBufferSource();
    src.buffer = audio; src.connect(off.destination); src.start();
    const rendered = await off.startRendering();
    /* 推理期才是内存真正见顶的一段，留痕范围要盖住它，不然崩溃现场落在 idle 上就记不到 */
    mark('run');
    let out;
    try { out = await asr(rendered.getChannelData(0)); } finally { mark('idle'); }
    return String(out.text || '').trim();
  }
  /* blob → 转写 → 判定（识别失败返回 null，由调用方降级） */
  async function hear(blob, chips) {
    try {
      const t = await transcribe(blob);
      if (!t) return null;
      return Object.assign(judge(chips, t), { transcript: t });
    } catch { return null; }
  }

  /* ---------------- 一次性收音（音量驱动自动收尾，供地图课堂使用） ---------------- */
  const canMic = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  function capture(opts) {
    const o = opts || {};
    const maxMs = o.maxMs || 5000, idleMs = o.idleMs || 900, leadMs = o.leadMs || 450;
    return new Promise((resolve, reject) => {
      if (!canMic()) { reject(new Error('no-mic')); return; }
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
        .then(stream => {
          let rec, buf = [], done = false, timer = null, poll = null, started = 0, lastLoud = 0;
          const AC = window.AudioContext || window.webkitAudioContext;
          const actx = AC ? new AC() : null;
          const tick = v => { try { o.onLevel && o.onLevel(v); } catch { /* noop */ } };
          const stop = () => {
            if (done) return;
            done = true;
            clearTimeout(timer); clearInterval(poll);
            try { rec && rec.state !== 'inactive' && rec.stop(); } catch { /* noop */ }
            stream.getTracks().forEach(t => { try { t.stop(); } catch { /* noop */ } });
            actx && actx.close && actx.close().catch(() => {});
            tick(0);
          };
          try { rec = new MediaRecorder(stream); } catch (e) { stop(); reject(e); return; }
          rec.ondataavailable = e => { if (e.data && e.data.size) buf.push(e.data); };
          rec.onstop = () => {
            const blob = new Blob(buf, { type: (rec.mimeType || 'audio/webm') });
            buf = [];
            blob.size ? resolve(blob) : reject(new Error('empty'));
          };
          rec.onerror = e => { stop(); reject(e); };
          if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
          if (actx) {
            const srcNode = actx.createMediaStreamSource(stream);
            const an = actx.createAnalyser();
            an.fftSize = 512;
            srcNode.connect(an);
            const data = new Uint8Array(an.frequencyBinCount);
            poll = setInterval(() => {
              an.getByteTimeDomainData(data);
              let peak = 0;
              for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i] - 128) / 128);
              tick(peak);
              const now = performance.now();
              if (peak > 0.06) lastLoud = now;
              /* 说完了就收：起音后连续 idleMs 静音，或超过 maxMs */
              if (started && now - started > leadMs && now - lastLoud > idleMs) stop();
            }, 60);
          }
          started = performance.now(); lastLoud = started;
          rec.start();
          timer = setTimeout(stop, maxMs);
        })
        .catch(err => reject(err));
    });
  }

  window.CoCoASR = {
    PASS, FULL, norm, words, tokenize, sim, dist, align, judge, closest,
    init, transcribe, hear, capture, canMic, heavy,
    get guard() { return Object.assign({}, guard); },
    get failed() { return state.failed; },
    get note() { return state.note; },
    get promise() { return state.promise; },
  };
})();
