/**
 * 九日的 100 个 AI 产品 —— 数据源
 *
 * 以后新增产品：往 aiProducts 数组里追加一条即可（编号 no 顺延）。
 * 首页模块与 /ai-products/ 专区页都会自动读取这里，无需改任何页面代码。
 *
 * 字段说明：
 *   no          序号（1-100），也是卡片上显示的大数字
 *   name        产品名
 *   tagline     一句话卖点（卡片标题下方的小字）
 *   desc        2-3 句介绍，讲清楚"它能干什么"
 *   url         链接：站内写 "/xxx/"；站外写完整 https 地址
 *   external    站外链接填 true（会新开窗口）
 *   icon        图标：emoji 字符串，或图片路径（此时 iconImage: true）
 *   iconImage   图标是图片时填 true
 *   tags        标签，2-4 个
 *   addedAt     收录日期 YYYY-MM-DD
 *   status      "live" 已上线 / "beta" 测试中
 *   promoVideo  宣传片（R2 上的 mp4 直链，必须带音轨）。填了卡片底部会出现
 *               「▶ 看宣传片」按钮，点击弹出居中弹窗播放，带声音和控制条。
 *   promoPoster 宣传片封面图（同一目录的 jpg），必填，避免弹窗打开时闪白框。
 *   promoLabel  按钮上的文案，缺省用「看宣传片」
 */

export const AI_PRODUCT_TOTAL = 100;

export type AiProduct = {
  no: number;
  name: string;
  tagline: string;
  desc: string;
  url: string;
  external?: boolean;
  icon: string;
  iconImage?: boolean;
  tags: string[];
  addedAt: string;
  status?: "live" | "beta";
  promoVideo?: string;
  promoPoster?: string;
  promoLabel?: string;
};

