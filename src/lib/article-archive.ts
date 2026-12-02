import type { CollectionEntry } from "astro:content";

type Article = CollectionEntry<"articles">;

export const recentIssueLimit = 7;

const newsSeries = ["gold-daily-", "finance-morning-", "ai-brief-"];

const archivedBySlug = [
  "gold-trend-report",
  "beijing-july-travel-guide",
  "2026-09-02-hohhot-concert-grassland",
  "2026-09-14-mid-autumn-national-day-travel-guide",
  "2026-09-15-china-passport-visa-free-guide",
  "ai-daily-columns-2026-10-20",
];

export const articleReplacements = new Map([
  ["2026-08-24-gender-opposition-thoughts", "2026-08-24-about-gender-opposition"],
]);

export function articleSlug(article: Article) {
  return article.id.replace(/\.md$/, "");
}

export function collectArticleArchive(articles: Article[]) {
  const published = articles
    .filter((article) => !article.data.draft)
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
  const archived = new Set(archivedBySlug);

  for (const prefix of newsSeries) {
    const issues = published.filter((article) => articleSlug(article).startsWith(prefix));
    for (const article of issues.slice(recentIssueLimit)) archived.add(articleSlug(article));
  }

  for (const article of published) {
    const slug = articleSlug(article);
    if (slug.startsWith("finance-evening-")) archived.add(slug);
  }

  return archived;
}
