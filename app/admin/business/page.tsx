import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { redirect } from "next/navigation";

const API = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100").replace(/\/$/, "");
export const dynamic = "force-dynamic";

type Range = 3 | 6 | 12;
type RoleCounts = { profiles: number; linked: number; unlinked: number; founderLinked: number };
type Month = { month: string; partial: boolean; artistProfilesCreated: number; curatorProfilesCreated: number; artistsAddingTracks: number };
type Growth = {
  ok: true; asOf: string; timeZone: "Europe/Amsterdam"; monthCount: Range;
  current: { artists: RoleCounts; curators: RoleCounts };
  months: Month[];
  lifecycle?: Lifecycle;
  billing: { proActiveWithStripeReference: number; trialStatus: number; pastDueStatus: number;
    pendingCancellation: number; distribution: { plan: string; status: string; count: number }[];
    paymentVerification: "NOT_RECONCILED" };
};
const nf = new Intl.NumberFormat("en-GB");
const panel = "rounded-2xl border border-white/10 bg-[#141b17] p-5 md:p-6";
const dateFormatter = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Amsterdam" });
const monthFormatter = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
function isCount(value: unknown): value is number { return Number.isSafeInteger(value) && Number(value) >= 0; }
function isRole(value: RoleCounts | undefined) {
  return !!value && [value.profiles, value.linked, value.unlinked, value.founderLinked].every(isCount)
    && value.linked + value.unlinked === value.profiles && value.founderLinked <= value.linked;
}
function validResponse(data: Growth, range: Range) {
  return data?.ok === true && data.timeZone === "Europe/Amsterdam" && data.monthCount === range
    && Number.isFinite(Date.parse(data.asOf)) && isRole(data.current?.artists) && isRole(data.current?.curators)
    && Array.isArray(data.months) && data.months.length === range
    && data.months.every(row => /^\d{4}-(0[1-9]|1[0-2])$/.test(row.month) && typeof row.partial === "boolean"
      && [row.artistProfilesCreated, row.curatorProfilesCreated, row.artistsAddingTracks].every(isCount))
    && (!data.lifecycle?.startedAt || validLifecycle(data.lifecycle, range))
    && data.billing?.paymentVerification === "NOT_RECONCILED"
    && [data.billing.proActiveWithStripeReference, data.billing.trialStatus, data.billing.pastDueStatus, data.billing.pendingCancellation].every(isCount)
    && Array.isArray(data.billing.distribution) && data.billing.distribution.every(row => typeof row.plan === "string" && typeof row.status === "string" && isCount(row.count));
}
async function loadGrowth(range: Range): Promise<{ data: Growth | null; error: string | null }> {
  const { userId, getToken } = await auth();
  if (!userId) redirect("/");
  const token = await getToken();
  if (!token) return { data: null, error: "Authentication unavailable. Sign in again." };
  try {
    const response = await fetch(`${API}/admin/business/growth?months=${range}`, {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store"
    });
    if (response.status === 403) return { data: null, error: "Founder access required." };
    if (!response.ok) return { data: null, error: `Growth reporting unavailable (${response.status}).` };
    const data: Growth = await response.json();
    if (!validResponse(data, range)) return { data: null, error: "An unexpected growth reporting response was received." };
    return { data, error: null };
  } catch {
    return { data: null, error: "Could not reach the growth reporting API." };
  }
}
function Stat({ label, value, detail }: { label: string; value: number | null; detail: string }) {
  return <div className="min-w-0 rounded-2xl border border-white/10 bg-[#141b17] p-5">
    <p className="text-sm font-medium text-zinc-400">{label}</p>
    <p className={`mt-3 text-3xl font-semibold tabular-nums ${value === null ? "text-zinc-400" : "text-emerald-400"}`}>
      {value === null ? "—" : nf.format(value)}
    </p>
    <p className="mt-2 text-xs leading-relaxed text-zinc-400">{detail}</p>
  </div>;
}
function RoleSummary({ label, role }: { label: string; role: RoleCounts }) {
  const details = [["Total database profiles", role.profiles], ["Linked to a Clerk user", role.linked],
    ["No linked Clerk user", role.unlinked], ["Of linked profiles: founder", role.founderLinked]] as const;
  return <section className={panel}>
    <h2 className="text-lg font-semibold">{label}</h2>
    <dl className="mt-4 divide-y divide-white/10">
      {details.map(([title, amount]) => <div key={title} className="flex items-center justify-between gap-4 py-3 text-sm">
        <dt className="text-zinc-400">{title}</dt><dd className="font-semibold tabular-nums">{nf.format(amount)}</dd>
      </div>)}
    </dl>
  </section>;
}
function Bar({ count, max, color }: { count: number; max: number; color: string }) {
  return <div className="flex items-center gap-3">
    <span className="w-9 shrink-0 text-right font-medium tabular-nums">{nf.format(count)}</span>
    <div aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${count === 0 ? 0 : count / Math.max(1, max) * 100}%` }} />
    </div>
  </div>;
}
function History({ months }: { months: Month[] }) {
  const maxProfiles = Math.max(1, ...months.flatMap(row => [row.artistProfilesCreated, row.curatorProfilesCreated]));
  const maxActivity = Math.max(1, ...months.map(row => row.artistsAddingTracks));
  return <section className={panel}>
    <h2 className="text-lg font-semibold">Monthly profile creation & activity</h2>
    <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">Counts by original database creation date for profiles that are linked today. Existing profiles may have been linked later. These are not verified historical sign-up counts.</p>
    <div className="mt-5 overflow-x-auto">
      <table className="w-full min-w-[670px] border-collapse text-sm">
        <thead className="text-left text-xs text-zinc-400"><tr className="border-b border-white/10">
          <th scope="col" className="py-3 pr-4 font-medium">Month</th>
          <th scope="col" className="w-[27%] px-3 py-3 font-medium text-emerald-300">Artist profiles created</th>
          <th scope="col" className="w-[27%] px-3 py-3 font-medium text-teal-300">Curator profiles created</th>
          <th scope="col" className="w-[27%] px-3 py-3 font-medium text-sky-300">Artists adding tracks</th>
        </tr></thead>
        <tbody className="divide-y divide-white/5">
          {months.map(row => <tr key={row.month} className="hover:bg-white/[0.025]">
            <th scope="row" className="whitespace-nowrap py-3 pr-4 text-left font-medium">{monthFormatter.format(new Date(`${row.month}-01T00:00:00Z`))}{row.partial && <span className="ml-2 text-[10px] font-normal text-zinc-400">MTD</span>}</th>
            <td className="px-3 py-3"><Bar count={row.artistProfilesCreated} max={maxProfiles} color="bg-emerald-400" /></td>
            <td className="px-3 py-3"><Bar count={row.curatorProfilesCreated} max={maxProfiles} color="bg-teal-500" /></td>
            <td className="px-3 py-3"><Bar count={row.artistsAddingTracks} max={maxActivity} color="bg-sky-400" /></td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <p className="mt-4 text-xs leading-relaxed text-zinc-400">MTD = current month to date. Artist and curator creation bars share a scale; activity uses its own scale. Track activity counts distinct currently linked artist profiles with at least one track record created in that month. It does not measure logins or all product usage.</p>
  </section>;
}
function Billing({ data }: { data: Growth["billing"] }) {
  return <section className={panel}>
    <h2 className="text-lg font-semibold">Subscription status</h2>
    <p className="mt-2 text-sm leading-relaxed text-zinc-400">Recorded states of linked artist profiles, not verified paid customers or invoices. Stripe reconciliation is not part of this release.</p>
    <div className="mt-5 grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
      <Stat label="Active PRO with Stripe reference" value={data.proActiveWithStripeReference} detail="ACTIVE + PRO + stored Stripe customer and subscription IDs." />
      <Stat label="Trialing" value={data.trialStatus} detail="Recorded TRIALING subscription status." />
      <Stat label="Past due" value={data.pastDueStatus} detail="Recorded PAST_DUE subscription status." />
      <Stat label="Cancellation scheduled" value={data.pendingCancellation} detail="Cancellation flag set. May overlap other statuses." />
    </div>
    <div className="mt-5 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b border-white/10 text-xs text-zinc-400"><th scope="col" className="py-3 pr-4 font-medium">Plan</th><th scope="col" className="py-3 font-medium">Recorded subscription status</th><th scope="col" className="py-3 text-right font-medium">Profiles</th></tr></thead>
        <tbody className="divide-y divide-white/5">{data.distribution.map(row => <tr key={`${row.plan}-${row.status}`}><td className="py-3 pr-4 font-medium">{row.plan}</td><td className="py-3 text-zinc-300">{row.status}</td><td className="py-3 text-right tabular-nums">{nf.format(row.count)}</td></tr>)}</tbody>
      </table>
      {!data.distribution.length && <p className="py-4 text-sm text-zinc-400">No linked artist profiles.</p>}
    </div>
  </section>;
}
type LifecycleCounts = {
  artistLinks: number; curatorLinks: number; artistDepartures: number; curatorDepartures: number;
  clerkDepartures: number; curatorReviewers: number; scheduledCancellations: number; canceledStates: number; trialToActive: number;
};
type Lifecycle = { startedAt: string; clerkWebhookConfigured: boolean; clerkFirstVerifiedAt: string | null;
  clerkLastVerifiedAt: string | null; months: {month: string; partial: boolean; partialCoverage: boolean; counts: LifecycleCounts | null}[];
  paidChurn: null; trialConversion: null };
function validLifecycle(data: Lifecycle | undefined, range: Range) {
  return !!data && Number.isFinite(Date.parse(data.startedAt)) && typeof data.clerkWebhookConfigured === "boolean"
    && (data.clerkFirstVerifiedAt === null || Number.isFinite(Date.parse(data.clerkFirstVerifiedAt)))
    && (data.clerkLastVerifiedAt === null || Number.isFinite(Date.parse(data.clerkLastVerifiedAt)))
    && Array.isArray(data.months) && data.months.length === range
    && data.months.every(row => /^\d{4}-(0[1-9]|1[0-2])$/.test(row.month) && typeof row.partial === "boolean" && typeof row.partialCoverage === "boolean"
      && (row.counts === null || [row.counts.artistLinks,row.counts.curatorLinks,row.counts.artistDepartures,row.counts.curatorDepartures,row.counts.clerkDepartures,row.counts.curatorReviewers,row.counts.scheduledCancellations,row.counts.canceledStates,row.counts.trialToActive].every(isCount)));
}
function LifecycleHistory({ data }: { data: Lifecycle }) {
  const current = data.months[data.months.length - 1]?.counts ?? null;
  const webhookStatus = !data.clerkWebhookConfigured ? "Not configured"
    : data.clerkLastVerifiedAt ? `Last signed delivery ${dateFormatter.format(new Date(data.clerkLastVerifiedAt))}`
    : "Configured · awaiting first signed delivery";
  return <section className={panel}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold">Registration &amp; retention history</h2>
        <p className="mt-2 text-sm text-zinc-400">Event recording since {dateFormatter.format(new Date(data.startedAt))} · Amsterdam time.</p>
      </div>
      <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs">
        <span className="text-zinc-400">Clerk deletion reporting: </span><span className={data.clerkLastVerifiedAt && data.clerkWebhookConfigured ? "text-emerald-300" : "text-amber-300"}>{webhookStatus}</span>
      </div>
    </div>
    <p className="mt-3 text-sm leading-relaxed text-zinc-400">Role links and departures count recorded profile transitions, not unique people or verified historical sign-ups. Returning profiles can link again. Local unlinking and confirmed Clerk deletions are deduplicated. Earlier months are unavailable; deletion delivery coverage has not been independently reconciled.</p>
    <div className="mt-5 grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
      <Stat label="Artist role links this month" value={current?.artistLinks ?? null} detail="New linked artist role events since tracking began." />
      <Stat label="Curator role links this month" value={current?.curatorLinks ?? null} detail="New linked curator role events since tracking began." />
      <Stat label="Observed role departures" value={current ? current.artistDepartures + current.curatorDepartures : null} detail={current ? `${nf.format(current.clerkDepartures)} confirmed via Clerk; includes local unlink/delete events.` : "Not measured."} />
      <Stat label="Net observed role movement" value={current ? current.artistLinks + current.curatorLinks - current.artistDepartures - current.curatorDepartures : null} detail="Role links minus observed departures. Not a complete customer growth rate." />
      <Stat label="Curators reviewing submissions" value={current?.curatorReviewers ?? null} detail="Distinct curator profiles with recorded review updates this month." />
      <Stat label="Cancellation flags set" value={current?.scheduledCancellations ?? null} detail="Stored subscription status transitions; not confirmed Stripe events." />
      <Stat label="Canceled states recorded" value={current?.canceledStates ?? null} detail="Changes into CANCELED in the database; includes possible test records." />
      <Stat label="Trial to active transitions" value={current?.trialToActive ?? null} detail="TRIALING to ACTIVE on the same recorded subscription; not payment verification." />
    </div>
    <div className="mt-5 overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-sm">
        <thead className="border-b border-white/10 text-xs text-zinc-400"><tr>
          {['Month','Artist links','Curator links','Artist departures','Curator departures','Net movement','Curators reviewing','Canceled states','Trial → Active'].map((head,i)=><th key={head} scope="col" className={`px-3 py-3 font-medium ${i===0?'text-left':'text-right'}`}>{head}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-white/5">{data.months.map(row=>{
          const c=row.counts;
          const vals=c ? [c.artistLinks,c.curatorLinks,c.artistDepartures,c.curatorDepartures,c.artistLinks+c.curatorLinks-c.artistDepartures-c.curatorDepartures,c.curatorReviewers,c.canceledStates,c.trialToActive] : [null,null,null,null,null,null,null,null];
          return <tr key={row.month}><th scope="row" className="whitespace-nowrap px-3 py-3 text-left font-medium">{monthFormatter.format(new Date(`${row.month}-01T00:00:00Z`))}{(row.partial || row.partialCoverage)&&<span className="ml-1 text-[10px] font-normal text-zinc-400">partial</span>}</th>
            {vals.map((val,i)=><td key={i} className="px-3 py-3 text-right tabular-nums">{val===null?'—':nf.format(val)}</td>)}
          </tr>;
        })}</tbody>
      </table>
    </div>
    <p className="mt-3 text-xs text-zinc-400">Partial = current month or recording started mid-month. Founder and other test profiles may be included. A deletion event is reporting only; it does not delete database records, change access or cancel a subscription.</p>
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      <Stat label="Paid subscriber churn" value={null} detail="Requires verified starting cohorts and ended paid subscriptions." />
      <Stat label="Paid trial conversion rate" value={null} detail="Requires Stripe payment and completed-trial reconciliation." />
    </div>
  </section>;
}

export default async function BusinessGrowthPage({ searchParams }: { searchParams: Promise<{ months?: string | string[] }> }) {
  const query = await searchParams;
  const range: Range = query.months === "3" ? 3 : query.months === "6" ? 6 : 12;
  const { data, error } = await loadGrowth(range);
  const currentMonth = data?.months[data.months.length - 1];
  return <main className="space-y-6 p-5 md:p-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><Link href="/admin" className="text-sm text-emerald-400 hover:underline">Business Overview</Link>
        <h1 className="mt-2 text-3xl font-bold md:text-4xl">Users &amp; Growth</h1>
        <p className="mt-2 text-sm text-zinc-400">Account profiles, monthly growth indicators and recorded subscription states.</p></div>
      <div className="flex flex-wrap items-center gap-2" aria-label="Reporting period">
        {([3,6,12] as const).map(months => <Link key={months} aria-current={months === range ? "page" : undefined} href={`/admin/business?months=${months}`} className={`rounded-lg border px-3 py-2 text-sm ${months === range ? "border-emerald-400 bg-emerald-500/15 text-emerald-300" : "border-white/10 text-zinc-300 hover:bg-white/5"}`}>{months} months</Link>)}
      </div>
    </header>
    {error && <div role="alert" className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-sm text-amber-300">{error} No profile counts are shown until a valid response is available.</div>}
    {data && <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm">
        <span className="text-emerald-300">Database reporting · read-only</span><span className="text-zinc-400">As of {dateFormatter.format(new Date(data.asOf))} · Amsterdam time</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        <Stat label="Linked artist profiles" value={data.current.artists.linked} detail="Artist profiles linked to a Clerk identity." />
        <Stat label="Linked curator profiles" value={data.current.curators.linked} detail="Curator profiles linked to a Clerk identity." />
        <Stat label="Unlinked curator profiles" value={data.current.curators.unlinked} detail="Directory, imported and other profiles without a linked identity." />
        <Stat label="Artists adding tracks this month" value={currentMonth?.artistsAddingTracks ?? null} detail="Distinct linked artists with track records created this month." />
      </div>
      <p className="px-1 text-xs leading-relaxed text-zinc-400">Linked profiles are not checked against the live Clerk directory. The founder and other test accounts may be included. Artist and curator roles can belong to the same person; do not add them as unique customers.</p>
      <div className="grid gap-4 xl:grid-cols-2"><RoleSummary label="Artist accounts" role={data.current.artists} /><RoleSummary label="Curator accounts" role={data.current.curators} /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Stat label="Artist profiles created this month" value={currentMonth?.artistProfilesCreated ?? null} detail="Currently linked records, by profile creation date." />
        <Stat label="Curator profiles created this month" value={currentMonth?.curatorProfilesCreated ?? null} detail="Currently linked records, by profile creation date. Not claim or sign-up date." />
      </div>
      <History months={data.months} />
      <Billing data={data.billing} />
      {data.lifecycle?.startedAt && validLifecycle(data.lifecycle, range) ? <LifecycleHistory data={data.lifecycle} /> : <section className={panel}>
        <h2 className="text-lg font-semibold">Registration &amp; retention history</h2>
        <p className="mt-2 text-sm text-zinc-400">Event recording is not enabled yet. Historical registrations and departures remain unknown.</p>
      </section>}
    </>}
  </main>;
}
