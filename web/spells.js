/* ============================================================
   CoCo Orange · 神兽魔法书目
   课文全部取自魔法地图主课文（id 形如 lN_0NN，跳过 b/c 练习与 boss 节点），
   按地图出现顺序轮转分配给五只神兽：青龙拿第 1 篇、朱雀第 2 篇……第 6 篇回到青龙，
   于是每只神兽四种魔法，咒语名按课文剧情另起。
   本表是 SEQUENCE 顺序的一个快照：地图主课文增删后需同步这里，句数 n 同理。
   ============================================================ */
(() => {
  'use strict';

  const BEAST_ORDER = ['azure', 'vermilion', 'tiger', 'tortoise', 'qilin'];
  const SLOTS_PER_BEAST = 4;

  /* 地图主课文顺序 · 前 20 篇，即五只神兽 × 四种魔法 */
  const SEQUENCE = [
    'l1_001', 'l1_002', 'l1_003', 'l1_004', 'l1_005',
    'l1_006', 'l1_007', 'l1_008', 'l1_009', 'l1_010',
    'l2_001', 'l2_002', 'l2_003', 'l2_004', 'l2_005',
    'l2_006', 'l2_007', 'l2_008', 'l2_009', 'l2_010',
  ];

  /* cn/en/课文句数随表内联，神兽小屋不必为了显示名字去 fetch 地图数据 */
  const BOOKS = {
    l1_001: { cn: '魔法苹果', en: 'The Magic Apple', n: 4 },
    l1_002: { cn: '小猫咪', en: 'A Little Cat', n: 4 },
    l1_003: { cn: '颜色', en: 'Colors', n: 4 },
    l1_004: { cn: '我的家人', en: 'My Family', n: 4 },
    l1_005: { cn: '早上好', en: 'Good Morning', n: 4 },
    l1_006: { cn: '数字', en: 'Numbers', n: 4 },
    l1_007: { cn: '小狗', en: 'The Dog', n: 4 },
    l1_008: { cn: '公园', en: 'The Park', n: 4 },
    l1_009: { cn: '我的玩具', en: 'My Toys', n: 4 },
    l1_010: { cn: '晚安', en: 'Good Night', n: 4 },
    l2_001: { cn: '唱歌的小鸟', en: 'The Singing Bird', n: 3 },
    l2_002: { cn: '迷路的小猫', en: 'The Lost Kitten', n: 3 },
    l2_003: { cn: '彩虹桥', en: 'The Rainbow Bridge', n: 2 },
    l2_004: { cn: '勇敢的老鼠', en: 'The Brave Mouse', n: 3 },
    l2_005: { cn: '魔法花园', en: 'The Magic Garden', n: 2 },
    l2_006: { cn: '藏宝图', en: 'The Treasure Map', n: 2 },
    l2_007: { cn: '飞翔的风筝', en: 'The Flying Kite', n: 2 },
    l2_008: { cn: '困倦的小熊', en: 'The Sleepy Bear', n: 2 },
    l2_009: { cn: '善良的农夫', en: 'The Kind Farmer', n: 2 },
    l2_010: { cn: '月亮公主', en: 'The Moon Princess', n: 2 },
  };

  /* 每种魔法的咒语名与色相偏移：hue 施加在元素特效层，神兽本尊不变色 */
  const SPELLS = {
    l1_001: { spell: '万木生长', hue: 0 },
    l1_006: { spell: '数叶成阵', hue: 40 },
    l2_001: { spell: '藤梢鸣翠', hue: 130 },
    l2_006: { spell: '根络藏图', hue: 210 },

    l1_002: { spell: '焚天喷火', hue: 0 },
    l1_007: { spell: '赤羽逐日', hue: 40 },
    l2_002: { spell: '星火引路', hue: 130 },
    l2_007: { spell: '焰鸢掠空', hue: 210 },

    l1_003: { spell: '庚金刃风', hue: 0 },
    l1_008: { spell: '秋林裂风', hue: 40 },
    l2_003: { spell: '虹脊断云', hue: 130 },
    l2_008: { spell: '霜眠虎啸', hue: 210 },

    l1_004: { spell: '镇海波澜', hue: 0 },
    l1_009: { spell: '潮车戏浪', hue: 40 },
    l2_004: { spell: '潜渊夜行', hue: 130 },
    l2_009: { spell: '润田细雨', hue: 210 },

    l1_005: { spell: '厚土晶涌', hue: 0 },
    l1_010: { spell: '星野安眠', hue: 40 },
    l2_005: { spell: '花坞流金', hue: 130 },
    l2_010: { spell: '月台凝辉', hue: 210 },
  };

  const TABLE = {};
  BEAST_ORDER.forEach((beast, i) => {
    TABLE[beast] = [];
    for (let k = 0; k < SLOTS_PER_BEAST; k++) {
      const storyId = SEQUENCE[i + k * BEAST_ORDER.length];
      const book = BOOKS[storyId] || {};
      const sp = SPELLS[storyId] || {};
      TABLE[beast].push({
        slot: k, storyId,
        cn: book.cn || storyId, en: book.en || '', n: book.n || 4,
        spell: sp.spell || '神兽魔法', hue: sp.hue || 0,
      });
    }
  });

  window.CoCoSpells = {
    beasts: () => BEAST_ORDER,
    slotCount: SLOTS_PER_BEAST,
    table: beast => TABLE[beast] || [],
    get: (beast, slot) => (TABLE[beast] || [])[slot] || null,
    /* 每种魔法的等级门槛：索引即目标等级减一，读通全文后整篇平均正确度达标才升级 */
    maxLevel: 4,
    thresholds: [75, 75, 85, 92],
  };
})();
