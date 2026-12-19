import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";

export const dynamic = "force-dynamic";
const API = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100").replace(/\/$/, "");
type States=Record<string,number>;
type Available={
    status:"available";readElapsedMs:number;
    matching:{statuses:States;due:number;overdue:number;runningOlderThanThreshold:number;runningWithoutLock:number;
        updatedLast24Hours:States;latestTerminal:{status:string;updatedAt:string}|null};
    agents:{taskStatuses:States;due:number;runningOlderThanThreshold:number;runningWithoutStart:number;
        tasksUpdatedLast24Hours:States;runsStartedLast24Hours:States;runsOlderThanThreshold:number;
        latestManager:{status:string;startedAt:string;completedAt:string|null}|null};
    email:{outreachSentAtLast24Hours:number;outreachFailedAtLast24Hours:number;reservationsOlderThanThreshold:number;
        pitchDeliveryRecordedLast24Hours:number;pitchStatesUpdatedLast24Hours:States;businessSentAtLast24Hours:number;
        businessSendingNeedsReview:number};
};
type Snapshot={ok:true;asOf:string;last24HoursFrom:string;respondingProcessUptimeSeconds:number;
    thresholds:{reviewMinutes:number;queuedOverdueMinutes:number};
    configuration:Record<string,boolean>;
    data:Available|{status:"unavailable"}};
const cfgLabels:Record<string,string>={stripeRevenue:"Stripe revenue reporting",stripeBilling:"Stripe billing",spotify:"Spotify",
    resend:"Resend",openai:"OpenAI",clerkLifecycle:"Clerk lifecycle webhook"};
