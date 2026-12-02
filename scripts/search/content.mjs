import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { load } from 'cheerio';

const archivedTravelPages = new Set(['almaty', 'datong', 'georgia']);

function clean(text) {
  return text.replace(/\s+/gu, ' ').trim();
}

function lines($, root) {
  const content = root.clone();
  content.find('nav,footer,script,style,template,form,noscript,button,[hidden]').remove();
  content.find('br').replaceWith('\n');
  content.find('p,div,li,h1,h2,h3,h4,h5,h6,section,tr,td,th,figcaption,pre,blockquote').append('\n');
  return content.text().split('\n').map(clean).filter(Boolean);
}

function articleCategory(slug, tags) {
  if (slug.startsWith('novel-chapter-')) return '槐树下';
  if (tags.some(tag => tag.includes('黄金'))) return '黄金';
  if (tags.some(tag => tag.includes('财经'))) return '财经';
  if (tags.some(tag => tag.includes('Skill'))) return 'Skill';
  if (tags.some(tag => tag.includes('诗词'))) return '诗词';
  return '杂文';
}

async function htmlFile(directory) {
  return load(await readFile(join(directory, 'index.html'), 'utf8'));
}

async function childPages(dist, name) {
  const dir = join(dist, name);
  const entries = await readdir(dir, { withFileTypes: true });
  return entries.filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
}

export async function collectDocuments(dist) {
  const articles = await Promise.all((await childPages(dist, 'articles')).map(async slug => {
    const $ = await htmlFile(join(dist, 'articles', slug));
    const page = $('.article-page[data-search-published="true"]');
    if (!page.length) return null;
    const tags = page.find('.article-tags .article-tag').map((_, tag) => clean($(tag).text())).get();
    return {
      url: '/articles/' + slug + '/',
      title: clean(page.find('.article-header h1').first().text()),
      date: page.attr('data-search-date') || '',
      category: articleCategory(slug, tags),
      tags,
      description: clean($('meta[name="description"]').attr('content') || ''),
      paragraphs: lines($, page.find('.article-content').first()),
    };
  }));

  const travelSlugs = (await childPages(dist, 'travel')).filter(slug => !archivedTravelPages.has(slug));
  const travel = await Promise.all(travelSlugs.map(async slug => {
    const $ = await htmlFile(join(dist, 'travel', slug));
    return {
      url: '/travel/' + slug + '/',
      title: clean($('h1').first().clone().find('br').replaceWith(' ').end().text()),
      date: '',
      category: '旅行',
      tags: [],
      description: clean($('meta[name="description"]').attr('content') || ''),
      paragraphs: lines($, $('body')),
    };
  }));

  const $products = await htmlFile(join(dist, 'ai-products'));
  const products = $products('a.ai100-card[id]').map((_, card) => {
    const node = $products(card);
    return {
      url: '/ai-products/#' + node.attr('id'),
      title: clean(node.find('.ai100-name').text()),
      date: '',
      category: 'AI 产品',
      tags: node.find('.ai100-tags span').map((_, tag) => clean($products(tag).text())).get(),
      description: clean(node.find('.ai100-desc').text()),
      paragraphs: [clean(node.find('.ai100-tagline').text())].filter(Boolean),
    };
  }).get();

  const $videos = await htmlFile(join(dist, 'videos'));
  const videos = $videos('a.kv-card[data-slug]').map((_, card) => {
    const node = $videos(card);
    return {
      url: '/videos/#' + node.attr('data-slug'),
      title: clean(node.attr('data-title') || ''),
      date: node.attr('data-date') || '',
      category: '知识视频',
      tags: [],
      description: clean(node.attr('data-desc') || ''),
      paragraphs: [],
    };
  }).get();

  const courseUrl = '/videos/xiaodong-methodology/';
  const $course = await htmlFile(join(dist, 'videos', 'xiaodong-methodology'));
  const courseTitle = clean($course('.course-heading h1').text());
  const course = {
    url: courseUrl,
    title: courseTitle,
    date: '',
    category: '知识视频',
    tags: [],
    description: clean($course('meta[name="description"]').attr('content') || ''),
    paragraphs: lines($course, $course('.course-summary')),
  };
  const lessons = $course('[data-lesson-detail]').map((_, lesson) => {
    const node = $course(lesson);
    return {
      url: courseUrl + '#' + node.attr('data-lesson-detail'),
      title: clean(node.find('h2').text()),
      date: '',
      category: '知识视频',
      tags: [courseTitle],
      description: clean(node.find('.lesson-description').text()),
      paragraphs: lines($course, node.find('.chapters ol')),
    };
  }).get();

  return [...articles.filter(Boolean), ...travel, ...products, ...videos, course, ...lessons].filter(doc => doc.title);
}

function escape(text) {
  return text.replace(/[<>&"]/g, char => ({ '<':'&lt;', '>':'&gt;', '&':'&amp;', '"':'&quot;' }[char]));
}

export function keywordHtml(doc, id) {
  const pieces = [doc.tags.join(' '), doc.description, ...doc.paragraphs]
    .filter(Boolean).map(text => '<p>' + escape(text) + '</p>').join('');
  return '<html lang="zh-CN"><body><main data-pagefind-body>' +
    '<h1 data-pagefind-meta="title">' + escape(doc.title) + '</h1>' +
    '<span data-pagefind-ignore data-pagefind-meta="docId:' + id + '"></span>' +
    '<span data-pagefind-ignore data-pagefind-filter="category:' + escape(doc.category) + '"></span>' +
    '<span data-pagefind-ignore data-pagefind-sort="date:' + escape(doc.date || '0000-00-00') + '"></span>' +
    pieces + '</main></body></html>';
}
