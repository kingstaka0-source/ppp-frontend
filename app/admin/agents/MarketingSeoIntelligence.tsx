"use client";

import { useEffect, useState } from "react";

type RequestFunction = <T>(path?: string, body?: Record<string, unknown>) => Promise<T>;
type Metrics = { clicks: number; impressions: number; ctr: number | null; position: number | null };
type Totals = Metrics & { hasRows: boolean };
type MetricRow = Metrics & { key: string };
type Priority = { key: string; impressions: number; matchingQueries: number };
type Attempt = {
  weekKey: string; status: string; attempts: number; startedAt: string; completedAt: string | null;
  searchRequests: number; oauthRequests: number; error: string | null;
};
type Snapshot = Attempt & {
  startDate: string; endDate: string; previousStartDate: string; previousEndDate: string;
  data: {
    current: Totals; previous: Totals; queries: MetricRow[]; pages: MetricRow[]; countries: MetricRow[];
    smallSample: boolean; articlePriorities: Priority[]; recommendations: string[]; notes: string[];
  };
};
type HistoricalSnapshot = { weekKey: string; startDate: string; endDate: string; completedAt: string | null; current: Totals | null };
type Overview = {
  ok: boolean; property: string; latest: Snapshot | null; lastAttempt: Attempt | null;
  history: HistoricalSnapshot[]; automaticPublishing: false;
};

const panel = "min-w-0 rounded-2xl border border-white/10 bg-[#141b17] p-5";
const warning = "rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-200";
const cell = "px-3 py-3 text-right tabular-nums whitespace-nowrap";
const nf = new Intl.NumberFormat("en-GB");
const articleTitles: Record<string, string> = {
  "independent-music-promotion": "How to promote your music as an independent artist",
  "effective-playlist-pitch": "How to write a playlist pitch that respects the curator",
  "independent-release-checklist": "A practical music release checklist for independent artists",
  "manage-music-submissions": "How playlist curators can manage music submissions",
  "discover-independent-artists": "How playlist curators can discover more independent artists",
  "playlist-curator-workflow": "Less administration, more listening"
};
const errors: Record<string, string> = {
  SEO_CREDENTIALS_MISSING: "Credentials are not configured on the scheduled job.",
  SEO_CREDENTIALS_MISSING_OR_INVALID: "Scheduled job credentials are missing or invalid.",
  SEO_TOKEN_EXCHANGE_FAILED: "Google authorization could not be refreshed.",
  SEO_TOKEN_SCOPE_INVALID: "The Google token did not have the expected permissions.",
  SEO_PROPERTY_ACCESS_DENIED: "Google denied access to the TuneReach property.",
  SEO_RATE_LIMITED: "Google temporarily limited requests.",
  SEO_GOOGLE_REQUEST_FAILED: "Google Search Console could not be reached.",
  SEO_INVALID_RESPONSE: "Google returned an unexpected response."
};

