import type { ReactNode } from "react";
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";

const sections = [
  {
    title: "MANAGEMENT",
    items: [
      { label: "Overview", href: "/admin" },
      { label: "Agent Team", href: "/admin/agents" },
      { label: "Business Inbox", href: "/admin/mailbox" },
      { label: "Sales & Leads", href: "/admin/agents?tab=leads" },
      { label: "Follow-ups", href: "/admin/agents?tab=followups" },
      { label: "Reports", href: "/admin/agents?tab=runs" },
    ],
  },
  {
    title: "BUSINESS INTELLIGENCE",
    items: [
      { label: "Users & Growth", href: "/admin/business" },
      { label: "Revenue & Billing", href: "/admin/revenue" },
      { label: "Curator Intelligence", href: "/admin/curator-intelligence" },
      { label: "Customer Acquisition", href: "/admin/acquisition" },
      { label: "Social Media", href: "/admin/social-media" },
      { label: "System Health", href: "/admin/system-health" },
    ],
  },
  {
    title: "PLATFORM",
    items: [
      { label: "Curators", href: "/admin/curators" },
      { label: "Playlists", href: "/admin/playlists" },
      { label: "Pitches", href: "/admin/pitches" },
    ],
  },
];

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { userId } = await auth();

  if (!userId) {
    redirect("/");
  }

  const user = await currentUser();

  if (!user || user.publicMetadata?.role !== "admin") {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-[#090d0b] text-white">
      <div className="mx-auto flex min-h-screen max-w-[1800px] flex-col lg:flex-row">

        <aside className="w-full shrink-0 border-b border-white/10 bg-[#101512] p-5 lg:w-64 lg:border-b-0 lg:border-r">

          <Link href="/admin" className="block">
            <img
              src="/brand/logo-white.svg"
              alt="TuneReach"
              className="h-10 w-auto max-w-full object-contain"
            />
          </Link>

          <div className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
            <p className="text-xs font-semibold tracking-widest text-emerald-400">
              FOUNDER CONTROL CENTER
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Restricted admin access
            </p>
          </div>

          <nav className="mt-8 space-y-8">
            {sections.map((section) => (
              <div key={section.title}>
                <p className="mb-3 text-[10px] font-semibold tracking-[0.2em] text-zinc-500">
                  {section.title}
                </p>

                <div className="space-y-1">
                  {section.items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="block rounded-lg px-3 py-2.5 text-sm text-zinc-300 transition hover:bg-emerald-500/10 hover:text-emerald-400"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </nav>

          <div className="mt-8 border-t border-white/10 pt-5">
            <Link
              href="/dashboard"
              className="block rounded-lg border border-white/10 px-3 py-3 text-center text-sm text-zinc-300 hover:bg-white/5"
            >
              Artist Dashboard
            </Link>
          </div>

        </aside>

        <div className="min-w-0 flex-1">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
            <div>
              <p className="text-sm font-semibold">TuneReach Administration</p>
              <p className="text-xs text-zinc-500">Business & platform management</p>
            </div>

            <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
              Administrator
            </span>
          </header>

          {children}
        </div>

      </div>
    </div>
  );
}
