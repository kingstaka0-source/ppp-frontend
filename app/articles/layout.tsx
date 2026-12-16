import type { ReactNode } from "react";
import Link from "next/link";

export default function ArticlesLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#090d0b] text-white">
      <header className="border-b border-white/10">
        <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5 px-6 py-6">
          <Link href="/" className="flex items-center gap-3 text-2xl font-black tracking-tight" aria-label="TuneReach home">
            <span className="flex h-8 items-center gap-1" aria-hidden="true">
              <span className="h-4 w-2 rounded-full bg-green-400" />
              <span className="h-7 w-2 rounded-full bg-green-400" />
              <span className="h-9 w-2 rounded-full bg-green-400" />
              <span className="h-7 w-2 rounded-full bg-green-400" />
              <span className="h-4 w-2 rounded-full bg-green-400" />
            </span>
            <span>Tune<span className="text-green-400">Reach</span></span>
          </Link>
          <div className="flex flex-wrap items-center gap-4 text-sm font-semibold">
            <Link className="text-green-400 hover:text-green-300" href="/articles">Guides</Link>
            <Link className="text-zinc-300 hover:text-white" href="/for-curators">For Curators</Link>
            <Link className="text-zinc-300 hover:text-white" href="/pricing">Pricing</Link>
            <Link className="rounded-full bg-green-500 px-4 py-2 font-bold text-black hover:bg-green-400" href="/sign-up">Get Started</Link>
          </div>
        </nav>
      </header>
      {children}
      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5 px-6 py-8 text-sm text-zinc-400">
          <Link href="/" className="font-black text-white">Tune<span className="text-green-400">Reach</span></Link>
          <div className="flex flex-wrap gap-5">
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <Link href="/terms" className="hover:text-white">Terms</Link>
            <a href="mailto:support@tunereach.app" className="hover:text-white">Contact</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