function finite(value: unknown): value is number { return typeof value === "number" && Number.isFinite(value); }
function isMetrics(value: unknown): value is Metrics {
  if (!value || typeof value !== "object") return false;
  const row = value as Metrics;
  return finite(row.clicks) && row.clicks >= 0 && finite(row.impressions) && row.impressions >= 0 &&
    (row.ctr === null || (finite(row.ctr) && row.ctr >= 0 && row.ctr <= 1)) &&
    (row.position === null || (finite(row.position) && row.position >= 0));
}
function isTotals(value: unknown): value is Totals {
  return isMetrics(value) && typeof (value as Totals).hasRows === "boolean";
}
function isRows(value: unknown): value is MetricRow[] {
  return Array.isArray(value) && value.every(row => isMetrics(row) && typeof (row as MetricRow).key === "string");
}
function isAttempt(value: unknown): value is Attempt {
  if (!value || typeof value !== "object") return false;
  const row = value as Attempt;
  return typeof row.weekKey === "string" && ["RUNNING", "FAILED", "COMPLETED"].includes(row.status) &&
    finite(row.attempts) && finite(row.searchRequests) && finite(row.oauthRequests) && typeof row.startedAt === "string" &&
    (row.completedAt === null || typeof row.completedAt === "string") && (row.error === null || typeof row.error === "string");
}
function parseOverview(value: unknown): Overview {
  if (!value || typeof value !== "object") throw new Error("Invalid response");
  const result = value as Overview;
  if (result.ok !== true || result.property !== "sc-domain:tunereach.app" || result.automaticPublishing !== false ||
    !Array.isArray(result.history) || (result.lastAttempt !== null && !isAttempt(result.lastAttempt))) throw new Error("Invalid response");
  if (result.latest !== null) {
    const snapshot = result.latest;
    if (!isAttempt(snapshot) || !snapshot.data || !isTotals(snapshot.data.current) || !isTotals(snapshot.data.previous) ||
      !isRows(snapshot.data.queries) || !isRows(snapshot.data.pages) || !isRows(snapshot.data.countries) ||
      typeof snapshot.startDate !== "string" || typeof snapshot.endDate !== "string" ||
      typeof snapshot.previousStartDate !== "string" || typeof snapshot.previousEndDate !== "string" ||
      typeof snapshot.data.smallSample !== "boolean" || !Array.isArray(snapshot.data.articlePriorities) ||
      !snapshot.data.articlePriorities.every(item => item && typeof item.key === "string" && finite(item.impressions) && finite(item.matchingQueries)) ||
      !Array.isArray(snapshot.data.recommendations) || !snapshot.data.recommendations.every(item => typeof item === "string") ||
      !Array.isArray(snapshot.data.notes) || !snapshot.data.notes.every(item => typeof item === "string")) throw new Error("Invalid response");
  }
  if (!result.history.every(row => row && typeof row.weekKey === "string" && typeof row.startDate === "string" &&
    typeof row.endDate === "string" && (row.current === null || isTotals(row.current)))) throw new Error("Invalid response");
  return result;
}
function dateLabel(value: string) {
  const date = new Date(value + "T00:00:00Z");
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
function dateTime(value: string | null) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}
function number(value: number | null) { return value === null ? "\u2014" : nf.format(value); }
function percent(value: number | null) { return value === null ? "\u2014" : `${(value * 100).toFixed(2)}%`; }
function position(value: number | null) { return value === null ? "\u2014" : value.toFixed(2); }
function signed(value: number, precision: number) { return `${value > 0 ? "+" : ""}${value.toFixed(precision)}`; }
function totalValue(row: Totals, key: keyof Metrics): number | null { return row.hasRows ? row[key] : null; }

function MetricCard({ label, current, previous, mode }: { label: string; current: number | null; previous: number | null; mode: "count" | "ctr" | "position" }) {
  const format = mode === "ctr" ? percent : mode === "position" ? position : number;
  const delta = current === null || previous === null ? null : current - previous;
  const good = delta !== null && (mode === "position" ? delta < 0 : delta > 0);
  const bad = delta !== null && (mode === "position" ? delta > 0 : delta < 0);
  const difference = delta === null ? "Not comparable" : mode === "ctr" ? `${signed(delta * 100, 2)} pp` : mode === "position" ? `${signed(delta, 2)} positions` : signed(delta, 0);
  const max = Math.max(current ?? 0, previous ?? 0, 1);
  return (
    <div className={panel}>
      <p className="text-sm font-medium text-zinc-400">{label}</p>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-white tabular-nums">{format(current)}</p>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs">
        <span className={good ? "font-semibold text-emerald-300" : bad ? "font-semibold text-amber-300" : "text-zinc-400"}>{difference}</span>
        <span className="text-zinc-400">Previous: {format(previous)}</span>
      </div>
      {mode === "count" && current !== null && previous !== null && (
        <div className="mt-4 space-y-2" aria-hidden="true">
          <div className="h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-emerald-400" style={{ width: `${current / max * 100}%` }} /></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-zinc-500" style={{ width: `${previous / max * 100}%` }} /></div>
        </div>
      )}
    </div>
  );
}

