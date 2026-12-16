import type { MetadataRoute } from "next";
import { articlePath, getArticles, SITE } from "./articles/_lib/publicArticles";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Preserve all five verified canonical URLs even if the article API is unavailable.
  const base: MetadataRoute.Sitemap = ["/", "/pricing", "/for-curators", "/privacy", "/terms"]
    .map(path => ({ url: SITE + path }));

  try {
    const articles: MetadataRoute.Sitemap = [];
    const seen = new Set<string>();
    const deadline = Date.now() + 12000;
    let page = 1;

    while (true) {
      if (page > 1000 || Date.now() > deadline) throw new Error("Article sitemap limit reached.");
      const result = await getArticles(page);
      for (const article of result.articles) {
        if (seen.has(article.slug)) continue;
        seen.add(article.slug);
        articles.push({ url: SITE + articlePath(article.slug), lastModified: new Date(article.publishedAt) });
      }
      if (!result.hasMore) break;
      page++;
    }

    if (!articles.length) return base;
    if (articles.length + base.length + 1 > 50000) throw new Error("Article sitemap needs splitting.");
    return [...base, { url: SITE + "/articles" }, ...articles];
  } catch {
    // Never invent article URLs or return a broken sitemap on a transient API failure.
    console.warn("TuneReach article sitemap unavailable; returning verified public pages.");
    return base;
  }
}
