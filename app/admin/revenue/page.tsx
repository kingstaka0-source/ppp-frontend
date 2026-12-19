import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
const API = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100").replace(/\/$/, "");

type StripeSnapshot = {
    status: "available";
    currency: "EUR";
    movements: {
        grossMinor: number; refundDebitsMinor: number; transactionFeesMinor: number;
        selectedNetMinor: number; chargeCount: number; refundCount: number;
        chargeCustomers: number; otherCurrencyCount: number; unlinkedCount: number;
    };
    subscriptions: {
        active: number; trialing: number; pastDue: number; canceled: number; other: number;
        pendingCancellation: number; activePositivePaidInvoice: number;
        monthlyListValueMinor: number; monthlyListValueIncluded: number;
        monthlyListValueExcluded: number; matchedReferences: number; unmatchedReferences: number;
    };
    missingCustomerReferenceCount: number;
} | { status: "unavailable"; reason: string };

type Snapshot = {
    ok: true; asOf: string; from: string; to: string;
    stripe: StripeSnapshot;
    database: { distribution: { plan: string; status: string; count: number }[]; pendingCancellation: number };
    agentCosts: { estimatedUsd: number; runs: number };
    operatingExpensesComplete: false;
};

const eur = (minor: number) => new Intl.NumberFormat("en-IE", {
    style: "currency", currency: "EUR"
}).format(minor / 100);
const usd = (value: number) => new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4
}).format(value);
const count = (value: number) => new Intl.NumberFormat("en-GB").format(value);
const date = (value: string) => new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Amsterdam"
}).format(new Date(value));

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
    return (
        <div className="min-w-0 rounded-2xl border border-white/10 bg-[#101512] p-5">
            <p className="text-sm font-medium text-zinc-400">{label}</p>
            <p className="mt-3 break-words text-2xl font-semibold text-white">{value}</p>
            {note && <p className="mt-2 text-xs leading-relaxed text-zinc-500">{note}</p>}
        </div>
    );
}

async function loadSnapshot(token: string): Promise<Snapshot | null> {
    try {
        const response = await fetch(`${API}/admin/business/revenue`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
            signal: AbortSignal.timeout(25000)
        });
        if (!response.ok) return null;
        const data = await response.json() as Snapshot;
        if (!data?.ok || !Array.isArray(data.database?.distribution) ||
            !data.agentCosts || !data.stripe ||
            !Number.isFinite(Date.parse(data.from)) || !Number.isFinite(Date.parse(data.to))) return null;
        if (data.stripe.status !== "available" && data.stripe.status !== "unavailable") return null;
        if (data.stripe.status === "available" && (!data.stripe.movements || !data.stripe.subscriptions)) return null;
        return data;
    } catch { return null; }
}

const reasons: Record<string, string> = {
    NOT_CONFIGURED: "A dedicated live, read-only Stripe connection has not been configured.",
    NON_LIVE_OR_UNRESTRICTED_KEY: "The revenue connection requires a restricted live Stripe key.",
    READ_FAILED_OR_LIMIT_REACHED: "Stripe data could not be read completely. Totals are withheld rather than reported as zero."
};

