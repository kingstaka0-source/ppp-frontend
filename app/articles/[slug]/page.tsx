import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { articlePath, formatArticleDate, getArticle, SITE } from "../_lib/publicArticles";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await getArticle((await params).slug);
  if (!article) notFound();

  const title = article.headline + " | TuneReach";
  const description = article.description;
  const canonical = SITE + articlePath(article.slug);
  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: true, follow: true },
    openGraph: {
      type: "article",
      title,
      description,
      url: canonical,
      siteName: "TuneReach",
      publishedTime: article.publishedAt,
      images: ["/hero-artist.png"],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/hero-artist.png"] },
  };
}

function ArticleBody({ body }: { body: string }) {
  // Render approved text as escaped React text only; never inject arbitrary HTML.
  // Interpret standalone Markdown headings, otherwise preserve the original text.
  const text = body.replace(/\r\n/g, "\n");
  const blocks = text.split(/\n\s*\n/).map(block => block.trim()).filter(Boolean);
  return (
    <div className="space-y-6 text-lg leading-8 text-zinc-300">
      {blocks.map((block, index) => {
        const heading = /^(#{1,6})\s+([^\n]+)$/.exec(block);
        if (heading) {
          return heading[1].length <= 2
            ? <h2 key={index} className="pt-4 text-2xl font-bold text-white">{heading[2]}</h2>
            : <h3 key={index} className="pt-2 text-xl font-bold text-white">{heading[2]}</h3>;
        }
        return <p key={index} className="whitespace-pre-wrap break-words">{block}</p>;
      })}
    </div>
  );
}

export default async function ArticlePage({ params }: Props) {
  const article = await getArticle((await params).slug);
  if (!article) notFound();

  const curator = article.audience === "CURATOR";
  return (
    <main className="mx-auto max-w-3xl px-6 pb-24 pt-12 sm:pt-16">
      <Link href="/articles" className="text-sm font-semibold text-green-400 hover:text-green-300">← All guides</Link>
      <article className="mt-10">
        <p className="text-sm font-semibold text-green-400">{curator ? "For curators" : "For artists"}</p>
        <h1 className="mt-4 text-4xl font-black leading-tight tracking-tight sm:text-5xl">{article.headline}</h1>
        <p className="mt-5 text-sm text-zinc-400">
          TuneReach · <time dateTime={article.publishedAt}>{formatArticleDate(article.publishedAt)}</time>
        </p>
        <div className="my-9 h-px bg-white/10" />
        <ArticleBody body={article.body} />
      </article>
      <section className="mt-14 rounded-3xl border border-white/10 bg-[#141b17] p-6 sm:p-8">
        <h2 className="text-2xl font-bold">{curator ? "Find music worth sharing." : "Ready to reach playlist curators?"}</h2>
        <p className="mt-3 leading-7 text-zinc-400">{curator ? "Discover independent music and manage submissions with TuneReach." : "Explore playlist opportunities and manage your music promotion with TuneReach."}</p>
        <Link href={curator ? "/for-curators" : "/sign-up"} className="mt-6 inline-block rounded-full bg-green-500 px-6 py-3 font-bold text-black hover:bg-green-400">{curator ? "Explore TuneReach for Curators" : "Get Started Free"}</Link>
      </section>
      <Link href="/articles" className="mt-10 inline-block font-semibold text-green-400 hover:text-green-300">Explore more guides</Link>
    </main>
  );
}
