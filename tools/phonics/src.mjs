/* 拼读岛源数据 · 阶段一（听说）3 课 + 阶段二（字母与音）5 课
   课程骨架取自英国教育部 Letters and Sounds（DfE/HMT，Open Government Licence v3.0）：
   阶段一的七个方面、阶段二每周一组字母（Set 1–5）的顺序与官方词库/短句库。
   英文课文、中文译文与全部练习由本站原创撰写，只从官方词库里选可拼读的词，不复制原文插图与录音。
   构建与校验见同目录 build.mjs（node tools/phonics/build.mjs）。 */

export const TRACK = {
  id: 'phon',
  emoji: '🔤',
  name: 'Phonics Island',
  nameCn: '拼读岛',
  sub: '自然拼读 · 阶段一二试点',
};

/* 阶段二官方词库（Letters and Sounds p.69–70），按已教字母累积使用 */
export const BANK = {
  /* Set 1: s a t p */
  1: 'at sat pat tap sap a as',
  /* Set 2: + i n m d */
  2: 'it is in sit pit tip pip sip nip an am man mam mat map dad sad dim dip din did tan nap pan pin tin pam tim sid sam and',
  /* Set 3: + g sing + o c k */
  3: 'sing tag got can kid gag on cot kit gig not cop kim gap pot cap ken nag top cat sag dog cod gas pop pig god dig mog',
  /* Set 4: + ck ing + e u r */
  4: 'kick get up rim sock pet mum rip sack ten run ram rat dock net mug rag sick peg sun rug pack ticket met men tuck mud rot rocket pocket neck cup pen pick sunset',
  /* Set 5: + h b f/ff l/ll ss */
  5: 'had but of lap ass him big if let less his back off leg hiss hot bet fit lot mass hut bad fin lit mess hop bag fun bell boss hum bed fig fill fuss hit bud fog doll hat beg puff tell pass has bug huff sell kiss hack bun cuff bill tess hug bus fan nell fusspot ben fat dull bat laptop bit bucket beckon rabbit',
};

/* 官方图注库（p.71）：单句短文，是单词阅读到整书阅读之间的桥，同样只用已教字母。
   分三档：基础档；加 to/the；再加 no/go。 */
export const CAPS = {
  1: 'pat a dog dad and nan a cat in a hat a nap in a cot a sad man a kid in a cap a pin on a map a tin can pots and pans cats and dogs',
  2: 'a red rug rats on a sack get to the top a pup in the mud socks on a mat run to the den a cap on a peg mugs and cups a run in the sun an egg in an egg cup',
  3: 'a hug and a kiss a cat on a bed on top of the rock to the top of the hill a bag of nuts get off the bus to huff and puff no lid on the pan go to the log hut pack a pen in a bag a hot hob a doll in a cot sit back to back a cat and a big fat rat a duck and a hen',
};

/* 阶段二随课学习的高频“tricky words”（官方 p.53：the, to, I, no, go），靠整词认读 */
export const TRICKY = 'the to go no i';

