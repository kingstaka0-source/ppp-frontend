import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { articlePath, formatArticleDate, getArticles, SITE } from "./_lib/publicArticles";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ page?: string | string[] }> };

function parsePage(raw: string | string[] | undefined) {
  if (raw === undefined) return 1;
  if (typeof raw !== "string" || !/^[1-9][0-9]{0,3}$/.test(raw) || Number(raw) > 1000) notFound();
  return Number(raw);
}

function listPath(page: number) {
  return page === 1 ? "/articles" : "/articles?page=" + page;
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = parsePage((await searchParams).page);
  const result = await getArticles(page);
  if (page > 1 && !result.articles.length) notFound();
  const title = "Music Promotion & Playlist Curator Guides | TuneReach" + (page > 1 ? " - Page " + page : "");
  const description = "Practical guides for independent artists and playlist curators. Learn about playlist pitching, discovering music and promoting releases.";
  const canonical = SITE + listPath(page);
  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: result.articles.length > 0, follow: true },
    openGraph: { title, description, url: canonical, siteName: "TuneReach", type: "website", images: ["/hero-artist.png"] },
    twitter: { card: "summary_large_image", title, description, images: ["/hero-artist.png"] },
  };
}

export default async function ArticlesPage({ searchParams }: Props) {
  const page = parsePage((await searchParams).page);
  const result = await getArticles(page);
  if (page > 1 && !result.articles.length) notFound();

  return (
    <main className="mx-auto max-w-6xl px-6 pb-24 pt-16 sm:pt-20">
      <h1 className="max-w-3xl text-4xl font-black tracking-tight sm:text-6xl">Music promotion &amp;<br className="hidden sm:block" /> playlist curator guides<span className="text-green-400">.</span></h1>
      <p className="mt-5 max-w-2xl text-lg leading-8 text-zinc-400">Practical insights for independent artists and playlist curators, from pitching a release to finding new music.</p>

      {result.articles.length ? (
        <div className="mt-12 grid gap-5 md:grid-cols-2">
          {result.articles.map(article => (
            <article key={article.slug} className="flex flex-col rounded-3xl border border-white/10 bg-[#141b17] p-6 sm:p-8">
              <p className="text-sm text-green-400">{article.audience === "ARTIST" ? "For artists" : "For curators"} <span className="text-zinc-500">· {formatArticleDate(article.publishedAt)}</span></p>
              <h2 className="mt-4 text-2xl font-bold leading-tight">
                <Link href={articlePath(article.slug)} className="hover:text-green-400">{article.headline}</Link>
              </h2>
              <p className="mb-6 mt-4 flex-1 leading-7 text-zinc-400">{article.description}</p>
              <Link href={articlePath(article.slug)} className="font-semibold text-green-400 hover:text-green-300">Read guide <span aria-hidden="true">→</span></Link>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-12 rounded-3xl border border-white/10 bg-[#141b17] p-8 text-zinc-300">
          No guides have been published yet. Check back soon.
        </div>
      )}

      {(page > 1 || result.hasMore) && (
        <nav aria-label="Article pages" className="mt-10 flex flex-wrap items-center justify-between gap-4">
          {page > 1 ? <Link className="rounded-full border border-white/15 px-5 py-2 hover:border-green-400" href={listPath(page - 1)}>Previous</Link> : <span />}
          <span className="text-sm text-zinc-400">Page {page}</span>
          {result.hasMore && page < 1000 ? <Link className="rounded-full border border-white/15 px-5 py-2 hover:border-green-400" href={listPath(page + 1)}>Next</Link> : <span />}
        </nav>
      )}
    </main>
  );
}