export const aiProducts: AiProduct[] = [
  {
    no: 1,
    name: "皮肤检测器",
    tagline: "拍张照，AI 给你的皮肤做一次全面体检",
    desc:
      "上传自拍或当场拍摄，AI 自动定位面部，给出水分、油脂、敏感、衰老、痘痘、色素六个维度的评分与雷达图，再配一套早晚护肤流程和个性化建议。报告可保存、可分享，不用注册。",
    url: "https://skin.ziqianyijia.cn/",
    external: true,
    icon: "/logo.png",
    iconImage: true,
    tags: ["React", "TypeScript", "多模型 AI", "腾讯云"],
    addedAt: "2026-10-20",
    status: "live",
    promoVideo:
      "https://pub-62a0367d331f458a973799ce72761c28.r2.dev/images/videos/skin-detector-promo-720p.mp4",
    promoPoster:
      "https://pub-62a0367d331f458a973799ce72761c28.r2.dev/images/videos/skin-detector-promo-poster.jpg",
    promoLabel: "看宣传片",
  },
  {
    no: 2,
    name: "帮你 P 图",
    tagline: "选几张照片，AI 看一眼就知道该怎么修",
    desc:
      "PixForge 出品。把照片丢进去，AI 先看一眼判断该怎么修，然后直接修给你——不用调参数，也不用写提示词。免注册就能免费试用 3 次，登录后继续用。",
    url: "https://pix.ziqianyijia.cn/",
    external: true,
    icon: "/images/ai-products/pixforge.svg",
    iconImage: true,
    tags: ["Next.js", "AI 修图", "免注册试用"],
    addedAt: "2026-10-20",
    status: "live",
    promoVideo:
      "https://pub-62a0367d331f458a973799ce72761c28.r2.dev/images/videos/pixforge-promo-720p.mp4",
    promoPoster:
      "https://pub-62a0367d331f458a973799ce72761c28.r2.dev/images/videos/pixforge-promo-poster.jpg",
    promoLabel: "看宣传片",
  },
  {
    no: 3,
    name: "四级搭子",
    tagline: "四级单词，找个搭子一起背",
    desc:
      "按考试倒计时自动排好每天该背多少，从历年真题高频词背起，每天十几分钟就能完成当天的量。可以和朋友互相当搭子，互相监督、PK 进度，也能用邀请码拉人组队，一个人背不下去的时候有人盯着。",
    url: "https://cet4.ziqianyijia.cn/",
    external: true,
    icon: "/images/ai-products/cet4-dazi.svg",
    iconImage: true,
    tags: ["英语四级", "背单词", "学习搭子"],
    addedAt: "2026-10-22",
    status: "live",
  },
  {
    no: 4,
    name: "黑白小人",
    tagline: "把纠结的事说出来，看心里两个小人吵一架",
    desc:
      "要不要跳槽、要不要借钱给人、要不要去同学聚会？把处境说清楚，心里的白小人和黑小人就上场了——一个拼命劝你干，一个拼命劝你算了，来回吵十轮把话说透，最后裁判登场不站队，只给你一句公道话和一个能落地的建议。不知道写什么，可以点个示例开局。",
    url: "https://battle.ziqianyijia.cn/",
    external: true,
    icon: "/images/ai-products/battle-argue.svg",
    iconImage: true,
    tags: ["Next.js", "AI 对话", "决策参考"],
    addedAt: "2026-10-26",
    status: "live",
    promoVideo:
      "https://pub-62a0367d331f458a973799ce72761c28.r2.dev/images/videos/battle-argue-promo-720p.mp4",
    promoPoster:
      "https://pub-62a0367d331f458a973799ce72761c28.r2.dev/images/videos/battle-argue-promo-poster.jpg",
    promoLabel: "看宣传片",
  },
  {
    no: 5,
    name: "3D 元素周期表",
    tagline: "118 个元素，点开就能看原子长什么样",
    desc:
      "一张立体的元素周期表，鼠标停在哪个元素上就显示它的名字和原子量。点进去能看到原子模型：质子、中子按真实数量排好，电子一圈圈绕着转，旁边列着电子排布、熔点沸点、常见化合物和发射光谱。左右方向键可以挨个往下翻，也能直接搜「铁」「Fe」或「26」。",
    url: "/element-atlas-118/",
    icon: "/images/ai-products/element-atlas.svg",
    iconImage: true,
    tags: ["Three.js", "化学", "离线可用"],
    addedAt: "2026-11-20",
    status: "live",
  },
  {
    no: 6,
    name: "断层档案",
    tagline: "割草肉鸽小游戏，电脑和手机都能玩",
    desc:
      "穿过荒原、冻原、机械城三个世界，每个世界第 4 分钟迎来首领。升级时三选一，攒武器、被动和进化，一局大约 15 分钟。路上有怪潮、冠军怪和连杀狂热；打通后可以继续无尽模式。手机上用摇杆操作。",
    url: "/games/fracture-arena/",
    icon: "/images/ai-products/fracture-arena.png",
    iconImage: true,
    tags: ["游戏", "Canvas", "TypeScript", "手机可玩"],
    addedAt: "2026-12-01",
    status: "live",
  },
  {
    no: 7,
    name: "掌心焰",
    tagline: "把手伸到镜头前，张开手掌点一团火",
    desc: "掌心朝向镜头，慢慢挪动手，火苗会跟着晃。握拳或捏合拇指和食指，就能把火熄灭。也可以选一段手机里的视频试试，画面只在本机处理。",
    url: "/palm-fire/",
    icon: "🔥",
    tags: ["手势识别", "WebGL", "手机可玩"],
    addedAt: "2026-12-16",
    status: "beta",
  },
];

/** 已上线的产品，按编号升序 */
export const liveProducts = [...aiProducts].sort((a, b) => a.no - b.no);

/** 已收录数量 */
export const liveCount = liveProducts.length;

/** 下一个空位编号（用于占位卡片） */
export const nextSlot = liveCount + 1;