export const LEVELS = [
  {
    level: 16,
    name: 'Phase One',
    nameCn: '小耳朵',
    badge: '阶段一',
    theme: 'sound',
    track: 'phon',
    gate: 'last',
    intro: '先不碰字母：听环境音与乐器音、玩节奏押韵与头韵、练口头合成与切分。阶段一七个方面全覆盖，孩子能听出押韵、能把词拆成音，再进阶段二。',
    units: [
      {
        en: 'Listen! What Can You Hear?',
        cn: '听一听',
        emoji: '👂',
        phon: 'oral',
        p: [
          ['Listen! What can you hear?', '听！你能听到什么？'],
          ['A bell goes ding, ding, ding.', '铃儿叮、叮、叮地响。'],
          ['My drum goes boom, boom, boom.', '我的鼓咚咚咚地响。'],
          ['Clap your hands. Tap your feet.', '拍拍手，跺跺脚。'],
          ['Shh! That sound is very, very quiet.', '嘘！那个声音很轻很轻。'],
        ],
        q: [
          ['ic', 'Which sound comes from a bell?', '🛎️=bell|🥁=drum|👏=clap', 'bell'],
          ['ic', 'Which one is a body sound?', '👏=clap|🚗=car|🐦=bird', 'clap'],
          ['so', '连成句子：拍拍手，跺跺脚。', 'Clap your hands tap your feet', 'boom|bell'],
          ['ic', 'Which word tells you to be quiet?', '🤫=shh|📢=loud|🎵=song', 'shh'],
        ],
        gloss: 'bell=铃铛;drum=鼓;clap=拍手;feet=脚（foot 的复数）;quiet=安静的;shh=嘘（示意安静）;boom=咚咚声;ding=叮当声;hands=手（hand 的复数）',
      },
      {
        en: 'Rhyme and Alliteration',
        cn: '押韵与开头音',
        emoji: '🎵',
        phon: 'oral',
        p: [
          ['Cat, hat, sat — they rhyme.', '猫、帽子、坐——它们押韵。'],
          ['A fat cat sits on a mat.', '一只胖胖的猫坐在地垫上。'],
          ['Big, brown, bear — the same sound at the start.', '大、棕、熊——开头是同一个音。'],
          ['Run, red, rabbit — listen to the first sound.', '跑、红、兔子——听听第一个音。'],
          ['Clap the beats in my rhyme.', '跟着我的韵脚拍拍手。'],
        ],
        q: [
          ['ic', 'Which word rhymes with cat?', '🎩=hat|🐶=dog|🌳=tree', 'hat'],
          ['ic', 'Which word starts like big?', '🐻=bear|🍎=apple|🥛=milk', 'bear'],
          ['so', '连成句子：胖胖的猫坐在地垫上。', 'Fat cat sits on a mat', 'dog|run'],
          ['ic', 'Which animal says sss?', '🐍=snake|🐶=dog|🐮=moo', 'snake'],
        ],
        gloss: 'rhyme=押韵;mat=地垫;fat=胖胖的;big=大的;brown=棕色的;bear=熊;red=红色的;rabbit=兔子;first=第一个;beats=节拍（beat 的复数）;snake=蛇',
      },
      {
        en: 'Blend It, Cut It',
        cn: '合成与切分',
        emoji: '🗣️',
        phon: 'oral',
        p: [
          ['Sss, sss, snake. Mmm, mmm, milk.', '嘶——嘶，蛇。嗯——嗯，牛奶。'],
          ['Listen: I say one word very slowly. Can you guess it?', '听好了：我把一个词说得很慢很慢。你能猜出来吗？'],
          ['Clap and cut a word in two: rain, bow. Two parts, one word.', '拍着手把一个词切成两半：rain、bow。两部分，一个词。'],
          ['First sound, middle sound, last sound. Now push them together.', '第一个音、中间的音、最后的音。现在把它们推在一起。'],
          ['Now you try: listen to the sounds, then say the whole word.', '换你试试：听听这些音，再说整个词。'],
        ],
        q: [
          ['ic', 'Which sound does a snake make?', '🐍=sss|🐶=woof|🐮=moo', 'sss'],
          ['ic', 'Which word has two parts?', '🌈=rainbow|☀️=sun|🐜=ant', 'rainbow'],
          ['so', '连成句子：把音合起来，再说整个词。', 'Blend the sounds and say the word', 'cat|snake'],
          ['fb', 'Sss, sss, _____.', 'snake|dog|cup', 'snake'],
        ],
        gloss: 'milk=牛奶;rainbow=彩虹;blend=把音合起来;slow=慢慢地;snake=蛇;moo=哞（牛叫）;woof=汪（狗叫）;sss=嘶嘶声（蛇叫的声音）;bow=蝴蝶结，也指弓;ant=蚂蚁;cup=杯子;cut=切，剪;clap=拍手;guess=猜;parts=部分（part 的复数）',
      },
    ],
  },
  {
    level: 17,
    name: 'Phase Two',
    nameCn: '字母与音',
    badge: '阶段二',
    theme: 'letters',
    track: 'phon',
    gate: 'last',
    intro: '每课一组字母，顺序与人教式周计划一致：s a t p → i n m d → g o c k → ck e u r → h b f/ff l/ll ss。课文只用本课已教的字母拼得出词，随课学会 the、to、I、no、go 五个高频词。',
    units: [
      {
        en: 'Set 1 · s a t p',
        cn: '第一组字母',
        emoji: '🔤',
        phon: 'coded',
        sets: [1],
        p: [
          ['Sat, pat, tap.', '坐、拍、敲。'],
          ['Pat sat.', '帕特坐下了。'],
          ['Pat sat at a tap.', '帕特在水龙头旁坐下了。'],
          ['Tap! Tap! Pat sat.', '敲！敲！帕特坐下了。'],
        ],
        q: [
          ['wb', '拼出单词：帕特（人名）', 'pat', 's'],
          ['fb', 'Pat _____', 'sat|tap|sap', 'sat'],
          ['so', '连词成句：帕特在水龙头旁坐下了。', 'Pat sat at a tap', 'sap|as'],
          ['wb', '拼出单词：敲', 'tap', 's'],
          ['ic', 'Which word starts with the s sound?', '🐍=snake|🎩=hat|🍞=bread', 'snake'],
        ],
        gloss: 'sat=坐（sit 的过去式）;pat=轻拍;tap=轻敲，也指水龙头;sap=树液;at=在（某处）;bread=面包',
      },
      {
        en: 'Set 2 · i n m d',
        cn: '第二组字母',
        emoji: '🎩',
        phon: 'coded',
        sets: [2],
        p: [
          ['Did Dad dip it?', '爸爸把它浸了一下吗？'],
          ['Tim sat in a pit.', '蒂姆坐在坑里。'],
          ['It is a map. It is a mat.', '那是一张地图。那是一块垫子。'],
          ['A sad man sat.', '一个伤心的人坐下了。'],
          ['Mam, Dad and Sam.', '妈妈、爸爸和萨姆。'],
        ],
        q: [
          ['wb', '拼出单词：地图', 'map', 'dn'],
          ['fb', 'Tim sat _____ a pit.', 'in|an|am', 'in'],
          ['so', '连词成句：爸爸把它浸了一下吗？', 'Did Dad dip it', 'pat|tap'],
          ['wb', '拼出单词：爸爸', 'dad', 'm'],
          ['ic', 'Which word rhymes with pin?', '🥫=tin|🍞=bread|🐶=dog', 'tin'],
          ['fb', '_____ is a mat.', 'It|Is|At', 'It'],
        ],
        gloss: 'did=做（do 的过去式）;dad=爸爸;dip=浸，蘸;pit=坑;tim=蒂姆（人名）;map=地图;mat=地垫;sad=伤心的;man=男人;mam=妈妈（口语）;sam=萨姆（人名）;tin=罐头',
      },
      {
        en: 'Set 3 · g o c k',
        cn: '第三组字母',
        emoji: '🐶',
        phon: 'coded',
        sets: [3],
        p: [
          ['A kid in a cap.', '一个戴帽子的孩子。'],
          ['Cats and dogs.', '猫和狗。'],
          ['A nap in a cot.', '在婴儿床边小睡。'],
          ['The dog got a pot.', '小狗拿到了一个罐子。'],
          ['A pin on a map.', '地图上的一枚别针。'],
        ],
        q: [
          ['wb', '拼出单词：猫', 'cat', 'kg'],
          ['fb', 'A kid _____ a cap.', 'in|on|an', 'in'],
          ['so', '连词成句：小狗拿到了一个罐子。', 'The dog got a pot', 'cat|kid'],
          ['wb', '拼出单词：狗', 'dog', 'ot'],
          ['ic', 'Which word starts with the k sound?', '🧢=cap|🐶=dog|🍎=apple', 'cap'],
          ['fb', '_____ got a pot.', 'The|A|In', 'The'],
        ],
        gloss: 'kid=小孩;cap=鸭舌帽;cats=猫（cat 的复数）;dogs=狗（dog 的复数）;nap=小睡;cot=婴儿床;dog=狗;got=得到（get 的过去式）;pot=罐子;pin=别针',
      },
      {
        en: 'Set 4 · ck e u r',
        cn: '第四组字母',
        emoji: '🥕',
        phon: 'coded',
        sets: [4],
        p: [
          ['A red rug.', '一块红色的地毯。'],
          ['Rats on a sack.', '袋子上有老鼠。'],
          ['Get to the top.', '爬到顶上去。'],
          ['A run in the sun.', '在阳光下跑一圈。'],
          ['Mum and a pet rat.', '妈妈和一只宠物鼠。'],
        ],
        q: [
          ['wb', '拼出单词：太阳', 'sun', 'un'],
          ['fb', 'Get _____ the top.', 'to|too|two', 'to'],
          ['so', '连词成句：在阳光下跑一圈。', 'A run in the sun', 'red|rug'],
          ['wb', '拼出单词：地毯', 'rug', 'rg'],
          ['ic', 'Which word ends with the ck sound?', '🧦=socks|🐭=rat|🌞=sun', 'socks'],
          ['fb', 'A _____ rug.', 'red|net|pet', 'red'],
        ],
        gloss: 'red=红色的;rug=小地毯;rats=老鼠（rat 的复数）;sack=袋子;get=得到，到达;top=顶部;run=跑;sun=太阳;mum=妈妈（口语）;pet=宠物;rat=老鼠',
      },
      {
        en: 'Set 5 · h b f/ff l/ll ss',
        cn: '第五组字母',
        emoji: '🎈',
        phon: 'coded',
        sets: [5],
        p: [
          ['A cat on a bed.', '猫在床上。'],
          ['A hug and a kiss.', '一个拥抱和一个吻。'],
          ['Get off the bus.', '下公交车。'],
          ['A big fat rat.', '一只又大又肥的老鼠。'],
          ['Pack a pen in a bag.', '把钢笔装进包里。'],
        ],
        q: [
          ['wb', '拼出单词：床', 'bed', 'db'],
          ['fb', 'Get _____ the bus.', 'off|of|if', 'off'],
          ['so', '连词成句：猫在床上。', 'A cat on a bed', 'big|rat'],
          ['wb', '拼出单词：大的', 'big', 'g'],
          ['ic', 'Which word ends with the ss sound?', '💋=kiss|🐱=cat|🎈=ball', 'kiss'],
          ['fb', 'A _____ and a kiss.', 'hug|hot|hat', 'hug'],
        ],
        gloss: 'bed=床;hug=拥抱;kiss=吻;get off=下车，下（交通工具）;off=离开，掉下;bus=公交车;big=大的;fat=肥胖的;pack=打包;pen=钢笔;bag=袋子',
      },
    ],
  },
];