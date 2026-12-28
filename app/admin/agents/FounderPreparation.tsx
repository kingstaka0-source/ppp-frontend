"use client";

import { useEffect, useState } from "react";

type Item = {
    leadId: string;
    name: string;
    leadType: string;
    priority: string;
    kind: "INITIAL" | "FOLLOW_UP" | "REVIEW_REPLY" | "QUALIFICATION";
    subject: string | null;
    body: string | null;
    blockers: string[];
    lastContactAt: string | null;
    reviewInInbox?: boolean;
    draftStatus: string;
};

type Preparation = {
    generatedAt: string;
    limit: number;
    items: Item[];
    lastRunAt: string | null;
    lastPreparation?: { status?: string; draftsCreated?: number | null };
};

type Props = {
    request: <T>(path: string, options?: RequestInit) => Promise<T>;
    refresh: number;
    busy: boolean;
    onReview: (id: string) => void;
};

const label: Record<Item["kind"], string> = {
    INITIAL: "Introduction",
    FOLLOW_UP: "Follow-up",
    REVIEW_REPLY: "Review incoming reply",
    QUALIFICATION: "Qualification"
};

const statuses: Record<string, string> = {
    DRAFT_READY: "Draft in Business Inbox",
    PREPARED_PREVIEW: "Prepared suggestion",
    REVIEW_REQUIRED: "Needs review",
    DISMISSED: "Dismissed",
    ALREADY_HANDLED: "Already handled"
};

export default function FounderPreparation({ request, refresh, busy, onReview }: Props) {
    const [data, setData] = useState<Preparation | null>(null);
    const [error, setError] = useState("");
    useEffect(() => {
        let active = true;
        setError("");
        setData(null);
        request<Preparation>("/preparation")
            .then(result => { if (active) setData(result); })
            .catch(() => { if (active) setError("Could not load preparation. Refresh to try again."); });
        return () => { active = false; };
    }, [request, refresh]);

    const items = data?.items || [];
    const ready = items.filter(item => item.draftStatus === "DRAFT_READY").length;
    const proposals = items.filter(item => item.body && ["PREPARED_PREVIEW", "REVIEW_REQUIRED"].includes(item.draftStatus)).length;
    const replies = items.filter(item => item.kind === "REVIEW_REPLY").length;

    return (
        <section className="space-y-4 rounded-2xl border border-emerald-500/20 bg-[#141b17] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-xl font-semibold">Founder review</h2>
                    <p className="mt-1 text-sm text-zinc-400">
                        Prioritized relationship decisions and prepared messages. Nothing is sent automatically.
                    </p>
                </div>
                <a href="/admin/mailbox?drafts=1" className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-black">
                    Open Business Inbox
                </a>
            </div>
            {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
            {!data && !error && <p className="text-sm text-zinc-400">Loading preparation...</p>}
            {data && (
                <>
                    <div className="grid gap-3 sm:grid-cols-3">
                        {[[ready, "Ready drafts"], [proposals, "Message suggestions"], [replies, "Replies to review"]].map(([value, name]) => (
                            <div key={String(name)} className="rounded-xl border border-white/10 bg-black/20 p-3">
                                <p className="text-xs text-zinc-400">{name}</p>
                                <p className="mt-1 text-2xl font-semibold text-emerald-400">{value}</p>
                            </div>
                        ))}
                    </div>
                    <p className="text-xs text-zinc-400">
                        Showing up to {data.limit} current independent relationships.
                        {typeof data.lastPreparation?.status === "string" && <> Last preparation: {data.lastPreparation.status.replace(/_/g, " ").toLowerCase()}.</>}
                        {typeof data.lastPreparation?.draftsCreated === "number" && <> {data.lastPreparation.draftsCreated} new drafts in that run.</>}
                    </p>
                    {items.length === 0 && <p className="text-sm text-zinc-400">No relationships require preparation right now.</p>}
                    <div className="space-y-2">
                        {items.map(item => (
                            <details key={item.leadId} className="rounded-xl border border-white/10 bg-black/20 p-4">
                                <summary className="cursor-pointer space-y-1">
                                    <span className="font-semibold">{item.name}</span>
                                    <span className="ml-2 text-xs text-zinc-400">{label[item.kind]}</span>
                                    <span className="ml-2 text-xs text-emerald-400">{statuses[item.draftStatus] || item.draftStatus}</span>
                                </summary>
                                <div className="mt-3 space-y-3">
                                    {item.lastContactAt && <p className="text-xs text-zinc-400">Last recorded contact: {new Date(item.lastContactAt).toLocaleDateString()}</p>}
                                    {item.blockers.length > 0 && (
                                        <ul className="list-disc space-y-1 pl-5 text-sm text-amber-300">
                                            {item.blockers.map(reason => <li key={reason}>{reason}</li>)}
                                        </ul>
                                    )}
                                    {item.body && item.draftStatus !== "DRAFT_READY" && item.draftStatus !== "DISMISSED" && item.draftStatus !== "ALREADY_HANDLED" && (
                                        <div className="space-y-2 rounded-lg bg-black/30 p-3 text-sm">
                                            <p className="font-medium">{item.subject}</p>
                                            <p className="whitespace-pre-wrap text-zinc-300">{item.body}</p>
                                            <p className="text-xs text-zinc-500">Suggested text only; not a verified contact or permission to send.</p>
                                        </div>
                                    )}
                                    <div className="flex flex-wrap gap-2">
                                        <button type="button" disabled={busy} className="rounded-lg border border-white/10 px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-40" onClick={() => onReview(item.leadId)}>Review relationship</button>
                                        {(item.draftStatus === "DRAFT_READY" || (item.kind === "REVIEW_REPLY" && item.reviewInInbox === true)) && <a className="rounded-lg border border-white/10 px-3 py-2 text-sm text-emerald-400" href={item.kind === "REVIEW_REPLY" ? "/admin/mailbox" : "/admin/mailbox?drafts=1"}>Review in inbox</a>}
                                    </div>
                                </div>
                            </details>
                        ))}
                    </div>
                </>
            )}
        </section>
    );
}
