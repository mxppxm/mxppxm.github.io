export const primaryNavigation = [
  { label: "文章", href: "/articles/" },
  { label: "视频", href: "/videos/" },
  { label: "项目", href: "/projects/" },
] as const;

export const articleSections = [
  { label: "随笔与笔记", href: "/articles/essays/", description: "生活随想、前端与设计笔记，以及读书和科学专题。" },
  { label: "Skill 笔记", href: "/articles/skills/", description: "AI Skill 的设计思路、实现与使用方法。" },
  { label: "小说《槐树下》", href: "/articles/novel/", description: "从 1996 年的宁夏小镇开始，一部长篇成长小说。" },
  { label: "毛泽东诗词", href: "/articles/poetry/", description: "按创作时间查阅的毛泽东诗词选集。" },
  { label: "财经早报", href: "/articles/finance/", description: "股票市场、板块动向与政策要闻。" },
  { label: "黄金日报", href: "/articles/gold/", description: "国际金价、人民币折算与行情分析。" },
  { label: "旅行手记", href: "/travel/", description: "记录走过的路线、看过的风景。" },
] as const;

export function currentNavigation(path: string) {
  if (path.startsWith("/articles/") || path.startsWith("/travel/")) return "/articles/";
  if (path.startsWith("/videos/")) return "/videos/";
  if (path.startsWith("/projects/") || path.startsWith("/ai-products/")) return "/projects/";
}
