"use client";

import { useAuth } from "@clerk/nextjs";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import CommercialContacts from "./CommercialContacts";
import LeadVerification from "./LeadVerification";
import MarketingControl from "./MarketingControl";
import FounderPreparation from "./FounderPreparation";

const API =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100";

const tabs = [
  ["overview", "Agent Overview"],
  ["leads", "Sales & Leads"],
  ["research", "Research candidates"],
  ["tasks", "Agent Tasks"],
  ["followups", "Follow-ups"],
  ["runs", "Reports & Runs"],
  ["marketing", "Marketing & Growth"],
] as const;

type Tab = typeof tabs[number][0];

type Lead = {
  id: string;
  name: string;
  leadType: string;
  priority: string;
  status: string;
  sourceUrl?: string;
  sourceType?: string;
  identityVerified: boolean;
  contactVerified: boolean;
  consentVerified: boolean;
  outreachAllowed: boolean;
  evidence?: unknown;
};

type Task = {
  id: string;
  agent: string;
  taskType: string;
  priority: string;
  status: string;
  runAt: string;
  lead?: { id: string; name: string; status: string };
};

type Run = {
  id: string;
  agent: string;
  status: string;
  startedAt: string;
  completedAt: string | null;
  apiRequests: number;
  candidatesFound: number;
  report?: unknown;
  candidatesVerified: number;
  emailsSent: number;
  estimatedCostUsd: string | number;
};

type Overview = {
  overview: {
    leads: number;
    researchCandidates?: number;
    pendingTasks: number;
    runningTasks: number;
    completedRuns: number;
    verifiedLeads: number;
    outreachAllowed: number;
  };
  waitingReview: number;
  failedTasks: number;
  failedRuns: number;
  latestRun: Run | null;
  totals: {
    apiRequests: number | null;
    emailsSent: number | null;
    estimatedCostUsd: string | number | null;
  };
};

type Detail = {
  lead: Lead;
  recommendation: { nextAction: string };
};

type Result = {
  ok: boolean;
  error?: string;
  leads?: Lead[];
  tasks?: Task[];
  runs?: Run[];
  total?: number;
} & Partial<Overview>;

const panel =
  "rounded-2xl border border-white/10 bg-[#141b17] p-5";

const field =
  "w-full rounded-lg border border-white/10 bg-[#090d0b] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500";

const button =
  "rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-200 hover:bg-white/5 disabled:opacity-40";

const primary =
  "rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-black hover:bg-emerald-300 disabled:opacity-40";

const transitions: Record<string, string[]> = {
  PENDING_REVIEW: ["CONTACTED", "DO_NOT_CONTACT"],
  VERIFIED: ["CONTACTED", "DO_NOT_CONTACT"],
  READY_FOR_OUTREACH: ["CONTACTED", "DO_NOT_CONTACT"],
  CONTACTED: [
    "FOLLOW_UP_SENT", "FOLLOW_UP_DUE", "REPLIED",
    "NOT_INTERESTED", "DO_NOT_CONTACT"
  ],
  FOLLOW_UP_DUE: [
    "FOLLOW_UP_SENT", "REPLIED",
    "NOT_INTERESTED", "DO_NOT_CONTACT"
  ],
  REPLIED: ["FOLLOW_UP_SENT", "REPLIED", "CONVERTED", "NOT_INTERESTED", "DO_NOT_CONTACT"],
  CONVERTED: ["DO_NOT_CONTACT"],
  NOT_INTERESTED: ["DO_NOT_CONTACT"],
  DO_NOT_CONTACT: [],
};

function isCommercialLead(lead: Lead) {
  return (
    lead.sourceType === "MANUAL" ||
    lead.sourceType === "FIRST_PARTY"
  );
}

function isResearchOnly(lead: Lead) {
  return lead.sourceType === "BRAVE_STORAGE_RIGHTS";
}

function researchMetric(
  report: unknown,
  key: "candidatesRegistered" | "duplicatesSkipped"
): number | string {
  if (
    !report ||
    typeof report !== "object" ||
    Array.isArray(report)
  ) {
    return "-";
  }

  const value = (report as Record<string, unknown>)[key];

  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  ) ? value : "-";
}

function format(value: string) {
  return value.replace(/_/g, " ");
}

function date(value: string) {
  return new Date(value).toLocaleString();
}

function Status({ value }: { value: string }) {
  const color =
    ["COMPLETED", "CONVERTED", "REPLIED"].includes(value)
      ? "border-emerald-500/20 text-emerald-400"
      : ["FAILED", "DO_NOT_CONTACT"].includes(value)
      ? "border-red-500/20 text-red-400"
      : "border-white/10 text-zinc-300";

  return (
    <span className={`inline-block rounded-full border px-2.5 py-1 text-xs ${color}`}>
      {format(value)}
    </span>
  );
}

