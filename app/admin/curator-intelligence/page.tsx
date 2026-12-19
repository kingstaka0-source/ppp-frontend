import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";

export const dynamic = "force-dynamic";
const API = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100").replace(/\/$/, "");
type Distribution = { total: number; byStatus: Record<string, number> };
type Overview = {
    ok: true; asOf: string; from: string;
    curators: {
        profiles: number; linkedProfiles: number; unlinkedProfiles: number; profilesWithPlaylist: number;
        verifiedClaimCurators: number; linkedVerifiedClaimCurators: number;
        reviewersLast30Days: number; linkedReviewersLast30Days: number;
    };
    playlists: { total: number; withSpotifyReference: number; claims: Distribution; newlyVerifiedClaims: number };
    submissions: {
        all: Distribution; receivedLast30Days: Distribution; decisionsLast30Days: Distribution;
        currentOpen: number; openOlderThan7Days: number; curatorsWithOpen: number;
    };
    reviewers: { name: string; linkedAccount: boolean; decisions: number; accepted: number; rejected: number }[];
    recruitment: { leads: Distribution; createdLast30Days: number; markedOutreachAllowed: number };
};

const number = (value: number) => new Intl.NumberFormat("en-GB").format(value);
const date = (value: string) => new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Amsterdam"
}).format(new Date(value));

function Metric({ label, value, note, warning = false }: {
    label: string; value: number; note?: string; warning?: boolean;
}) {
    return (
        <div className={`min-w-0 rounded-2xl border p-5 ${warning ? "border-amber-500/25 bg-amber-500/5" : "border-white/10 bg-[#101512]"}`}>
            <p className="text-sm font-medium text-zinc-400">{label}</p>
            <p className={`mt-3 text-2xl font-semibold ${warning ? "text-amber-300" : "text-white"}`}>{number(value)}</p>
            {note && <p className="mt-2 text-xs leading-relaxed text-zinc-400">{note}</p>}
        </div>
    );
}

async function loadOverview(token: string): Promise<Overview | null> {
    try {
        const response = await fetch(`${API}/admin/business/curators`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store", signal: AbortSignal.timeout(25000)
        });
        if (!response.ok) return null;
        const data = await response.json() as Overview;
        if (!data?.ok || !data.curators || !data.playlists?.claims?.byStatus ||
            !data.submissions?.all?.byStatus || !data.submissions?.receivedLast30Days?.byStatus ||
            !data.submissions?.decisionsLast30Days?.byStatus ||
            !data.recruitment?.leads?.byStatus || !Array.isArray(data.reviewers) ||
            !Number.isFinite(Date.parse(data.from)) || !Number.isFinite(Date.parse(data.asOf))) return null;
        return data;
    } catch { return null; }
}

