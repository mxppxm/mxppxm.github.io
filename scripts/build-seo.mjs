// 构建后按 dist 里的真实页面生成 sitemap.xml / robots.txt / llms.txt，不再手工维护。
// 文章收录范围与站内搜索一致（草稿、归档的旧日报不收）；独立页面只收下面清单里的。
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { collectDocuments } from './search/content.mjs';

const site = 'https://mxppxm.github.io';
const dist = resolve('dist');

// 站内有公开入口的页面。倒数日、打卡、退订、带 noindex 的页面不要加进来。
const pages = [
  ['/', '首页'],
  ['/articles/', '全部文章'],
  ['/articles/essays/', '杂文'],
  ['/articles/skills/', 'Skill 笔记'],
  ['/articles/novel/', '小说《槐树下》'],
  ['/articles/poetry/', '毛泽东诗词'],
  ['/articles/gold/', '黄金日报'],
  ['/articles/finance/', '财经早报'],
  ['/projects/', '项目'],
  ['/ai-products/', 'AI 产品'],
  ['/videos/', '知识视频'],
  ['/travel/', '旅行手记'],
  ['/palm-fire/', '掌心焰'],
  ['/element-atlas-118/', '元素周期表'],
  ['/games/fracture-arena/', '断层档案'],
  ['/ai-1000/', '用 AI 能做的 1000 件事'],
  ['/prompt-gallery/', 'AI 修图提示词图鉴'],
];

for (const [path] of pages) {
  const html = await readFile(join(dist, path, 'index.html'), 'utf8'); // 页面不存在就让构建失败
  if (/<meta[^>]+noindex/i.test(html)) throw new Error('页面带 noindex，不能进站点地图：' + path);
}

const documents = (await collectDocuments(dist)).filter((doc) => !doc.url.includes('#'));
const articles = documents
  .filter((doc) => doc.url.startsWith('/articles/'))
  .sort((a, b) => b.date.localeCompare(a.date));
if (!articles.length) throw new Error('没有可收录的文章');

const escapeXml = (text) => text.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
const entry = (path, date) => {
  // 诗词的日期是创作年份，不是更新时间，不能当 lastmod
  const lastmod = date && date >= '2020' ? `<lastmod>${date}</lastmod>` : '';
  return `  <url><loc>${escapeXml(site + encodeURI(path))}</loc>${lastmod}</url>`;
};
const listed = new Set(pages.map(([path]) => path));
const urls = [
  ...pages.map(([path]) => entry(path)),
  ...documents.filter((doc) => !listed.has(doc.url)).map((doc) => entry(doc.url, doc.date)),
];

await writeFile(join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
await writeFile(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);

const link = (path, title, desc) =>
  `- [${title.replace(/[[\]]/g, '')}](${site}${encodeURI(path)})${desc ? ': ' + desc : ''}`;
const picked = articles.filter((doc) => ['杂文', 'Skill'].includes(doc.category)).slice(0, 60);
await writeFile(join(dist, 'llms.txt'), `# 九日的个人博客

> 九日，前端工程师。写技术与生活，也做些能打开就用的工具。

全部可收录页面见 ${site}/sitemap.xml

## 栏目

${pages.map(([path, title]) => link(path, title)).join('\n')}

## 近期文章

${picked.map((doc) => link(doc.url, doc.title, doc.description)).join('\n')}
`);
console.log(`SEO files: ${urls.length} URLs in sitemap, ${picked.length} articles in llms.txt`);