const n=(value:number)=>new Intl.NumberFormat("en-GB").format(value);
const date=(value:string)=>new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Amsterdam"}).format(new Date(value));
function uptime(seconds:number) {
    const days=Math.floor(seconds/86400),hours=Math.floor((seconds%86400)/3600),minutes=Math.floor((seconds%3600)/60);
    return days ? `${days}d ${hours}h ${minutes}m` : `${hours}h ${minutes}m`;
}
function Metric({label,value,note,review=false}:{label:string;value:string;note?:string;review?:boolean}) {
    return <div className={`min-w-0 rounded-2xl border p-5 ${review ? "border-amber-500/25 bg-amber-500/5":"border-white/10 bg-[#101512]"}`}>
        <p className="text-sm text-zinc-400">{label}</p>
        <p className={`mt-3 break-words text-2xl font-semibold ${review?"text-amber-300":"text-white"}`}>{value}</p>
        {note && <p className="mt-2 text-xs leading-relaxed text-zinc-400">{note}</p>}
    </div>;
}
function StateTable({all,recent,recentLabel="Updated in last 24h"}:{all:States;recent?:States;recentLabel?:string}) {
    const statuses=Array.from(new Set([...Object.keys(all),...Object.keys(recent??{})]));
    return <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#101512]">
        <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs uppercase text-zinc-400">
                <tr><th className="px-5 py-3">Current status</th><th className="px-5 py-3 text-right">{recent?"All records":recentLabel}</th>
                {recent && <th className="px-5 py-3 text-right">{recentLabel}</th>}</tr>
            </thead>
            <tbody className="divide-y divide-white/5">
                {statuses.map(status=><tr key={status}><td className="px-5 py-3">{status.replace(/_/g," ")}</td>
                    <td className="px-5 py-3 text-right">{n(all[status]??0)}</td>
                    {recent && <td className="px-5 py-3 text-right">{n(recent[status]??0)}</td>}</tr>)}
                {statuses.length===0 && <tr><td className="px-5 py-4 text-zinc-400" colSpan={recent?3:2}>No matching records.</td></tr>}
            </tbody>
        </table>
    </div>;
}
async function load(token:string):Promise<Snapshot|null> {
    try {
        const response=await fetch(`${API}/admin/system/health`,{headers:{Authorization:`Bearer ${token}`},
            cache:"no-store",signal:AbortSignal.timeout(25000)});
        if (!response.ok) return null;
        const data=await response.json() as Snapshot;
        if (!data?.ok || !data.data || !data.configuration || !data.thresholds ||
            !Number.isFinite(Date.parse(data.asOf)) || !Number.isFinite(Date.parse(data.last24HoursFrom))) return null;
        if (data.data.status==="available" && (!data.data.matching || !data.data.agents || !data.data.email)) return null;
        if (data.data.status!=="available" && data.data.status!=="unavailable") return null;
        return data;
    } catch {return null;}
}
const action="rounded-lg border border-emerald-500/25 px-3 py-2 text-sm text-emerald-400 hover:bg-emerald-500/10";
export default async function SystemHealthPage() {
    const {userId,getToken}=await auth();
    if (!userId) redirect("/");
    const token=await getToken();
    const snapshot=token ? await load(token) : null;
    const data=snapshot?.data.status==="available" ? snapshot.data : null;
    return <main className="mx-auto max-w-[1500px] space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <header><h1 className="text-3xl font-semibold tracking-tight">System Health Center</h1>
            <p className="mt-2 text-sm text-zinc-400">On-demand operational diagnostics for the API, job queues, agent team and delivery records.</p></header>
        {!snapshot ? <div role="alert" className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5 text-sm text-amber-200">
            A valid health snapshot could not be retrieved. Check founder access and backend availability; individual services have not been independently tested.
        </div> : <>
            <p className="text-xs text-zinc-400">Snapshot: {date(snapshot.asOf)} (Amsterdam) · Recent window starts {date(snapshot.last24HoursFrom)}.</p>
            <section className="space-y-4">
                <h2 className="text-xl font-semibold">Service evidence</h2>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Metric label="Backend response" value="Received" note="This authenticated API request returned a snapshot." />
                    <Metric label="Database diagnostics" value={data?"Read succeeded":"Unavailable"} review={!data}
                        note={data?`Snapshot queries completed in ${n(data.readElapsedMs)} ms, including transaction overhead.`:"Queries failed or could not complete; not necessarily a database outage."} />
                    <Metric label="Responding process uptime" value={uptime(snapshot.respondingProcessUptimeSeconds)} note="Uptime of this backend process only, not service-wide availability." />
                    <Metric label="Independent worker heartbeat" value="Not connected" note="Recent job records below are evidence, not live worker status." />
                </div>
            </section>
            {data ? <>
                <section className="space-y-4">
                    <h2 className="text-xl font-semibold">Matching queue</h2>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <Metric label="Queued and due" value={n(data.matching.due)} note="Scheduled time reached." />
                        <Metric label={`Queued over ${snapshot.thresholds.queuedOverdueMinutes} minutes past due`} value={n(data.matching.overdue)} review={data.matching.overdue>0} />
                        <Metric label={`Running lock older than ${snapshot.thresholds.reviewMinutes} minutes`} value={n(data.matching.runningOlderThanThreshold)} review={data.matching.runningOlderThanThreshold>0} note="Review threshold; not proof of failure." />
                        <Metric label="Running without lock" value={n(data.matching.runningWithoutLock)} review={data.matching.runningWithoutLock>0} />
                    </div>
                    <StateTable all={data.matching.statuses} recent={data.matching.updatedLast24Hours} />
                    <p className="text-sm text-zinc-400">{data.matching.latestTerminal
                        ? <>Latest terminal record: <span className="text-zinc-200">{data.matching.latestTerminal.status}</span> · updated {date(data.matching.latestTerminal.updatedAt)}.</>
                        : "No terminal matching job record found."} {" "}Updated records are not a full execution history.</p>
                </section>
                <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Agent operations</h2><Link href="/admin/agents" className={action}>Agent Team</Link></div>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <Metric label="Pending and due" value={n(data.agents.due)} note="Scheduled tasks, not automatic sending." />
                        <Metric label="Waiting for review" value={n(data.agents.taskStatuses.WAITING_REVIEW??0)} note="Normal human review queue." />
                        <Metric label="Long-running or missing start (tasks)" value={n(data.agents.runningOlderThanThreshold+data.agents.runningWithoutStart)}
                            review={data.agents.runningOlderThanThreshold+data.agents.runningWithoutStart>0}
                            note={`Running for more than ${snapshot.thresholds.reviewMinutes} minutes, or no recorded start.`} />
                        <Metric label="Long-running agent runs" value={n(data.agents.runsOlderThanThreshold)} review={data.agents.runsOlderThanThreshold>0}
                            note={`RUNNING since before the ${snapshot.thresholds.reviewMinutes}-minute threshold; check logs if needed.`} />
                    </div>
                    <StateTable all={data.agents.taskStatuses} recent={data.agents.tasksUpdatedLast24Hours} />
                    <h3 className="text-lg font-semibold">Agent runs started in the last 24 hours</h3>
                    <StateTable all={data.agents.runsStartedLast24Hours} recentLabel="Runs" />
                    <p className="text-sm text-zinc-400">{data.agents.latestManager
                        ? <>Latest manager run: <span className="text-zinc-200">{data.agents.latestManager.status}</span> · started {date(data.agents.latestManager.startedAt)}
                            {data.agents.latestManager.completedAt ? ` · completed ${date(data.agents.latestManager.completedAt)}` : ""}.</>
                        : "No recorded manager run."} {" "}This does not verify each sub-agent or the next schedule.</p>
                </section>
                <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Email operations</h2><Link href="/admin/mailbox" className={action}>Business Inbox</Link></div>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <Metric label="Outreach sent records · 24h" value={n(data.email.outreachSentAtLast24Hours)} note="Stored sent timestamp, not proof of delivery." />
                        <Metric label="Outreach failure records · 24h" value={n(data.email.outreachFailedAtLast24Hours)} review={data.email.outreachFailedAtLast24Hours>0} />
                        <Metric label="Pitch delivery recorded · 24h" value={n(data.email.pitchDeliveryRecordedLast24Hours)} note="Current DELIVERED status with timestamp and provider reference." />
                        <Metric label="Business email sent records · 24h" value={n(data.email.businessSentAtLast24Hours)} note="Separate business mailbox sent timestamps." />
                        <Metric label="Old outreach reservations" value={n(data.email.reservationsOlderThanThreshold)} review={data.email.reservationsOlderThanThreshold>0}
                            note={`RESERVED for over ${snapshot.thresholds.reviewMinutes} minutes.`} />
                        <Metric label="Business sends needing review" value={n(data.email.businessSendingNeedsReview)} review={data.email.businessSendingNeedsReview>0}
                            note="SENDING beyond review threshold or missing start. Do not retry blindly." />
                    </div>
                    <h3 className="text-lg font-semibold">Email pitch records updated in the last 24 hours</h3>
                    <StateTable all={data.email.pitchStatesUpdatedLast24Hours} recentLabel="Records" />
                    <p className="text-xs text-zinc-400">These are database records, not live provider health or an exhaustive sending history. No test emails are sent by this page.</p>
                </section>
            </> : <p className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5 text-sm text-amber-200">Queue, agent and email figures are withheld until the diagnostics read succeeds.</p>}
            <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Integration configuration</h2><Link href="/admin/revenue" className={action}>Revenue &amp; Billing</Link></div>
                <div className="rounded-2xl border border-white/10 bg-[#101512] divide-y divide-white/5">
                    {Object.entries(snapshot.configuration).map(([key,configured])=><div key={key} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                        <span className="font-medium">{cfgLabels[key]??key}</span>
                        <span className={`rounded-full border px-3 py-1 text-xs ${configured?"border-white/10 text-zinc-300":"border-amber-500/25 text-amber-300"}`}>{configured?"Expected variables detected":"Expected variables not detected"}</span>
                    </div>)}
                </div>
                <p className="text-xs leading-relaxed text-zinc-400">Configuration presence does not verify credentials, external service health, Spotify commercial authorisation, API permissions or worker environment settings. No secret values are returned and no external API is probed.</p>
            </section>
            <p className="text-xs text-zinc-500">On-demand snapshot only. Independent uptime, continuous alerts and scheduled worker heartbeats are not connected in V1.</p>
        </>}
    </main>;
}