const action = "rounded-lg border border-emerald-500/25 px-3 py-2 text-sm text-emerald-400 hover:bg-emerald-500/10";
export default async function CuratorIntelligencePage() {
    const { userId, getToken } = await auth();
    if (!userId) redirect("/");
    const token = await getToken();
    const data = token ? await loadOverview(token) : null;

    return (
        <main className="mx-auto max-w-[1500px] space-y-8 px-4 py-8 sm:px-6 lg:px-8">
            <header>
                <h1 className="text-3xl font-semibold tracking-tight">Curator Intelligence</h1>
                <p className="mt-2 text-sm text-zinc-400">Monitor verified curator supply, submission activity and recruitment.</p>
            </header>
            {!data ? (
                <div role="alert" className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5 text-sm text-amber-200">
                    Curator intelligence is unavailable. Check backend availability and reload this page.
                </div>
            ) : (
                <>
                    <p className="text-xs text-zinc-400">Activity window: {date(data.from)} – {date(data.asOf)} (Amsterdam)</p>
                    <section className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 className="text-xl font-semibold">Curator coverage</h2>
                            <Link href="/admin/curators" className={action}>Manage curators</Link>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            <Metric label="Curator profiles" value={data.curators.profiles}
                                note={`${number(data.curators.unlinkedProfiles)} not linked to a login`} />
                            <Metric label="Login-linked curators" value={data.curators.linkedProfiles}
                                note="Current database profiles with a linked account" />
                            <Metric label="Curators with verified claims" value={data.curators.verifiedClaimCurators}
                                note={`${number(data.curators.linkedVerifiedClaimCurators)} also have a linked account`} />
                            <Metric label="Curators reviewing · 30 days" value={data.curators.reviewersLast30Days}
                                note={`${number(data.curators.linkedReviewersLast30Days)} login-linked reviewers; distinct curator records with a final decision`} />
                        </div>
                        <p className="text-xs leading-relaxed text-zinc-400">
                            Imported profiles are not active users. Linked profiles and verified claims are current records; founder and test records are not separately identified.
                        </p>
                    </section>
                    <section className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 className="text-xl font-semibold">Playlists &amp; claims</h2>
                            <Link href="/admin/playlists" className={action}>Manage playlists</Link>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            <Metric label="Playlist records" value={data.playlists.total}
                                note={`${number(data.curators.profilesWithPlaylist)} curator profiles with playlists`} />
                            <Metric label="Spotify-referenced playlists" value={data.playlists.withSpotifyReference} note="Stored references, not a live Spotify availability check" />
                            <Metric label="Verified claims" value={data.playlists.claims.byStatus.VERIFIED ?? 0}
                                note={`${number(data.playlists.newlyVerifiedClaims)} current verified claims with verification in the last 30 days`} />
                            <Metric label="Pending claims" value={data.playlists.claims.byStatus.PENDING ?? 0}
                                note={`${number(data.playlists.claims.byStatus.REJECTED ?? 0)} rejected claims`} />
                        </div>
                    </section>
                    <section className="space-y-4">
                        <h2 className="text-xl font-semibold">Submission activity</h2>
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            <Metric label="Received · 30 days" value={data.submissions.receivedLast30Days.total} />
                            <Metric label="Decisions · 30 days" value={data.submissions.decisionsLast30Days.total}
                                note={`${number(data.submissions.decisionsLast30Days.byStatus.ACCEPTED ?? 0)} accepted · ${number(data.submissions.decisionsLast30Days.byStatus.REJECTED ?? 0)} rejected`} />
                            <Metric label="Open submissions" value={data.submissions.currentOpen}
                                note={`${number(data.submissions.curatorsWithOpen)} curator profiles with pending or in-review submissions`} />
                            <Metric label="Open older than 7 days" value={data.submissions.openOlderThan7Days}
                                warning={data.submissions.openOlderThan7Days > 0} note="Prioritise checking open submissions" />
                        </div>
                        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#101512]">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-white/10 text-xs uppercase text-zinc-400">
                                    <tr><th className="px-5 py-3">Current status</th><th className="px-5 py-3 text-right">All records</th><th className="px-5 py-3 text-right">Submitted last 30 days</th></tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {Array.from(new Set([...Object.keys(data.submissions.all.byStatus), ...Object.keys(data.submissions.receivedLast30Days.byStatus)])).map(status => (
                                        <tr key={status}>
                                            <td className="px-5 py-3">{status.replace(/_/g, " ")}</td>
                                            <td className="px-5 py-3 text-right">{number(data.submissions.all.byStatus[status] ?? 0)}</td>
                                            <td className="px-5 py-3 text-right">{number(data.submissions.receivedLast30Days.byStatus[status] ?? 0)}</td>
                                        </tr>
                                    ))}
                                    <tr className="font-semibold"><td className="px-5 py-3">Total</td><td className="px-5 py-3 text-right">{number(data.submissions.all.total)}</td><td className="px-5 py-3 text-right">{number(data.submissions.receivedLast30Days.total)}</td></tr>
                                </tbody>
                            </table>
                        </div>
                        <p className="text-xs leading-relaxed text-zinc-400">Received counts use submitted time; decisions count current accepted/rejected records with reviewed time in the window, including older submissions. They are not a full decision-event history. Acceptance is not proof of playlist placement.</p>
                    </section>
                    <section className="space-y-4">
                        <h2 className="text-xl font-semibold">Recent reviewers</h2>
                        {data.reviewers.length ? (
                            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#101512]">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b border-white/10 text-xs uppercase text-zinc-400">
                                        <tr><th className="px-5 py-3">Curator</th><th className="px-5 py-3">Account link</th><th className="px-5 py-3 text-right">Decisions</th><th className="px-5 py-3 text-right">Accepted</th><th className="px-5 py-3 text-right">Rejected</th></tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5">{data.reviewers.map((row, i) => (
                                        <tr key={i}>
                                            <td className="px-5 py-3">{row.name}</td>
                                            <td className="px-5 py-3 text-zinc-400">{row.linkedAccount ? "Linked" : "Unlinked"}</td>
                                            <td className="px-5 py-3 text-right">{number(row.decisions)}</td>
                                            <td className="px-5 py-3 text-right">{number(row.accepted)}</td>
                                            <td className="px-5 py-3 text-right">{number(row.rejected)}</td>
                                        </tr>
                                    ))}</tbody>
                                </table>
                            </div>
                        ) : (
                            <p className="rounded-2xl border border-white/10 bg-[#101512] p-5 text-sm text-zinc-400">No recorded final review decisions in the last 30 days.</p>
                        )}
                        <p className="text-xs text-zinc-400">Up to 20 curators with the most recorded decisions during the activity window.</p>
                    </section>
                    <section className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 className="text-xl font-semibold">Curator recruitment</h2>
                            <Link href="/admin/agents?tab=leads" className={action}>Review leads</Link>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-3">
                            <Metric label="Curator lead records" value={data.recruitment.leads.total} />
                            <Metric label="New lead records · 30 days" value={data.recruitment.createdLast30Days} />
                            <Metric label="Marked outreach allowed" value={data.recruitment.markedOutreachAllowed} note="Stored flag, not a new verification or send instruction" />
                        </div>
                        {Object.entries(data.recruitment.leads.byStatus).length > 0 && (
                            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#101512]">
                                <table className="w-full text-left text-sm">
                                    <thead className="border-b border-white/10 text-xs uppercase text-zinc-400"><tr><th className="px-5 py-3">Lead status</th><th className="px-5 py-3 text-right">Records</th></tr></thead>
                                    <tbody className="divide-y divide-white/5">{Object.entries(data.recruitment.leads.byStatus).map(([status, value]) => (
                                        <tr key={status}><td className="px-5 py-3">{status.replace(/_/g, " ")}</td><td className="px-5 py-3 text-right">{number(value)}</td></tr>
                                    ))}</tbody>
                                </table>
                            </div>
                        )}
                        <p className="text-xs leading-relaxed text-zinc-400">Lead records include manual and agent-prepared leads. Conversion into registered curators cannot yet be reliably attributed to a specific lead or agent.</p>
                    </section>
                </>
            )}
        </main>
    );
}
