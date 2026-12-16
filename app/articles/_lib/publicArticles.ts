import { cache } from "react";

export const SITE = "https://www.tunereach.app";
const API = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100").replace(/\/+$/, "");
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type ArticleSummary = {
  slug: string;
  headline: string;
  description: string;
  audience: "ARTIST" | "CURATOR";
  publishedAt: string;
};

export type Article = ArticleSummary & { body: string };

export type ArticleList = {
  articles: ArticleSummary[];
  page: number;
  hasMore: boolean;
};

function isSummary(value: unknown): value is ArticleSummary {
  if (!value || typeof value !== "object") return false;
  const a = value as Partial<ArticleSummary>;
  return typeof a.slug === "string" && a.slug.length <= 80 && slugPattern.test(a.slug) &&
    typeof a.headline === "string" && !!a.headline.trim() &&
    typeof a.description === "string" && !!a.description.trim() &&
    (a.audience === "ARTIST" || a.audience === "CURATOR") &&
    typeof a.publishedAt === "string" && Number.isFinite(Date.parse(a.publishedAt));
}

async function fetchArticles(path: string) {
  return fetch(API + "/public/articles" + path, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    headers: { Accept: "application/json" },
  });
}

export const getArticles = cache(async (page = 1): Promise<ArticleList> => {
  if (!Number.isInteger(page) || page < 1 || page > 1000) throw new Error("Invalid article page.");
  const response = await fetchArticles("?page=" + page);
  if (!response.ok) throw new Error("Articles are temporarily unavailable.");
  const data = await response.json();
  if (!data?.ok || !Array.isArray(data.articles) || !data.articles.every(isSummary) ||
      data.page !== page || typeof data.hasMore !== "boolean" || data.articles.length > 50) {
    throw new Error("Invalid public article response.");
  }
  return { articles: data.articles, page: data.page, hasMore: data.hasMore };
});

export const getArticle = cache(async (slug: string): Promise<Article | null> => {
  if (slug.length > 80 || !slugPattern.test(slug)) return null;
  const response = await fetchArticles("/" + encodeURIComponent(slug));
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Article is temporarily unavailable.");
  const data = await response.json();
  const article: unknown = data?.article;
  // Validate summary fields and body separately.
  if (!data?.ok || !isSummary(article) || article.slug !== slug ||
      !("body" in article) || typeof article.body !== "string" ||
      !article.body.trim()) throw new Error("Invalid public article.");
  return {
    slug: article.slug,
    headline: article.headline,
    description: article.description,
    audience: article.audience,
    publishedAt: article.publishedAt,
    body: article.body,
  };
});

export function articlePath(slug: string) {
  return "/articles/" + encodeURIComponent(slug);
}

export function formatArticleDate(date: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(date));
}
