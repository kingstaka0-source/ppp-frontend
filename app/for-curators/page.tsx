import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "For Playlist Curators | TuneReach",
  description:
    "Discover independent music, verify your Spotify playlists and manage artist submissions with TuneReach.",
};

const benefits = [
  {
    number: "01",
    title: "Discover new music",
    text: "Explore independent artists and discover tracks that could be a great fit for your playlists.",
  },
  {
    number: "02",
    title: "Manage submissions",
    text: "Keep incoming music submissions organized in your dedicated curator workspace.",
  },
  {
    number: "03",
    title: "Stay in control",
    text: "You decide which tracks belong in your playlists. Your editorial independence comes first.",
  },
  {
    number: "04",
    title: "Verify your playlists",
    text: "Connect your Spotify account to securely confirm ownership of your playlists.",
  },
];

const steps = [
  ["01", "Create your account", "Join the TuneReach curator community."],
  ["02", "Verify your playlist", "Enter your playlist link and confirm ownership through Spotify."],
  ["03", "Start discovering", "Access your curator dashboard and manage incoming submissions."],
];

const faqs = [
  [
    "Who can join as a curator?",
    "Anyone who owns a Spotify playlist can start the verification process.",
  ],
  [
    "Do I have to accept every submission?",
    "No. You remain in control of your playlists and decide which music fits your audience.",
  ],
  [
    "Why do I need to verify my playlist?",
    "Spotify verification helps confirm that you own the playlist you want to manage.",
  ],
  [
    "Can I be both an artist and a curator?",
    "You can sign in with your existing TuneReach account and verify a playlist you own.",
  ],
];

export default function ForCuratorsPage() {
  return (
    <main className="min-h-screen bg-[#080c09] text-white">
      <div className="border-b border-white/10">
        <nav className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-6">
          <Link href="/">
            <img
              src="/brand/logo.svg"
              alt="TuneReach"
              className="h-10 w-auto max-w-[190px] object-contain"
            />
          </Link>

          <div className="flex flex-wrap items-center gap-3 text-sm font-bold">
            <Link href="/" className="px-3 text-zinc-400 hover:text-white">
              For Artists
            </Link>
            <Link
              href="/curator/sign-in"
              className="rounded-full border border-white/15 px-5 py-3 hover:border-green-400"
            >
              Curator Login
            </Link>
            <Link
              href="/curator/sign-up"
              className="rounded-full bg-[#1ed760] px-5 py-3 text-black hover:bg-green-400"
            >
              Join as a Curator
            </Link>
          </div>
        </nav>
      </div>

      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(30,215,96,0.17),transparent_55%)]" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <span className="inline-flex rounded-full border border-green-400/25 bg-green-400/10 px-4 py-2 text-xs font-bold uppercase tracking-widest text-green-400">
              Built for playlist curators
            </span>

            <h1 className="mt-7 text-5xl font-black leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
              Discover music.
              <br />
              Curate with
              <br />
              <span className="text-[#1ed760]">confidence.</span>
            </h1>

            <p className="mt-7 max-w-xl text-lg leading-8 text-zinc-400">
              Connect with independent artists, discover new music and
              manage your Spotify playlist submissions from one dedicated
              curator workspace.
            </p>

            <div className="mt-9 flex flex-wrap gap-4">
              <Link
                href="/curator/sign-up"
                className="rounded-full bg-[#1ed760] px-8 py-4 font-black text-black transition hover:bg-green-400"
              >
                Join as a Curator
              </Link>

              <Link
                href="/curator/sign-in"
                className="rounded-full border border-white/20 px-8 py-4 font-bold transition hover:border-green-400"
              >
                Curator Login
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap gap-5 text-sm text-zinc-400">
              <span>Spotify ownership verification</span>
              <span>Editorial independence</span>
              <span>Dedicated workspace</span>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-[2rem] border border-green-400/20 bg-[#101812] shadow-[0_0_70px_rgba(30,215,96,0.12)]">
            <img
              src="/curators-hero.png"
              alt="TuneReach music curator experience"
              className="h-[420px] w-full object-cover lg:h-[520px]"
            />

            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent p-8 pt-24">
              <p className="text-xs font-bold uppercase tracking-widest text-green-400">
                Your playlists. Your decisions.
              </p>
              <h2 className="mt-3 text-3xl font-black">
                Great music deserves to be discovered.
              </h2>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="max-w-3xl">
          <p className="text-sm font-bold uppercase tracking-widest text-green-400">
            The curator experience
          </p>
          <h2 className="mt-4 text-4xl font-black tracking-tight md:text-5xl">
            More music. Less administration.
          </h2>
          <p className="mt-5 text-lg leading-8 text-zinc-400">
            Spend more time discovering music and less time organizing submissions.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {benefits.map((benefit) => (
            <article
              key={benefit.number}
              className="rounded-3xl border border-white/10 bg-[#101612] p-7 transition hover:border-green-400/40"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-400/10 font-black text-green-400">
                {benefit.number}
              </span>
              <h3 className="mt-6 text-xl font-black">{benefit.title}</h3>
              <p className="mt-4 leading-7 text-zinc-400">{benefit.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-white/10 bg-[#0c120e]">
        <div className="mx-auto max-w-7xl px-6 py-20">
          <div className="text-center">
            <p className="text-sm font-bold uppercase tracking-widest text-green-400">
              Getting started
            </p>
            <h2 className="mt-4 text-4xl font-black">
              Three simple steps
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map(([number, title, text]) => (
              <div
                key={number}
                className="rounded-3xl border border-white/10 bg-black/30 p-8"
              >
                <div className="text-4xl font-black text-green-400">{number}</div>
                <h3 className="mt-5 text-xl font-black">{title}</h3>
                <p className="mt-4 leading-7 text-zinc-400">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 py-20">
        <h2 className="text-center text-4xl font-black">
          Frequently asked questions
        </h2>

        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {faqs.map(([question, answer]) => (
            <article
              key={question}
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-6"
            >
              <h3 className="font-bold">{question}</h3>
              <p className="mt-3 leading-7 text-zinc-400">{answer}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="rounded-[2rem] border border-green-400/20 bg-gradient-to-br from-[#163522] to-[#0b110d] p-10 text-center md:p-16">
          <h2 className="text-4xl font-black">
            Ready to discover your next favorite artist?
          </h2>

          <p className="mx-auto mt-5 max-w-xl leading-7 text-zinc-300">
            Join TuneReach and bring your playlist curation into one organized workspace.
          </p>

          <Link
            href="/curator/sign-up"
            className="mt-8 inline-flex rounded-full bg-[#1ed760] px-9 py-4 font-black text-black hover:bg-green-400"
          >
            Join as a Curator
          </Link>
        </div>
      </section>

      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-6 py-8 text-sm text-zinc-500">
          <Link href="/">
            <img src="/brand/logo.svg" alt="TuneReach" className="h-8 w-auto" />
          </Link>

          <div className="flex flex-wrap gap-6">
            <Link href="/privacy">Privacy Policy</Link>
            <Link href="/terms">Terms of Service</Link>
            <a href="mailto:support@tunereach.app">Contact</a>
          </div>

          <span>{new Date().getFullYear()} TuneReach.</span>
        </div>
      </footer>
    </main>
  );
}