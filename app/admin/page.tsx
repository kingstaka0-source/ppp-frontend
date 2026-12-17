import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";

const API =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100";

export const dynamic = "force-dynamic";

type ManagementOverview = {
  overview: {
    leads: number;
    pendingTasks: number;
    runningTasks: number;
    completedRuns: number;
    verifiedLeads: number;
    outreachAllowed: number;
  };
  waitingReview: number;
  failedTasks: number;
  failedRuns: number;
  latestRun: {
    status: string;
    startedAt: string;
    completedAt: string | null;
  } | null;
  totals: {
    apiRequests: number | null;
    emailsSent: number | null;
    estimatedCostUsd: string | number | null;
  };
};

async function loadOverview(): Promise<{
  data: ManagementOverview | null;
  error: string | null;
}> {
  const { userId, getToken } = await auth();

  if (!userId) redirect("/");

  const user = await currentUser();

  if (user?.publicMetadata?.role !== "admin") {
    redirect("/dashboard");
  }

  const token = await getToken();

  if (!token) {
    return { data: null, error: "Authentication unavailable." };
  }

  try {
    const response = await fetch(`${API}/admin/agents/overview`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    if (!response.ok) {
      return {
        data: null,
        error: `Management API unavailable (${response.status}).`,
      };
    }

    const data = await response.json();

    if (!data.ok || !data.overview || !data.totals) {
      return {
        data: null,
        error: "Invalid management response.",
      };
    }

    return { data, error: null };
  } catch {
    return {
      data: null,
      error: "Unable to connect to the management API.",
    };
  }
}

function Metric({
  label,
  value,
  description,
}: {
  label: string;
  value: string | number;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#141b17] p-5">
      <p className="text-sm text-zinc-400">{label}</p>
      <p className="mt-3 text-3xl font-semibold text-emerald-400">
        {value}
      </p>
      <p className="mt-2 text-xs text-zinc-500">{description}</p>
    </div>
  );
}

const modules = [
  {
    title: "Business Inbox",
    description: "Review incoming business emails and recent unread messages.",
    href: "/admin/mailbox",
  },
  {
    title: "Agent Team",
    description: "Manage agent tasks, executions and recommendations.",
    href: "/admin/agents",
  },
  {
    title: "Sales & Leads",
    description: "Manage artists, curators and potential partners.",
    href: "/admin/agents?tab=leads",
  },
  {
    title: "Commercial Follow-ups",
    description: "Review conversations and scheduled follow-ups.",
    href: "/admin/agents?tab=followups",
  },
  {
    title: "Reports & Analytics",
    description: "Review recorded agent activity and API expenditure.",
    href: "/admin/agents?tab=runs",
  },
  {
    title: "Curator Management",
    description: "Manage curator records and contact information.",
    href: "/admin/curators",
  },
  {
    title: "Playlist Management",
    description: "Manage imported playlists and discovery.",
    href: "/admin/playlists",
  },
  {
    title: "Pitch Management",
    description: "Review existing pitch management tools.",
    href: "/admin/pitches",
  },
];

export default async function AdminPage() {
  const { data, error } = await loadOverview();

  return (
    <main className="space-y-8 p-5 md:p-8">

      <section>
        <p className="text-xs font-semibold tracking-[0.2em] text-emerald-400">
          FOUNDER & MANAGEMENT
        </p>

        <h1 className="mt-2 text-3xl font-bold md:text-4xl">
          Business Overview
        </h1>

        <p className="mt-2 text-sm text-zinc-400">
          Manage TuneReach from one central control center.
        </p>
      </section>

      {error && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-300">
          {error} Live metrics are currently unavailable.
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Commercial Leads"
          value={data?.overview.leads ?? "-"}
          description="Registered business relationships"
        />
        <Metric
          label="Founder Review Queue"
          value={data?.waitingReview ?? "-"}
          description="Tasks awaiting manual review"
        />
        <Metric
          label="Completed Agent Runs"
          value={data?.overview.completedRuns ?? "-"}
          description="Recorded successful executions"
        />
        <Metric
          label="Recorded Agent API Costs"
          value={data ? `$${Number(data.totals.estimatedCostUsd ?? 0).toFixed(2)}` : "-"}
          description="Recorded runs only"
        />
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#141b17] p-6">
        <h2 className="text-lg font-semibold">Agent Operations</h2>

        <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Pending tasks", data?.overview.pendingTasks],
            ["Running tasks", data?.overview.runningTasks],
            ["Failed tasks", data?.failedTasks],
            ["Failed runs", data?.failedRuns],
            ["Verified identities", data?.overview.verifiedLeads],
            ["API requests", data ? data.totals.apiRequests ?? 0 : undefined],
            ["Agent emails sent", data ? data.totals.emailsSent ?? 0 : undefined],
            ["Latest run", data?.latestRun?.status],
          ].map(([label, value]) => (
            <div key={String(label)}>
              <p className="text-xs text-zinc-500">{label}</p>
              <p className="mt-1 text-lg font-semibold">{value ?? "-"}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 border-t border-white/10 pt-4 text-sm text-zinc-400">
          Commercial outreach requires manual approval.
          No automatic commercial email sending is enabled.
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-semibold">Management Modules</h2>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {modules.map((module) => (
            <Link
              key={module.href}
              href={module.href}
              className="group rounded-2xl border border-white/10 bg-[#141b17] p-5 transition hover:border-emerald-500/40"
            >
              <h3 className="font-semibold group-hover:text-emerald-400">
                {module.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                {module.description}
              </p>
              <p className="mt-4 text-xs font-medium text-emerald-400">
                Open module
              </p>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-semibold">Business Intelligence</h2>

        <div className="grid gap-4 md:grid-cols-3">
          <Link href="/admin/business" className="group rounded-2xl border border-white/10 bg-[#141b17] p-5 transition hover:border-emerald-500/40">
            <h3 className="font-semibold group-hover:text-emerald-400">Users &amp; Growth</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">Artist and curator profiles, monthly growth indicators and recorded subscription states.</p>
            <p className="mt-4 text-xs font-medium text-emerald-400">Open module</p>
          </Link>
          {[
            ["Revenue & Billing", "Stripe revenue and payment reporting"],
            ["Finance & Bookkeeping", "Expenses, records and accountant exports"],
            ["System Health", "Infrastructure and service monitoring"],
          ].map(([title, description]) => (
            <div
              key={title}
              className="rounded-2xl border border-white/10 bg-[#111713] p-5"
            >
              <p className="text-xs text-zinc-500">PLANNED</p>
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-zinc-500">{description}</p>
            </div>
          ))}
        </div>
      </section>

    </main>
  );
}
