"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useRef, useState } from "react";

const API =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100";

type Draft = {
  id: string;
  leadId: string | null;
  recipient: string;
  subject: string;
  body: string;
  kind: string;
  status: string;
  updatedAt: string;
  sentAt: string | null;
  agentPrepared?: boolean;
};

type Lead = {
  id: string;
  name: string;
  leadType: string;
  status: string;
};

type Contact = {
  id: string;
  email: string;
  displayName: string | null;
  active: boolean;
  confirmedAt: string | null;
};

export type ReplyReference = {
  uid: number;
  uidValidity: string;
  subject: string;
  recipient: string;
  leadId?: string;
};

type Props = {
  reply?: ReplyReference;
  initialLeadId?: string;
  initialRecipient?: string;
  initialTab?: "compose" | "drafts";
  onClose: () => void;
};

const field =
  "w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white outline-none focus:border-emerald-500/50";

const secondary =
  "rounded-xl border border-white/10 px-4 py-2.5 text-sm text-zinc-300 hover:bg-white/5 disabled:opacity-40";

const primary =
  "rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-40";

export default function BusinessEmailWorkspace({
  reply,
  initialLeadId,
  initialRecipient,
  initialTab = "compose",
  onClose,
}: Props) {
  const { getToken } = useAuth();

  const [tab, setTab] = useState<"compose" | "drafts" | "history">(initialTab);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [recipient, setRecipient] = useState(reply?.recipient || initialRecipient || "");
  const [subject, setSubject] = useState(reply?.subject || "");
  const [body, setBody] = useState("");
  const [leadId, setLeadId] = useState(reply?.leadId || initialLeadId || "");
  const [replyMode, setReplyMode] = useState(Boolean(reply));

  const [leads, setLeads] = useState<Lead[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [leadQuery, setLeadQuery] = useState("");
  const [sendingEnabled, setSendingEnabled] = useState(false);

  const [busy, setBusy] = useState(false);
  const operation = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [review, setReview] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [approvalNote, setApprovalNote] = useState("");

  const request = useCallback(async (
    path: string,
    method = "GET",
    payload?: unknown
  ) => {
    const token = await getToken();

    if (!token) {
      throw new Error("Authentication unavailable.");
    }

    const response = await fetch(`${API}/admin${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(payload !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
      },
      body: payload === undefined
        ? undefined
        : JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(60000),
    });

    const data = await response.json();

    if (!response.ok || data.ok !== true) {
      throw new Error(data.error || "Business email request failed.");
    }

    return data;
  }, [getToken]);

  const loadDrafts = useCallback(async () => {
    const data = await request("/mailbox/drafts");
    setDrafts(data.drafts || []);
  }, [request]);

  useEffect(() => {
    let active = true;

    Promise.all([
      request("/mailbox/drafts"),
      request("/mailbox/sending-status"),
    ]).then(([draftData, statusData]) => {
      if (!active) return;

      setDrafts(draftData.drafts || []);
      setSendingEnabled(statusData.enabled === true);
    }).catch(err => {
      if (active) setError(err.message);
    });

    return () => { active = false; };
  }, [request]);

  useEffect(() => {
    let active = true;

    setContacts([]);

    if (leadId) {
      request(`/mailbox/contacts/${encodeURIComponent(leadId)}`)
        .then(data => {
          if (active) {
            setContacts(
              (data.contacts || []).filter(
                (contact: Contact) =>
                  contact.active && contact.confirmedAt
              )
            );
          }
        })
        .catch(err => {
          if (active) setError(err.message);
        });
    }

    return () => { active = false; };
  }, [leadId, request]);

  async function run(action: () => Promise<void>) {
    if (operation.current) return;

    operation.current = true;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await action();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Business email request failed."
      );
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  function resetReview() {
    setReview(false);
    setConfirmed(false);
    setApprovalNote("");
  }

  function newMessage() {
    setDraft(null);
    setRecipient(initialRecipient || "");
    setSubject("");
    setBody("");
    setLeadId(initialLeadId || "");
    setReplyMode(false);
    resetReview();
    setTab("compose");
    setError("");
    setNotice("");
  }

  function openDraft(item: Draft) {
    setDraft(item);
    setRecipient(item.recipient);
    setSubject(item.subject);
    setBody(item.body);
    setLeadId(item.leadId || "");
    setReplyMode(item.kind === "REPLY");
    resetReview();
    setTab("compose");
  }

  async function searchLeads() {
    await run(async () => {
      const data = await request(
        `/agents/leads?page=1&q=${encodeURIComponent(leadQuery.trim())}`
      );

      setLeads(data.leads || []);
    });
  }

  async function saveDraft(): Promise<Draft> {
    let data;

    if (draft && draft.kind === "REPLY") {
      data = await request(
        `/mailbox/drafts/${draft.id}/reply`,
        "PATCH",
        { body }
      );
    } else if (draft) {
      data = await request(
        `/mailbox/drafts/${draft.id}`,
        "PATCH",
        {
          recipient,
          subject,
          body,
          leadId: leadId || undefined,
        }
      );
    } else if (replyMode && reply) {
      data = await request("/mailbox/drafts/reply", "POST", {
        uid: reply.uid,
        uidValidity: reply.uidValidity,
        body,
        leadId: leadId || undefined,
      });
    } else {
      data = await request("/mailbox/drafts", "POST", {
        recipient,
        subject,
        body,
        leadId: leadId || undefined,
      });
    }

    const saved: Draft = data.draft;

    openDraft(saved);

    setDrafts(previous => [
      saved,
      ...previous.filter(item => item.id !== saved.id),
    ]);

    return saved;
  }

  async function sendDraft() {
    if (!draft || !confirmed || !approvalNote.trim()) return;

    await run(async () => {
      try {
        const data = await request(
          `/mailbox/drafts/${draft.id}/send`,
          "POST",
          {
            confirmed: true,
            expectedUpdatedAt: draft.updatedAt,
            approvalNote: approvalNote.trim(),
          }
        );

        openDraft(data.draft);

        setNotice(
          data.smtpAccepted
            ? "Accepted by SMTP. Delivery is not yet confirmed."
            : "Sending outcome uncertain. Do not resend."
        );
      } catch {
        resetReview();

        try {
          const latest = await request(
            `/mailbox/drafts/${draft.id}`
          );

          openDraft(latest.draft);
        } catch {
          // A failed refresh does not establish delivery status.
        }

        throw new Error(
          "Sending was not confirmed. Refresh the draft status before taking further action. Do not resend automatically."
        );
      }

      await loadDrafts();
    });
  }

  const editable = !draft || draft.status === "DRAFT";
  const locked = busy || review || !editable;
  const valid = Boolean(
    recipient.trim() &&
    subject.trim() &&
    body.trim()
  );

  const visibleDrafts = drafts.filter(item =>
    tab === "drafts"
      ? item.status === "DRAFT"
      : item.status !== "DRAFT"
  );

  return (
    <section className="space-y-5 rounded-2xl border border-white/10 bg-[#101412] p-5 text-white">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-widest text-emerald-400">
            TUNEREACH BUSINESS MAIL
          </p>
          <h2 className="mt-1 text-xl font-bold">
            Commercial Email Workspace
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            dimitri@tunereach.app
          </p>
        </div>

        <button
          type="button"
          className={secondary}
          disabled={busy}
          onClick={onClose}
        >
          Close
        </button>
      </header>

      <div className="flex flex-wrap gap-2">
        {(["compose", "drafts", "history"] as const).map(item => (
          <button
            key={item}
            type="button"
            disabled={busy || review}
            onClick={() => {
              setTab(item);
              setError("");
              setNotice("");
            }}
            className={`rounded-xl border px-4 py-2 text-sm capitalize ${
              tab === item
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                : "border-white/10 text-zinc-400"
            }`}
          >
            {item === "history" ? "Send history" : item}
          </button>
        ))}

        <button
          type="button"
          className={secondary}
          disabled={busy || review}
          onClick={newMessage}
        >
          + New email
        </button>
      </div>

      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-emerald-300">
        Founder approval required. Automatic sending disabled.
        {!sendingEnabled && " Live SMTP sending is currently disabled."}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {notice && (
        <div role="status" className="rounded-xl border border-emerald-500/20 p-3 text-sm text-emerald-300">
          {notice}
        </div>
      )}

      {tab !== "compose" ? (
        <div className="space-y-3">
          <button
            type="button"
            className={secondary}
            disabled={busy}
            onClick={() => run(loadDrafts)}
          >
            Refresh
          </button>

          {visibleDrafts.length === 0 && (
            <p className="py-8 text-center text-sm text-zinc-500">
              No messages found.
            </p>
          )}

          {visibleDrafts.map(item => (
            <button
              type="button"
              key={item.id}
              disabled={busy}
              onClick={() => openDraft(item)}
              className="block w-full rounded-xl border border-white/10 p-4 text-left hover:bg-white/5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{item.subject}{item.agentPrepared && (
                  <span className="ml-2 text-xs text-emerald-400">Agent prepared</span>
                )}</span>
                <span className="rounded-full bg-white/5 px-3 py-1 text-xs text-zinc-300">
                  {item.status}
                </span>
              </div>

              <p className="mt-2 break-all text-sm text-zinc-400">
                To: {item.recipient}
              </p>

              <p className="mt-1 text-xs text-zinc-500">
                {item.kind} Â· {new Date(item.updatedAt).toLocaleString()}
              </p>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">
              {replyMode ? "Reply to email" : "Compose email"}
            </h3>
            <span className="text-xs text-zinc-400">
              {draft?.status || "UNSAVED"}
            </span>
          </div>

          {draft?.agentPrepared && (
            <p className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-emerald-300">
              Agent-prepared draft. Review the current relationship and latest replies before sending.
              The recipient and relationship are locked; you can edit the subject and message.
            </p>
          )}
          <label className="block space-y-2">
            <span className="text-sm text-zinc-400">To</span>
            <input
              type="email"
              className={field}
              value={recipient}
              disabled={locked || replyMode || Boolean(draft?.agentPrepared)}
              onChange={event => setRecipient(event.target.value)}
              placeholder="Recipient email address"
            />
          </label>

          <div className="space-y-2">
            <p className="text-sm text-zinc-400">
              Commercial relationship
            </p>

            {leadId && (
              <p className="break-all text-xs text-emerald-400">
                Linked: {leads.find(item => item.id === leadId)?.name || leadId}
              </p>
            )}

            {!locked && !(replyMode && draft) && !draft?.agentPrepared && (
              <>
                <div className="flex gap-2">
                  <input
                    className={field}
                    value={leadQuery}
                    onChange={event => setLeadQuery(event.target.value)}
                    placeholder="Search artist, curator or partner"
                  />

                  <button
                    type="button"
                    className={secondary}
                    disabled={busy}
                    onClick={searchLeads}
                  >
                    Search
                  </button>
                </div>

                <select
                  className={field}
                  value={leadId}
                  onChange={event => setLeadId(event.target.value)}
                >
                  <option value="">No relationship selected</option>

                  {leadId && !leads.some(item => item.id === leadId) && (
                    <option value={leadId}>Current relationship</option>
                  )}

                  {leads.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name} Â· {item.leadType} Â· {item.status}
                    </option>
                  ))}
                </select>
              </>
            )}

            {!replyMode && !locked && !draft?.agentPrepared && contacts.length > 0 && (
              <select
                className={field}
                value={
                  contacts.some(item => item.email === recipient)
                    ? recipient
                    : ""
                }
                onChange={event => setRecipient(event.target.value)}
              >
                <option value="">Choose confirmed contact</option>
                {contacts.map(item => (
                  <option key={item.id} value={item.email}>
                    {item.displayName || item.email} â€” {item.email}
                  </option>
                ))}
              </select>
            )}
          </div>

          <label className="block space-y-2">
            <span className="text-sm text-zinc-400">Subject</span>
            <input
              className={field}
              value={subject}
              maxLength={200}
              disabled={locked || replyMode}
              onChange={event => setSubject(event.target.value)}
            />
          </label>

          <label className="block space-y-2">
            <span className="text-sm text-zinc-400">Message</span>
            <textarea
              className={`${field} min-h-[240px] resize-y`}
              value={body}
              maxLength={20000}
              disabled={locked}
              onChange={event => setBody(event.target.value)}
              placeholder="Write your business email..."
            />
          </label>

          {draft && ["UNKNOWN", "SENDING"].includes(draft.status) && (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-300">
              Sending status requires manual reconciliation.
              Do not resend this message.
            </div>
          )}

          {draft?.status === "SENT" && (
            <p className="text-sm text-emerald-400">
              Accepted by SMTP. Recipient delivery is not confirmed.
            </p>
          )}

          {review && draft && (
            <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
              <h3 className="font-semibold">Final founder approval</h3>

              <p className="break-all text-sm text-zinc-300">
                Recipient: {draft.recipient}
              </p>

              <p className="text-sm text-zinc-300">
                Subject: {draft.subject}
              </p>

              <div className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-black/30 p-3 text-sm text-zinc-300">
                {draft.body}
              </div>

              <textarea
                className={field}
                value={approvalNote}
                disabled={busy}
                maxLength={2000}
                onChange={event => setApprovalNote(event.target.value)}
                placeholder="Record the legitimate contact basis and reason for sending."
              />

              <label className="flex items-start gap-3 text-sm text-zinc-300">
                <input
                  type="checkbox"
                  className="mt-1 accent-emerald-500"
                  checked={confirmed}
                  disabled={busy}
                  onChange={event => setConfirmed(event.target.checked)}
                />
                I have reviewed this exact recipient and message,
                confirmed the contact basis, and authorize one manual send.
              </label>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className={secondary}
                  disabled={busy}
                  onClick={resetReview}
                >
                  Cancel review
                </button>

                <button
                  type="button"
                  className={primary}
                  disabled={
                    busy ||
                    !sendingEnabled ||
                    !confirmed ||
                    !approvalNote.trim()
                  }
                  onClick={sendDraft}
                >
                  Confirm & Send
                </button>
              </div>
            </div>
          )}

          {!review && editable && (
            <div className="flex flex-wrap justify-end gap-2">
              {draft && (
                <button
                  type="button"
                  className={secondary}
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm(draft.agentPrepared
                      ? "Dismiss this agent-prepared draft? It will not be recreated for this contact cycle."
                      : "Delete this unsent draft?")) return;

                    run(async () => {
                      await request(
                        `/mailbox/drafts/${draft.id}`,
                        "DELETE",
                        { confirmed: true }
                      );

                      setDrafts(previous =>
                        previous.filter(item => item.id !== draft.id)
                      );

                      newMessage();
                      setTab("drafts");
                      setNotice(draft.agentPrepared ? "Agent draft dismissed." : "Draft deleted.");
                    });
                  }}
                >
                  {draft.agentPrepared ? "Dismiss draft" : "Delete draft"}
                </button>
              )}

              <button
                type="button"
                className={secondary}
                disabled={busy || !valid}
                onClick={() => run(async () => {
                  await saveDraft();
                  setNotice("Draft saved.");
                })}
              >
                Save Draft
              </button>

              <button
                type="button"
                className={primary}
                disabled={busy || !valid || !leadId || !sendingEnabled}
                onClick={() => run(async () => {
                  await saveDraft();
                  setReview(true);
                })}
              >
                Review & Send
              </button>
            </div>
          )}
        </div>
      )}

      <footer className="border-t border-white/10 pt-3 text-xs text-zinc-500">
        Drafts and outgoing message records are stored in TuneReach.
        Send history is not the complete Porkbun Sent folder.
        No automatic commercial emails are sent.
      </footer>
    </section>
  );
}