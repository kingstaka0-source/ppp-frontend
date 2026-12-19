import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";

export const dynamic = "force-dynamic";
const API = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100").replace(/\/$/, "");
type Stage = { key: string; count: number; shareOfCohort: number | null; shareOfPreceding: number | null };
type Progress = { activation: Stage[]; artistsWithSubmissions: number; billing: {
    free: number; trialing: number; proActive: number; linkedProActive: number; pastDue: number; cancelAtPeriodEnd: number;
    distribution: { plan: string; status: string; count: number }[];
}};
type Funnel = {
    ok: true; asOf: string; from: string; current: Progress;
    recent: { status: "available"; observedFrom: string; partialCoverage: boolean; progress: Progress } |
        { status: "unavailable"; reason: "NOT_TRACKED" | "COHORT_LIMIT" };
};
const labels: Record<string, { title: string; note: string }> = {
    linked: { title: "Linked artist profiles", note: "Current profiles, excluding the founder" },
    track: { title: "Imported a track", note: "At least one retained track" },
    pitch: { title: "Created a pitch", note: "At least one pitch on a retained track" },
    sent: { title: "Sent a pitch", note: "Recorded SENT status and sent timestamp" },
    delivered: { title: "Email delivery recorded", note: "Recorded delivered status, timestamp and provider reference" }
};
const format = (v: number) => new Intl.NumberFormat("en-GB").format(v);
const percent = (v: number | null) => v === null ? "—" : new Intl.NumberFormat("en-GB", {style:"percent",maximumFractionDigits:1}).format(v);
const date = (v: string) => new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Amsterdam"}).format(new Date(v));

function Metric({ label, value, note }: {label:string; value:string; note?:string}) {
    return <div className="min-w-0 rounded-2xl border border-white/10 bg-[#101512] p-5">
        <p className="text-sm text-zinc-400">{label}</p>
        <p className="mt-3 text-2xl font-semibold">{value}</p>
        {note && <p className="mt-2 text-xs leading-relaxed text-zinc-400">{note}</p>}
    </div>;
}
async function loadFunnel(token: string): Promise<Funnel | null> {
    try {
        const response = await fetch(`${API}/admin/business/acquisition`, {
            headers:{Authorization:`Bearer ${token}`}, cache:"no-store", signal:AbortSignal.timeout(25000)
        });
        if (!response.ok) return null;
        const data = await response.json() as Funnel;
        if (!data?.ok || !Array.isArray(data.current?.activation) || !data.current.billing ||
            !data.recent || (data.recent.status === "available" &&
                (!Array.isArray(data.recent.progress?.activation) || !data.recent.progress.billing)) ||
            !Number.isFinite(Date.parse(data.asOf))) return null;
        return data;
    } catch { return null; }
}