export default function AgentControlClient() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const router = useRouter();
  const params = useSearchParams();

  const requestedTab = params.get("tab") || "overview";

  const tab: Tab = tabs.some(([key]) => key === requestedTab)
    ? requestedTab as Tab
    : "overview";

  const [data, setData] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [refresh, setRefresh] = useState(0);

  const [detail, setDetail] = useState<Detail | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState("");
  const [leadType, setLeadType] = useState("CURATOR");
  const [sourceUrl, setSourceUrl] = useState("");
  const [relationshipSource, setRelationshipSource] = useState(
    "INDEPENDENT_ONLINE_RESEARCH"
  );
  const [relationshipNote, setRelationshipNote] = useState("");

  const onlineResearch =
    relationshipSource === "INDEPENDENT_ONLINE_RESEARCH";
  const [priority, setPriority] = useState("MEDIUM");
  const [sourceConfirmed, setSourceConfirmed] = useState(false);

  const [artistQualification, setArtistQualification] = useState({
    independent: false,
    activeRelease: false,
    seekingPromotion: false,
    professionalPresence: false,
  });

  const artistScore =
    (artistQualification.independent ? 30 : 0) +
    (artistQualification.activeRelease ? 30 : 0) +
    (artistQualification.seekingPromotion ? 30 : 0) +
    (artistQualification.professionalPresence ? 10 : 0);

  const artistPriority =
    artistScore >= 70 ? "HIGH" :
    artistScore >= 40 ? "MEDIUM" : "LOW";

  const [curatorQualification, setCuratorQualification] = useState({
    activePlaylistCurator: false,
    acceptsSubmissions: false,
    relevantGenres: false,
    professionalPresence: false,
  });

  const curatorScore =
    (curatorQualification.activePlaylistCurator ? 30 : 0) +
    (curatorQualification.acceptsSubmissions ? 30 : 0) +
    (curatorQualification.relevantGenres ? 30 : 0) +
    (curatorQualification.professionalPresence ? 10 : 0);

  const curatorPriority =
    curatorScore >= 70 ? "HIGH" :
    curatorScore >= 40 ? "MEDIUM" : "LOW";

  const [action, setAction] = useState("");
  const [note, setNote] = useState("");
  const [occurredAt, setOccurredAt] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  const request = useCallback(async <T,>(
    path: string,
    options?: RequestInit
  ): Promise<T> => {
    const token = await getToken();

    if (!token) throw new Error("Authentication unavailable.");

    const response = await fetch(`${API}/admin/agents${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
    });

    const json = await response.json().catch(() => null);

    if (!response.ok || !json?.ok) {
      throw new Error(json?.error || `Request failed (${response.status})`);
    }

    return json as T;
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;

    let active = true;

    async function load() {
      setLoading(true);
      setError("");
      setData(null);

      if (tab === "marketing") {
        if (active) setLoading(false);
        return;
      }

      const path =
        tab === "overview" ? "/overview" :
        tab === "leads" || tab === "research"
          ? `/leads?page=${page}&scope=${tab === "research" ? "research" : "commercial"}&q=${encodeURIComponent(search)}`
          : tab === "runs"
          ? `/runs?page=${page}`
          : `/tasks?page=${page}&followups=${tab === "followups"}`;

      try {
        const result = await request<Result>(path);
        if (active) setData(result);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Loading failed.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => { active = false; };
  }, [tab, page, search, refresh, request, isLoaded, isSignedIn]);

  function changeTab(next: Tab) {
    setPage(1);
    setDetail(null);
    setShowForm(false);
    setNotice("");
    setQuery("");
    setSearch("");
    router.push(`/admin/agents?tab=${next}`);
  }

  async function inspectLead(id: string) {
    setBusy(true);
    setError("");
    setDetail(null);
    setAction("");
    setNote("");
    setOccurredAt("");
    setConfirmed(false);

    try {
      const result = await request<Detail>(
        `/leads/${encodeURIComponent(id)}`
      );

      setDetail(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load lead.");
    } finally {
      setBusy(false);
    }
  }

  async function registerLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      busy ||
      !sourceConfirmed ||
      (onlineResearch && !sourceUrl.trim()) ||
      (!onlineResearch && !relationshipNote.trim())
    ) return;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      await request("/leads", {
        method: "POST",
        body: JSON.stringify({
          name,
          leadType,
          sourceUrl: sourceUrl.trim(),
          relationshipSource,
          relationshipNote: relationshipNote.trim(),
          priority: leadType === "ARTIST" ? artistPriority : leadType === "CURATOR" ? curatorPriority : priority,
          sourceConfirmed,
          ...(leadType === "ARTIST" ? { artistQualification } : {}),
          ...(leadType === "CURATOR" ? { curatorQualification } : {})
        }),
      });

      setName("");
      setSourceUrl("");
      setRelationshipSource("INDEPENDENT_ONLINE_RESEARCH");
      setRelationshipNote("");
      setSourceConfirmed(false);
      setArtistQualification({
        independent: false,
        activeRelease: false,
        seekingPromotion: false,
        professionalPresence: false,
      });
      setCuratorQualification({
        activePlaylistCurator: false,
        acceptsSubmissions: false,
        relevantGenres: false,
        professionalPresence: false,
      });
      setShowForm(false);
      setNotice("Lead registration saved. No email was sent.");
      setPage(1);
      setRefresh(value => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  async function refreshVerifiedLead(leadId: string) {
    setRefresh(value => value + 1);

    const updated = await request<Detail>(
      `/leads/${encodeURIComponent(leadId)}`
    );

    setDetail(current =>
      current?.lead.id === leadId
        ? updated
        : current
    );
  }

  async function recordAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      !detail ||
      !isCommercialLead(detail.lead) ||
      !action ||
      !confirmed ||
      busy
    ) return;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const id = encodeURIComponent(detail.lead.id);

      await request(`/leads/${id}/action`, {
        method: "POST",
        body: JSON.stringify({
          action,
          note,
          confirmed,
          occurredAt: occurredAt
            ? new Date(occurredAt).toISOString()
            : undefined,
        }),
      });

      setNotice("Commercial action recorded. No email was sent.");
      setAction("");
      setNote("");
      setOccurredAt("");
      setConfirmed(false);
      setDetail(null);
      setRefresh(value => value + 1);

      const updated = await request<Detail>(`/leads/${id}`);
      setDetail(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  if (!isLoaded) {
    return <main className="p-8 text-zinc-400">Loading authentication...</main>;
  }

  if (!isSignedIn) {
    return <main className="p-8">Sign in required.</main>;
  }

  return (
    <main className="space-y-6 p-5 md:p-8">

      <section>
        <p className="text-xs font-semibold tracking-widest text-emerald-400">
          FOUNDER OPERATIONS
        </p>
        <h1 className="mt-2 text-3xl font-bold">Agent Control Center</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Manage commercial relationships, agent tasks and daily operations.
        </p>
      </section>

      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-emerald-300">
        Automatic commercial outreach is disabled.
        Recording an action does not send an email.
      </div>

      <nav className="flex flex-wrap gap-2">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            disabled={busy}
            onClick={() => changeTab(key)}
            className={tab === key ? primary : button}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === "marketing" ? (
        <MarketingControl />
      ) : (
        <>

      {error && (
        <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {notice && (
        <div role="status" className="rounded-xl border border-emerald-500/20 p-4 text-sm text-emerald-400">
          {notice}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">
          {tabs.find(([key]) => key === tab)?.[1]}
        </h2>

        <div className="flex gap-2">
          {tab === "leads" && (
            <button
              className={primary}
              disabled={busy}
              onClick={() => setShowForm(value => !value)}
            >
              {showForm ? "Close form" : "Register lead"}
            </button>
          )}

          <button
            className={button}
            disabled={busy || loading}
            onClick={() => setRefresh(value => value + 1)}
          >
            Refresh
          </button>
        </div>
      </div>

      {(tab === "leads" || tab === "research") && (
        <form
          className="flex gap-2"
          onSubmit={event => {
            event.preventDefault();
            setPage(1);
            setSearch(query);
          }}
        >
          <input
            className={field}
            placeholder={tab === "research" ? "Search research results" : "Search leads by name"}
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
          <button className={button}>Search</button>
        </form>
      )}

      {tab === "leads" && showForm && (
        <form onSubmit={registerLead} className={`${panel} space-y-4`}>
          <h3 className="font-semibold">Register a business relationship</h3>

          <label className="block text-sm text-zinc-400">
            Name
            <input required maxLength={200} className={field}
              value={name} onChange={e => setName(e.target.value)} />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-zinc-400">
              Lead type
              <select className={field} value={leadType}
                onChange={e => setLeadType(e.target.value)}>
                <option value="CURATOR">Curator</option>
                <option value="ARTIST">Artist</option>
                <option value="PARTNER">Partner</option>
              </select>
            </label>

            {(leadType === "ARTIST" || leadType === "CURATOR") ? (
              <div className="text-sm text-zinc-400">
                Calculated priority
                <div className="mt-2 font-semibold text-emerald-400">
                  {leadType === "ARTIST" ? artistPriority : curatorPriority} - {leadType === "ARTIST" ? artistScore : curatorScore}/100
                </div>
              </div>
            ) : (
              <label className="text-sm text-zinc-400">
                Priority
                <select className={field} value={priority}
                  onChange={e => setPriority(e.target.value)}>
                  <option>HIGH</option>
                  <option>MEDIUM</option>
                  <option>LOW</option>
                </select>
              </label>
            )}
          </div>

          {leadType === "ARTIST" && (
            <section className="space-y-4 rounded-xl border border-emerald-500/20 bg-black/20 p-4">
              <div>
                <p className="text-xs font-semibold tracking-wider text-emerald-400">
                  ARTIST RECRUITER
                </p>
                <h3 className="mt-2 font-semibold">
                  Artist qualification
                </h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Select only criteria supported by information
                  you can substantiate through your recorded relationship or independent research.
                </p>
              </div>

              {([
                ["independent", "Independent artist", 30],
                ["activeRelease", "Active music release", 30],
                ["seekingPromotion", "Seeking music promotion", 30],
                ["professionalPresence", "Professional presence", 10],
              ] as const).map(([key, label, points]) => (
                <label key={key}
                  className="flex items-center gap-3 rounded-lg border border-white/10 p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={artistQualification[key]}
                    onChange={e => {
                      const checked = e.target.checked;
                      setArtistQualification(previous => ({
                        ...previous,
                        [key]: checked,
                      }));
                    }}
                  />
                  <span className="flex-1">{label}</span>
                  <span className="text-emerald-400">
                    +{points}
                  </span>
                </label>
              ))}

              <div className="space-y-2 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-zinc-400">
                    Commercial potential
                  </span>
                  <span className="text-xl font-semibold text-emerald-400">
                    {artistScore}/100
                  </span>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-all"
                    style={{ width: `${artistScore}%` }}
                  />
                </div>

                <p className="text-xs text-zinc-400">
                  Manual review required. Automatic outreach disabled.
                  Unchecked criteria are unconfirmed, not verified negatives.
                </p>
              </div>
            </section>
          )}

          {leadType === "CURATOR" && (
            <section className="space-y-4 rounded-xl border border-emerald-500/20 bg-black/20 p-4">
              <div>
                <p className="text-xs font-semibold tracking-wider text-emerald-400">
                  CURATOR RECRUITER
                </p>
                <h3 className="mt-2 font-semibold">
                  Curator qualification
                </h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Select only criteria supported by information
                  you can substantiate through your recorded relationship or independent research.
                </p>
              </div>

              {([
                ["activePlaylistCurator", "Active playlist curator", 30],
                ["acceptsSubmissions", "Accepts music submissions", 30],
                ["relevantGenres", "Relevant music genres", 30],
                ["professionalPresence", "Professional presence", 10],
              ] as const).map(([key, label, points]) => (
                <label key={key}
                  className="flex items-center gap-3 rounded-lg border border-white/10 p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={curatorQualification[key]}
                    onChange={e => {
                      const checked = e.target.checked;
                      setCuratorQualification(previous => ({
                        ...previous,
                        [key]: checked,
                      }));
                    }}
                  />
                  <span className="flex-1">{label}</span>
                  <span className="text-emerald-400">
                    +{points}
                  </span>
                </label>
              ))}

              <div className="space-y-2 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-zinc-400">
                    Commercial potential
                  </span>
                  <span className="text-xl font-semibold text-emerald-400">
                    {curatorScore}/100
                  </span>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-all"
                    style={{ width: `${curatorScore}%` }}
                  />
                </div>

                <p className="text-xs text-zinc-400">
                  Manual review required. Automatic outreach disabled.
                  Unchecked criteria are unconfirmed, not verified negatives.
                </p>
              </div>
            </section>
          )}

          <section className="space-y-4 rounded-xl border border-emerald-500/20 bg-black/20 p-4">
            <div>
              <p className="text-xs font-semibold tracking-wider text-emerald-400">
                RELATIONSHIP INTELLIGENCE
              </p>
              <h3 className="mt-2 font-semibold">
                Relationship source
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                Record how you know this person or organisation.
              </p>
            </div>

            <label className="block text-sm text-zinc-400">
              How did you establish this relationship?
              <select
                className={field}
                value={relationshipSource}
                onChange={e => {
                  setRelationshipSource(e.target.value);
                  setSourceConfirmed(false);
                }}
              >
                <option value="EXISTING_PERSONAL_RELATIONSHIP">
                  Existing personal relationship
                </option>
                <option value="PREVIOUS_COLLABORATION">
                  Previous collaboration
                </option>
                <option value="DIRECT_BUSINESS_CORRESPONDENCE">
                  Direct business correspondence
                </option>
                <option value="REFERRAL_OR_INTRODUCTION">
                  Referral or introduction
                </option>
                <option value="MUSIC_INDUSTRY_EVENT">
                  Music industry event
                </option>
                <option value="INDEPENDENT_ONLINE_RESEARCH">
                  Independent online research
                </option>
              </select>
            </label>

            <label className="block text-sm text-zinc-400">
              Relationship context {onlineResearch ? "(optional)" : "(required)"}
              <textarea
                required={!onlineResearch}
                maxLength={2000}
                rows={4}
                className={field}
                placeholder="Describe how you know this person and the relevant business context."
                value={relationshipNote}
                onChange={e => setRelationshipNote(e.target.value)}
              />
            </label>

            <label className="block text-sm text-zinc-400">
              Official website or profile URL {onlineResearch ? "(required)" : "(optional)"}
              <input
                required={onlineResearch}
                type="url"
                maxLength={500}
                className={field}
                placeholder="https://..."
                value={sourceUrl}
                onChange={e => setSourceUrl(e.target.value)}
              />
            </label>

            <p className="text-xs text-zinc-400">
              A personal relationship or previous collaboration
              does not automatically grant marketing permission.
            </p>
          </section>

          <label className="flex items-start gap-3 text-sm text-zinc-300">
            <input type="checkbox" required checked={sourceConfirmed}
              onChange={e => setSourceConfirmed(e.target.checked)} />
            I confirm that the recorded source and information are accurate,
            that I have a legitimate basis to store them, and that any
            required permissions have been obtained.
          </label>

          <p className="text-xs text-zinc-500">
            Registration does not verify identity, contact ownership
            or consent to receive emails.
          </p>

          <button className={primary} disabled={
            busy ||
            !sourceConfirmed ||
            (onlineResearch && !sourceUrl.trim()) ||
            (!onlineResearch && !relationshipNote.trim())
          }>
            Save lead
          </button>
        </form>
      )}

      {loading && (
        <div className={panel}>Loading management data...</div>
      )}

      {(tab === "overview" || tab === "followups") && (
        <FounderPreparation request={request} refresh={refresh} busy={busy} onReview={inspectLead} />
      )}

      {tab === "research" && (
        <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-300">
          Search-result references only. These are not verified commercial prospects and cannot be used for contact registration or outreach.
        </p>
      )}

      {!loading && data && tab === "overview" && data.overview && (
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[
            [
              "Commercial leads",
              data.overview.researchCandidates === undefined
                ? "-"
                : data.overview.leads
            ],
            ["Research candidates", data.overview.researchCandidates ?? "-"],
            ["Pending tasks", data.overview.pendingTasks],
            ["Running tasks", data.overview.runningTasks],
            ["Awaiting review", data.waitingReview],
            ["Completed runs", data.overview.completedRuns],
            ["Failed runs", data.failedRuns],
            ["Verified identities", data.overview.verifiedLeads],
            ["Recorded API requests", data.totals?.apiRequests ?? 0],
            ["Recorded API costs", `$${Number(data.totals?.estimatedCostUsd ?? 0).toFixed(2)}`],
          ].map(([label, value]) => (
            <div key={String(label)} className={panel}>
              <p className="text-sm text-zinc-400">{label}</p>
              <p className="mt-3 text-3xl font-semibold text-emerald-400">
                {value ?? "-"}
              </p>
            </div>
          ))}
        </section>
      )}

      {!loading && data && (tab === "leads" || tab === "research") && (
        <section className={`${panel} overflow-x-auto`}>
          {!data.leads?.length ? (
            <p className="text-sm text-zinc-400">No leads found.</p>
          ) : (
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="text-xs text-zinc-500">
                <tr>
                  {[tab === "research" ? "Search result" : "Name", "Type", "Priority", "Status", "Action"].map(label => (
                    <th key={label} className="p-3">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.leads.map(lead => (
                  <tr key={lead.id} className="border-t border-white/10">
                    <td className="p-3 font-semibold">{lead.name}</td>
                    <td className="p-3">{lead.leadType}</td>
                    <td className="p-3">{isResearchOnly(lead) ? "Unverified" : lead.priority}</td>
                    <td className="p-3">
                      <Status value={
                        isResearchOnly(lead)
                          ? "RESEARCH_ONLY"
                          : isCommercialLead(lead)
                            ? lead.status
                            : "RESTRICTED_SOURCE"
                      } />
                    </td>
                    <td className="p-3">
                      <button className={button} disabled={busy}
                        onClick={() => inspectLead(lead.id)}>Review</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {!loading && data && ["tasks", "followups"].includes(tab) && (
        <section className={`${panel} overflow-x-auto`}>
          {!data.tasks?.length ? (
            <p className="text-sm text-zinc-400">No open tasks.</p>
          ) : (
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="text-xs text-zinc-500">
                <tr>
                  {["Lead", "Agent", "Task", "Due", "Status", "Action"].map(label => (
                    <th key={label} className="p-3">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.tasks.map(task => (
                  <tr key={task.id} className="border-t border-white/10">
                    <td className="p-3">{task.lead?.name || "-"}</td>
                    <td className="p-3">{format(task.agent)}</td>
                    <td className="p-3">{format(task.taskType)}</td>
                    <td className="p-3">{date(task.runAt)}</td>
                    <td className="p-3"><Status value={task.status} /></td>
                    <td className="p-3">
                      {task.lead && (
                        <button className={button} disabled={busy}
                          onClick={() => inspectLead(task.lead!.id)}>
                          Review
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {!loading && data && tab === "runs" && (
        <section className={`${panel} overflow-x-auto`}>
          {!data.runs?.length ? (
            <p className="text-sm text-zinc-400">No recorded runs.</p>
          ) : (
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="text-xs text-zinc-500">
                <tr>
                  {["Agent", "Started", "Status", "API requests", "Found", "New", "Duplicates", "Emails", "API cost"].map(label => (
                    <th key={label} className="p-3">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.runs.map(run => (
                  <tr key={run.id} className="border-t border-white/10">
                    <td className="p-3">{format(run.agent)}</td>
                    <td className="p-3">{date(run.startedAt)}</td>
                    <td className="p-3"><Status value={run.status} /></td>
                    <td className="p-3">{run.apiRequests}</td>
                    <td className="p-3">{run.candidatesFound}</td>
                    <td className="p-3">
                      {run.agent === "LEAD_RESEARCHER"
                        ? researchMetric(run.report, "candidatesRegistered")
                        : "-"}
                    </td>
                    <td className="p-3">
                      {run.agent === "LEAD_RESEARCHER"
                        ? researchMetric(run.report, "duplicatesSkipped")
                        : "-"}
                    </td>
                    <td className="p-3">{run.emailsSent}</td>
                    <td className="p-3">${Number(run.estimatedCostUsd).toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-4 text-xs text-zinc-500">
            Recorded agent API expenditure only. Hosting and other
            business expenses are not included.
          </p>
        </section>
      )}

      {!loading && data && tab !== "overview" && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-zinc-500">
            {data.total ?? 0} records | Page {page}
          </span>
          <div className="flex gap-2">
            <button className={button} disabled={page <= 1 || busy}
              onClick={() => setPage(value => value - 1)}>Previous</button>
            <button className={button}
              disabled={page * 50 >= (data.total ?? 0) || busy}
              onClick={() => setPage(value => value + 1)}>Next</button>
          </div>
        </div>
      )}

      {detail && (
        <section className={`${panel} space-y-5`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-emerald-400">LEAD REVIEW</p>
              <h2 className="mt-2 text-2xl font-semibold">{detail.lead.name}</h2>
              <p className="mt-2 text-sm text-zinc-400">
                {detail.lead.leadType} | {isResearchOnly(detail.lead) ? "Unverified search result" : detail.lead.priority}
              </p>
            </div>
            <button className={button} disabled={busy}
              onClick={() => setDetail(null)}>Close</button>
          </div>

          <Status value={
            isResearchOnly(detail.lead)
              ? "RESEARCH_ONLY"
              : isCommercialLead(detail.lead)
                ? detail.lead.status
                : "RESTRICTED_SOURCE"
          } />

          {!isCommercialLead(detail.lead) && (
            <section className="space-y-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
              <p className="text-xs font-semibold tracking-wider text-amber-400">
                {isResearchOnly(detail.lead)
                  ? "RESEARCH ONLY"
                  : "RESTRICTED SOURCE"}
              </p>

              <h3 className="font-semibold text-white">
                Commercial actions unavailable
              </h3>

              <p className="text-sm leading-relaxed text-zinc-300">
                This record cannot be used for commercial verification,
                contact registration or outreach.
              </p>

              <p className="text-sm leading-relaxed text-zinc-400">
                Any separate business relationship must be supported by
                genuinely independent, permitted information.
                Do not copy or reclassify restricted research data
                into a commercial lead.
              </p>
            </section>
          )}

          {detail.lead.sourceUrl && (
            <p className="break-all text-sm text-zinc-400">
              Source: {detail.lead.sourceUrl}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["Identity verified", detail.lead.identityVerified],
              ["Contact verified", detail.lead.contactVerified],
              ["Consent verified", detail.lead.consentVerified],
              ["Outreach allowed", detail.lead.outreachAllowed],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-lg border border-white/10 p-3 text-sm">
                {label}: {value ? "Yes" : "No"}
              </div>
            ))}
          </div>

          {detail.lead.leadType === "ARTIST" && (() => {
            const evidence = detail.lead.evidence;

            const qualification =
              evidence &&
              typeof evidence === "object" &&
              !Array.isArray(evidence)
                ? (evidence as Record<string, unknown>).artistQualification
                : null;

            if (
              !qualification ||
              typeof qualification !== "object" ||
              Array.isArray(qualification)
            ) {
              return (
                <section className="rounded-xl border border-white/10 bg-black/20 p-4">
                  <p className="text-xs font-semibold text-emerald-400">
                    ARTIST QUALIFICATION
                  </p>
                  <p className="mt-2 text-sm text-zinc-400">
                    No qualification recorded for this artist yet.
                  </p>
                </section>
              );
            }

            const q = qualification as Record<string, unknown>;

            const score =
              typeof q.score === "number" &&
              Number.isFinite(q.score)
                ? Math.max(0, Math.min(100, q.score))
                : 0;

            const criteria =
              q.criteria &&
              typeof q.criteria === "object" &&
              !Array.isArray(q.criteria)
                ? q.criteria as Record<string, unknown>
                : {};

            const assessedAt =
              typeof q.assessedAt === "string"
                ? new Date(q.assessedAt)
                : null;

            return (
              <section className="space-y-4 rounded-xl border border-emerald-500/20 bg-black/20 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-emerald-400">
                      ARTIST RECRUITER
                    </p>
                    <h3 className="mt-2 font-semibold">
                      Artist qualification
                    </h3>
                    <p className="mt-1 text-xs text-zinc-400">
                      Recorded manual assessment
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-2xl font-semibold text-emerald-400">
                      {score}/100
                    </p>
                    <p className="text-xs text-zinc-400">
                      {score >= 70 ? "HIGH" : score >= 40 ? "MEDIUM" : "LOW"} PRIORITY
                    </p>
                  </div>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-emerald-400"
                    style={{ width: `${score}%` }}
                  />
                </div>

                <div className="space-y-2">
                  {([
                    ["independent", "Independent artist", 30],
                    ["activeRelease", "Active music release", 30],
                    ["seekingPromotion", "Seeking music promotion", 30],
                    ["professionalPresence", "Professional presence", 10],
                  ] as const).map(([key, label, points]) => (
                    <div key={key}
                      className="flex items-center justify-between gap-3 rounded-lg border border-white/10 p-3 text-sm">
                      <span>{label}</span>
                      <span className={
                        criteria[key] === true
                          ? "text-emerald-400"
                          : "text-zinc-500"
                      }>
                        {criteria[key] === true
                          ? `+${points} pts`
                          : "Unconfirmed"}
                      </span>
                    </div>
                  ))}
                </div>

                {assessedAt &&
                  Number.isFinite(assessedAt.getTime()) && (
                    <p className="text-xs text-zinc-500">
                      Assessed: {assessedAt.toLocaleDateString()}
                    </p>
                  )}

                <p className="border-t border-white/10 pt-3 text-xs text-zinc-400">
                  Commercial qualification does not verify identity,
                  contact ownership or permission to send emails.
                </p>
              </section>
            );
          })()}

          {detail.lead.leadType === "CURATOR" && (() => {
            const evidence = detail.lead.evidence;

            const qualification =
              evidence &&
              typeof evidence === "object" &&
              !Array.isArray(evidence)
                ? (evidence as Record<string, unknown>).curatorQualification
                : null;

            if (
              !qualification ||
              typeof qualification !== "object" ||
              Array.isArray(qualification)
            ) {
              return (
                <section className="rounded-xl border border-white/10 bg-black/20 p-4">
                  <p className="text-xs font-semibold text-emerald-400">
                    CURATOR QUALIFICATION
                  </p>
                  <p className="mt-2 text-sm text-zinc-400">
                    No qualification recorded for this curator yet.
                  </p>
                </section>
              );
            }

            const q = qualification as Record<string, unknown>;

            const score =
              typeof q.score === "number" &&
              Number.isFinite(q.score)
                ? Math.max(0, Math.min(100, q.score))
                : 0;

            const criteria =
              q.criteria &&
              typeof q.criteria === "object" &&
              !Array.isArray(q.criteria)
                ? q.criteria as Record<string, unknown>
                : {};

            const assessedAt =
              typeof q.assessedAt === "string"
                ? new Date(q.assessedAt)
                : null;

            return (
              <section className="space-y-4 rounded-xl border border-emerald-500/20 bg-black/20 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-emerald-400">
                      CURATOR RECRUITER
                    </p>
                    <h3 className="mt-2 font-semibold">
                      Curator qualification
                    </h3>
                    <p className="mt-1 text-xs text-zinc-400">
                      Recorded manual assessment
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-2xl font-semibold text-emerald-400">
                      {score}/100
                    </p>
                    <p className="text-xs text-zinc-400">
                      {score >= 70 ? "HIGH" : score >= 40 ? "MEDIUM" : "LOW"} PRIORITY
                    </p>
                  </div>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-emerald-400"
                    style={{ width: `${score}%` }}
                  />
                </div>

                <div className="space-y-2">
                  {([
                    ["activePlaylistCurator", "Active playlist curator", 30],
                    ["acceptsSubmissions", "Accepts music submissions", 30],
                    ["relevantGenres", "Relevant music genres", 30],
                    ["professionalPresence", "Professional presence", 10],
                  ] as const).map(([key, label, points]) => (
                    <div key={key}
                      className="flex items-center justify-between gap-3 rounded-lg border border-white/10 p-3 text-sm">
                      <span>{label}</span>
                      <span className={
                        criteria[key] === true
                          ? "text-emerald-400"
                          : "text-zinc-500"
                      }>
                        {criteria[key] === true
                          ? `+${points} pts`
                          : "Unconfirmed"}
                      </span>
                    </div>
                  ))}
                </div>

                {assessedAt &&
                  Number.isFinite(assessedAt.getTime()) && (
                    <p className="text-xs text-zinc-500">
                      Assessed: {assessedAt.toLocaleDateString()}
                    </p>
                  )}

                <p className="border-t border-white/10 pt-3 text-xs text-zinc-400">
                  Commercial qualification does not verify identity,
                  contact ownership or permission to send emails.
                </p>
              </section>
            );
          })()}

          <div className="rounded-xl bg-black/20 p-4">
            <p className="text-xs text-zinc-500">AGENT RECOMMENDATION</p>
            <p className="mt-2 font-semibold text-emerald-400">
              {format(detail.recommendation.nextAction)}
            </p>
          </div>

          {isCommercialLead(detail.lead) && (
            <>
              <CommercialContacts
                key={detail.lead.id}
                leadId={detail.lead.id}
                leadStatus={detail.lead.status}
              />

              <LeadVerification
                key={`verification-${detail.lead.id}`}
                lead={detail.lead}
                onUpdated={() =>
                  refreshVerifiedLead(detail.lead.id)
                }
              />
            </>
          )}

          {detail.lead.evidence != null && (
            <details className="rounded-lg border border-white/10 p-3">
              <summary className="cursor-pointer text-sm">
                Recorded evidence and commercial history
              </summary>
              <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-all text-xs text-zinc-400">
                {JSON.stringify(detail.lead.evidence, null, 2)}
              </pre>
            </details>
          )}

          {isCommercialLead(detail.lead) &&
            (transitions[detail.lead.status] || []).length > 0 && (
            <form onSubmit={recordAction} className="space-y-4 border-t border-white/10 pt-5">
              <h3 className="font-semibold">Record commercial action</h3>

              <select required className={field} value={action}
                onChange={e => {
                  setAction(e.target.value);
                  setConfirmed(false);
                }}>
                <option value="">Select an action</option>
                {(transitions[detail.lead.status] || []).map(value => (
                  <option key={value} value={value}>{value === "FOLLOW_UP_SENT" ? "FOLLOW UP SENT (record only)" : value === "REPLIED" ? "INCOMING REPLY RECEIVED" : format(value)}</option>
                ))}
              </select>

              {action === "FOLLOW_UP_SENT" && (
                <p className="text-sm text-zinc-400">
                  Record a message or conversation that already happened. A new review reminder is set for seven days after the event. No email will be sent.
                </p>
              )}
              <textarea required maxLength={2000} rows={4}
                className={field}
                placeholder="Describe what actually happened..."
                value={note}
                onChange={e => {
                  setNote(e.target.value);
                  setConfirmed(false);
                }} />

              <label className="block text-sm text-zinc-400">
                Event date (optional, defaults to now)
                <input type="datetime-local" className={field}
                  value={occurredAt}
                  onChange={e => {
                    setOccurredAt(e.target.value);
                    setConfirmed(false);
                  }} />
              </label>

              <label className="flex items-start gap-3 text-sm text-zinc-300">
                <input type="checkbox" required checked={confirmed}
                  onChange={e => setConfirmed(e.target.checked)} />
                I confirm this is an accurate record of the event.
                No email will be sent.
              </label>

              <button className={primary}
                disabled={busy || !confirmed || !action || !note.trim()}>
                Save commercial action
              </button>
            </form>
          )}
        </section>
      )}

        </>
      )}
    </main>
  );
}