function RowsTable({ title, keyTitle, rows, empty, country = false }: { title: string; keyTitle: string; rows: MetricRow[]; empty: string; country?: boolean }) {
  return (
    <section className={panel}>
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      {!rows.length ? <p className="mt-4 text-sm text-zinc-400">{empty}</p> : (
        <div className="mt-4 max-h-96 overflow-auto rounded-lg border border-white/5">
          <table className="w-full text-sm" aria-label={title}>
            <thead className="sticky top-0 bg-[#141b17] text-xs text-zinc-400">
              <tr><th scope="col" className="px-3 py-3 text-left">{keyTitle}</th><th scope="col" className={cell}>Clicks</th><th scope="col" className={cell}>Impressions</th><th scope="col" className={cell}>CTR</th><th scope="col" className={cell}>Position</th></tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((row, i) => <tr key={`${row.key}:${i}`}>
                <td className="min-w-32 max-w-80 break-all px-3 py-3 text-left text-zinc-200">{country ? row.key.toUpperCase() : row.key}</td>
                <td className={cell}>{number(row.clicks)}</td><td className={cell}>{number(row.impressions)}</td><td className={cell}>{percent(row.ctr)}</td><td className={cell}>{position(row.position)}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function History({ history }: { history: HistoricalSnapshot[] }) {
  return (
    <section className={panel}>
      <h3 className="text-lg font-semibold text-white">Weekly measurement history</h3>
      <p className="mt-2 text-sm text-zinc-400">Up to 26 successful snapshots. Rolling 28-day periods overlap, so their totals must not be added together.</p>
      <div className="mt-4 max-h-96 overflow-auto rounded-lg border border-white/5">
        <table className="w-full text-sm" aria-label="Weekly SEO measurement history">
          <thead className="sticky top-0 bg-[#141b17] text-xs text-zinc-400"><tr><th scope="col" className="px-3 py-3 text-left">Period</th><th scope="col" className={cell}>Clicks</th><th scope="col" className={cell}>Impressions</th><th scope="col" className={cell}>CTR</th><th scope="col" className={cell}>Position</th></tr></thead>
          <tbody className="divide-y divide-white/5">
            {history.map(row => {
              const valid = row.current?.hasRows ? row.current : null;
              return <tr key={row.weekKey}><td className="whitespace-nowrap px-3 py-3 text-zinc-200">{dateLabel(row.startDate)} - {dateLabel(row.endDate)}</td><td className={cell}>{number(valid?.clicks ?? null)}</td><td className={cell}>{number(valid?.impressions ?? null)}</td><td className={cell}>{percent(valid?.ctr ?? null)}</td><td className={cell}>{position(valid?.position ?? null)}</td></tr>;
            })}
          </tbody>
        </table>
      </div>
      {history.length === 0 && <p className="mt-3 text-sm text-zinc-400">No successful measurements yet.</p>}
    </section>
  );
}

export default function MarketingSeoIntelligence({ request, refresh, ready }: { request: RequestFunction; refresh: number; ready: boolean }) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setOverview(null);
    setError("");
    setLoading(true);
    if (!ready) return () => { active = false; };
    void request<unknown>("/seo").then(result => {
      if (active) setOverview(parseOverview(result));
    }).catch(err => {
      if (!active) return;
      setError(err instanceof Error && err.message === "FOUNDER_ACCESS_REQUIRED"
        ? "SEO Intelligence is available only to the founder." : "SEO Intelligence is temporarily unavailable. Use Refresh to try again.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [request, refresh, ready]);

  if (!ready || loading) return <div role="status" className={panel}>Loading SEO Intelligence...</div>;
  if (error || !overview) return <div role="alert" className={`${panel} text-amber-200`}>{error || "SEO Intelligence is unavailable."}</div>;
  const latest = overview.latest;
  const attempt = overview.lastAttempt;
  const data = latest?.data;
  return (
    <section className="space-y-5" aria-label="SEO Intelligence">
      <div className={`${panel} flex flex-wrap items-start justify-between gap-5`}>
        <div>
          <h3 className="text-xl font-semibold text-white">Google Search performance</h3>
          <p className="mt-1 text-sm text-zinc-400">tunereach.app (domain property) · Web search · Weekly, finalized data</p>
          {latest ? <p className="mt-3 text-sm text-zinc-300">{dateLabel(latest.startDate)} - {dateLabel(latest.endDate)} <span className="text-zinc-400">vs. {dateLabel(latest.previousStartDate)} - {dateLabel(latest.previousEndDate)}</span></p> : null}
        </div>
        <div className="text-sm">
          <p className="text-xs text-zinc-400">Last successful measurement</p>
          <p className="mt-1 font-medium text-white">{latest ? dateTime(latest.completedAt) : "Not collected yet"}</p>
          {attempt && <p className="mt-1 text-xs text-zinc-400">Last run: {attempt.status.toLowerCase()} · {attempt.searchRequests} search requests · {attempt.oauthRequests} token requests (week)</p>}
        </div>
      </div>
      {attempt?.status === "FAILED" && <div role="alert" className={warning}>{errors[attempt.error || ""] || "The latest scheduled collection failed."} {latest ? "Showing the last successful measurement." : "No successful measurement is available yet."}</div>}
      {attempt?.status === "RUNNING" && <div role="status" className={warning}>The latest collection has not completed. {latest ? "Showing the last successful measurement." : "Waiting for the first successful result."}</div>}
      {!latest || !data ? (
        <div className={panel}>
          <h3 className="font-semibold text-white">No weekly measurements yet</h3>
          <p className="mt-2 text-sm text-zinc-400">Once the scheduled Google Search Console collector is enabled and completes successfully, performance metrics and content recommendations will appear here. Refresh reloads stored results only; it does not run Google requests.</p>
        </div>
      ) : <>
        {latest.completedAt && Date.now() - Date.parse(latest.completedAt) > 14 * 86400000 && <div className={warning}>The last successful measurement is more than 14 days old. Article recommendations may be stale.</div>}
        {!data.current.hasRows && <div className={warning}>Google returned no totals row for this period. Missing metrics are shown as dashes, not as measured zero traffic.</div>}
        <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
          <MetricCard label="Clicks" current={totalValue(data.current, "clicks")} previous={totalValue(data.previous, "clicks")} mode="count" />
          <MetricCard label="Impressions" current={totalValue(data.current, "impressions")} previous={totalValue(data.previous, "impressions")} mode="count" />
          <MetricCard label="Click-through rate" current={totalValue(data.current, "ctr")} previous={totalValue(data.previous, "ctr")} mode="ctr" />
          <MetricCard label="Average position" current={totalValue(data.current, "position")} previous={totalValue(data.previous, "position")} mode="position" />
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-400"><span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Current period</span><span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-zinc-500" /> Previous period</span><span>Lower search position is better. pp = percentage points.</span></div>
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-semibold text-white">Marketing recommendations</h3><span className="text-sm text-zinc-400">{data.smallSample ? "Limited search data" : "Based on observed search intent"}</span></div>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-zinc-300">{data.recommendations.map((item, i) => <li key={i}>{item}</li>)}</ul>
          {data.articlePriorities.length > 0 && <div className="mt-4 space-y-2"><h4 className="text-sm font-semibold text-white">Suggested guide topics</h4>{data.articlePriorities.map(item => <div key={item.key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-3 text-sm"><span className="text-zinc-100">{articleTitles[item.key] ?? item.key}</span><span className="text-xs text-emerald-300">{nf.format(item.impressions)} matching impressions · {nf.format(item.matchingQueries)} queries</span></div>)}<p className="text-xs text-zinc-400">The agent prioritizes unused guides in the existing library on scheduled article days; publication still requires your approval.</p></div>}
        </section>
        <div className="grid gap-4 2xl:grid-cols-2"><RowsTable title="Search queries" keyTitle="Query" rows={data.queries} empty="No disclosed search queries returned by Google." /><RowsTable title="Public pages" keyTitle="Page" rows={data.pages} empty="No matching public pages returned." /></div>
        <RowsTable title="Search by country" keyTitle="Country code" rows={data.countries} empty="No country rows returned." country />
        <History history={overview.history} />
        <div className="space-y-1 text-xs leading-relaxed text-zinc-400">{data.notes.map((note, i) => <p key={i}>{note}</p>)}</div>
      </>}
    </section>
  );
}