export default async function AcquisitionPage() {
    const {userId,getToken}=await auth();
    if (!userId) redirect("/");
    const token=await getToken();
    const data=token ? await loadFunnel(token) : null;
    const recent = data?.recent.status === "available" ? data.recent : null;
    return <main className="mx-auto max-w-[1500px] space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <header>
            <h1 className="text-3xl font-semibold tracking-tight">Customer Acquisition</h1>
            <p className="mt-2 text-sm text-zinc-400">Track artist activation and understand where users stop progressing.</p>
        </header>
        {!data ? <div role="alert" className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5 text-sm text-amber-200">
            Acquisition data is unavailable. Check founder access and backend availability.
        </div> : <>
            <p className="text-xs text-zinc-400">Snapshot: {date(data.asOf)} (Amsterdam). Known founder account excluded; other test accounts may remain.</p>
            <section className="space-y-4">
                <h2 className="text-xl font-semibold">Artist activation funnel</h2>
                <div className="rounded-2xl border border-white/10 bg-[#101512]">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] text-left text-sm">
                            <thead className="border-b border-white/10 text-xs text-zinc-400">
                                <tr><th className="w-[36%] px-5 py-4">Stage</th><th className="w-[30%] px-5 py-4">All current linked profiles</th><th className="px-5 py-4">Share of prior stage</th><th className="px-5 py-4">Recently linked cohort</th></tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {data.current.activation.map(stage => {
                                    const rec=recent?.progress.activation.find(item=>item.key===stage.key);
                                    const copy=labels[stage.key];
                                    return <tr key={stage.key}>
                                        <td className="px-5 py-5"><p className="font-medium">{copy?.title ?? stage.key}</p><p className="mt-1 text-xs text-zinc-500">{copy?.note}</p></td>
                                        <td className="px-5 py-5">
                                            <div className="flex items-center justify-between gap-2"><span className="text-lg font-semibold">{format(stage.count)}</span><span className="text-xs text-zinc-400">{percent(stage.shareOfCohort)}</span></div>
                                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                                                <div className="h-full rounded-full bg-emerald-500" style={{width:`${(stage.shareOfCohort ?? 0)*100}%`}} />
                                            </div>
                                        </td>
                                        <td className="px-5 py-5 font-medium text-zinc-200">{percent(stage.shareOfPreceding)}</td>
                                        <td className="px-5 py-5">{rec ? <><span className="font-semibold">{format(rec.count)}</span><span className="ml-2 text-xs text-zinc-400">{percent(rec.shareOfCohort)}</span></> : "—"}</td>
                                    </tr>;
                                })}
                            </tbody>
                        </table>
                    </div>
                    <div className="border-t border-white/10 p-4 text-xs leading-relaxed text-zinc-400">
                        Counts are distinct artist profiles with currently retained records. Ratios compare current stage coverage;
                        they are not historical, time-ordered conversion rates. A SENT record does not confirm delivery. Recorded delivery refers to email only.
                    </div>
                </div>
                {recent ? <p className={`text-xs ${recent.partialCoverage ? "text-amber-300" : "text-zinc-400"}`}>
                    Recently linked cohort: current linked profiles with an observed role-link event since {date(recent.observedFrom)}.
                    {recent.partialCoverage ? " Tracking began inside the last 30 days; coverage is partial." : " Last 30 days."}
                    {" "}This can include relinks; earlier activity is not removed and departed profiles are excluded.
                </p> : <p className="text-xs text-amber-300">{data.recent.status === "unavailable" && data.recent.reason === "COHORT_LIMIT" ? "Recent cohort exceeds the reporting limit." : "Recent role-link tracking is not available."}</p>}
                <div className="grid gap-3 sm:grid-cols-2">
                    <Metric label="Artists with in-app submission records" value={format(data.current.artistsWithSubmissions)} note="Separate channel; not necessarily downstream of an email delivery." />
                    <Metric label="Recently linked profiles with submissions" value={recent ? format(recent.progress.artistsWithSubmissions) : "—"} />
                </div>
            </section>
            <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-xl font-semibold">Subscription progress</h2>
                    <Link href="/admin/revenue" className="rounded-lg border border-emerald-500/25 px-3 py-2 text-sm text-emerald-400 hover:bg-emerald-500/10">View verified Stripe figures</Link>
                </div>
                <p className="text-sm text-zinc-400">Current database entitlements, independent of activation steps. These are not verified payments.</p>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Metric label="FREE plan" value={format(data.current.billing.free)} />
                    <Metric label="TRIALING status" value={format(data.current.billing.trialing)} />
                    <Metric label="PRO · ACTIVE" value={format(data.current.billing.proActive)} />
                    <Metric label="PRO · ACTIVE with Stripe references" value={format(data.current.billing.linkedProActive)} note="Stored customer and subscription IDs; see Revenue & Billing for payment evidence." />
                </div>
                <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#101512]">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-white/10 text-xs uppercase text-zinc-400">
                            <tr><th className="px-5 py-3">Plan</th><th className="px-5 py-3">Current status</th><th className="px-5 py-3 text-right">All current</th><th className="px-5 py-3 text-right">Recently linked</th></tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {data.current.billing.distribution.map(row=>{
                                const rr=recent?.progress.billing.distribution.find(r=>r.plan===row.plan && r.status===row.status);
                                return <tr key={`${row.plan}:${row.status}`}>
                                    <td className="px-5 py-3">{row.plan}</td><td className="px-5 py-3 text-zinc-400">{row.status}</td>
                                    <td className="px-5 py-3 text-right">{format(row.count)}</td><td className="px-5 py-3 text-right">{recent ? format(rr?.count ?? 0) : "—"}</td>
                                </tr>;
                            })}
                            {data.current.billing.distribution.length===0 && <tr><td className="px-5 py-4 text-zinc-400" colSpan={4}>No current linked non-founder artist profiles.</td></tr>}
                        </tbody>
                    </table>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    <Metric label="PAST_DUE status" value={format(data.current.billing.pastDue)} />
                    <Metric label="Marked to cancel at period end" value={format(data.current.billing.cancelAtPeriodEnd)} />
                </div>
            </section>
            <section className="space-y-4">
                <h2 className="text-xl font-semibold">Measurements not connected</h2>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Metric label="Website visitors" value="—" note="No qualified first-party visitor measurement connected." />
                    <Metric label="Visitor to signup conversion" value="—" note="Requires matching visitor and registration events." />
                    <Metric label="Trial to paid conversion" value="—" note="Requires complete trial cohorts and confirmed payments." />
                    <Metric label="Renewal & campaign attribution" value="—" note="Requires subscription history and acquisition source linkage." />
                </div>
            </section>
        </>}
    </main>;
}