export default async function RevenuePage() {
    // The existing admin layout and backend requireAdmin middleware protect access.
    const { userId, getToken } = await auth();
    if (!userId) redirect("/");
    const token = await getToken();
    const snapshot = token ? await loadSnapshot(token) : null;

    return (
        <main className="mx-auto max-w-[1500px] space-y-8 px-4 py-8 sm:px-6 lg:px-8">
            <header>
                <h1 className="text-3xl font-semibold tracking-tight">Revenue &amp; Billing</h1>
                <p className="mt-2 text-sm text-zinc-400">Track receipts, subscriptions and operating costs.</p>
            </header>
            {!snapshot ? (
                <div role="alert" className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5 text-sm text-amber-200">
                    Revenue intelligence is unavailable. Check backend availability and reload this page.
                </div>
            ) : (
                <>
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
                        <span>Last 30 days: {date(snapshot.from)} – {date(snapshot.to)} (Amsterdam)</span>
                        <span className="rounded-full border border-white/10 px-3 py-1">Snapshots may be cached for 5 minutes</span>
                    </div>
                    <section className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 className="text-xl font-semibold">Stripe receipts</h2>
                            <span className={snapshot.stripe.status === "available"
                                ? "rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400"
                                : "rounded-full bg-amber-500/10 px-3 py-1 text-xs text-amber-300"}>
                                {snapshot.stripe.status === "available" ? "Live Stripe · linked customers" : "Stripe unavailable"}
                            </span>
                        </div>
                        {snapshot.stripe.status === "unavailable" ? (
                            <>
                                <p role="status" className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-200">
                                    {reasons[snapshot.stripe.reason] || "Stripe data is unavailable."}
                                </p>
                                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                    <Metric label="Gross receipts" value="—" />
                                    <Metric label="Refund debits" value="—" />
                                    <Metric label="Related Stripe fees" value="—" />
                                    <Metric label="Net selected movements" value="—" />
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                    <Metric label="Gross receipts" value={eur(snapshot.stripe.movements.grossMinor)}
                                        note={`${count(snapshot.stripe.movements.chargeCount)} charge movements · ${count(snapshot.stripe.movements.chargeCustomers)} distinct customers`} />
                                    <Metric label="Refund debits" value={eur(snapshot.stripe.movements.refundDebitsMinor)}
                                        note={`${count(snapshot.stripe.movements.refundCount)} refund debit movements`} />
                                    <Metric label="Related Stripe fees" value={eur(snapshot.stripe.movements.transactionFeesMinor)}
                                        note="Fees on the included charge and refund movements" />
                                    <Metric label="Net selected movements" value={eur(snapshot.stripe.movements.selectedNetMinor)}
                                        note="Receipts minus refund debits and related fees" />
                                </div>
                                <p className="text-xs leading-relaxed text-zinc-400">
                                    EUR Stripe balance movements linked to stored TuneReach customer IDs only, including pending balance funds.
                                    Not a bank payout, accounting revenue or profit. Excludes dispute movements, refund reversals, standalone fees and non-EUR settlements;
                                    taxes are not separated. {count(snapshot.stripe.movements.otherCurrencyCount)} linked non-EUR and {count(snapshot.stripe.movements.unlinkedCount)} unmatched movements excluded.
                                </p>
                            </>
                        )}
                    </section>
                    <section className="space-y-4">
                        <h2 className="text-xl font-semibold">Stripe subscriptions</h2>
                        {snapshot.stripe.status === "available" ? (
                            <>
                                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                    <Metric label="Active subscriptions" value={count(snapshot.stripe.subscriptions.active)} />
                                    <Metric label="Trialing" value={count(snapshot.stripe.subscriptions.trialing)} />
                                    <Metric label="Past due" value={count(snapshot.stripe.subscriptions.pastDue)} />
                                    <Metric label="Pending cancellation" value={count(snapshot.stripe.subscriptions.pendingCancellation)} />
                                    <Metric label="Canceled" value={count(snapshot.stripe.subscriptions.canceled)} />
                                    <Metric label="Other status" value={count(snapshot.stripe.subscriptions.other)} />
                                    <Metric label="Active · positive paid invoice" value={count(snapshot.stripe.subscriptions.activePositivePaidInvoice)}
                                        note="Latest invoice marked paid with a positive amount; not proof of a new cash receipt" />
                                    <Metric label="Monthly list-price indicator" value={eur(snapshot.stripe.subscriptions.monthlyListValueMinor)}
                                        note={`${count(snapshot.stripe.subscriptions.monthlyListValueIncluded)} included / ${count(snapshot.stripe.subscriptions.monthlyListValueExcluded)} excluded active subscriptions`} />
                                </div>
                                <p className="text-xs leading-relaxed text-zinc-400">
                                    Snapshot of current stored subscriptions, matched against Stripe customer and subscription IDs.
                                    Matched: {count(snapshot.stripe.subscriptions.matchedReferences)}; unmatched: {count(snapshot.stripe.subscriptions.unmatchedReferences)};
                                    missing customer link: {count(snapshot.stripe.missingCustomerReferenceCount)}.
                                    The monthly indicator is not official MRR: it covers only simple monthly EUR list prices with a positive latest paid invoice,
                                    without reconciling discounts, credits or tax.
                                </p>
                            </>
                        ) : (
                            <p className="rounded-xl border border-white/10 bg-[#101512] p-4 text-sm text-zinc-400">
                                — Live subscription figures are not available.
                            </p>
                        )}
                    </section>
                    <section className="space-y-4">
                        <h2 className="text-xl font-semibold">TuneReach entitlement records</h2>
                        <p className="text-sm text-zinc-400">Database snapshot, not confirmation of payment or a complete subscription history.</p>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Metric label="Artist records" value={count(snapshot.database.distribution.reduce((total, row) => total + row.count, 0))} />
                            <Metric label="Marked to cancel at period end" value={count(snapshot.database.pendingCancellation)} />
                        </div>
                        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#101512]">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-white/10 text-xs uppercase text-zinc-500">
                                    <tr><th className="px-5 py-3">Plan</th><th className="px-5 py-3">Subscription status</th><th className="px-5 py-3 text-right">Artists</th></tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {snapshot.database.distribution.map(row => (
                                        <tr key={`${row.plan}:${row.status}`}>
                                            <td className="px-5 py-3 text-zinc-200">{row.plan}</td>
                                            <td className="px-5 py-3 text-zinc-400">{row.status}</td>
                                            <td className="px-5 py-3 text-right font-medium">{count(row.count)}</td>
                                        </tr>
                                    ))}
                                    {snapshot.database.distribution.length === 0 && (
                                        <tr><td className="px-5 py-4 text-zinc-400" colSpan={3}>No artist records.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>
                    <section className="space-y-4">
                        <h2 className="text-xl font-semibold">Operating costs</h2>
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                            <Metric label="Estimated agent costs" value={usd(snapshot.agentCosts.estimatedUsd)}
                                note={`${count(snapshot.agentCosts.runs)} agent runs started in the period · USD estimates only`} />
                            <Metric label="Other operating expenses" value="Not connected" note="Hosting, email, tools, advertising and other invoices" />
                            <Metric label="Profit" value="Not calculated" note="Complete expenses and accounting reconciliation are required" />
                        </div>
                    </section>
                </>
            )}
        </main>
    );
}
