"use client";

import { useAuth } from "@clerk/nextjs";
import { useState } from "react";

const API =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100";

type Lead = {
  id: string;
  name: string;
  leadType: string;
  status: string;
  priority: string;
};

export type SenderAddress = {
  name: string;
  address: string;
};

export type SenderRecognition = {
  status: string;
  lead: Lead | null;
  nextAction: string;
  identityVerified: boolean;
  consentVerified: boolean;
  outreachAllowed: boolean;
  requiresFounderReview: boolean;
};

export default function CommercialReplyPanel({
  sender,
  senderAddresses = [],
  recognition,
  receivedDate,
}: {
  sender: string;
  senderAddresses?: SenderAddress[];
  recognition?: SenderRecognition;
  receivedDate?: string | null;
}) {
  const { getToken } = useAuth();

  const [query, setQuery] = useState("");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [selected, setSelected] = useState<Lead | null>(recognition?.lead ?? null);
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [searched, setSearched] = useState(false);
  const [saved, setSaved] = useState(false);
  const [contactConfirmed, setContactConfirmed] = useState(false);
  const [rememberedLeadId, setRememberedLeadId] = useState("");
  const senderAddress =
    senderAddresses.length === 1
      ? senderAddresses[0].address.trim()
      : "";

  async function request(path: string, options?: RequestInit) {
    const token = await getToken();

    if (!token) throw new Error("Authentication unavailable.");

    const response = await fetch(`${API}/admin/agents${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });

    const data = await response.json();

    if (!response.ok || !data.ok) {
      throw new Error(data.error || "Commercial request failed.");
    }

    return data;
  }

  async function rememberContact() {
    if (
      busy ||
      !selected ||
      !senderAddress ||
      !contactConfirmed ||
      selected.status === "DO_NOT_CONTACT"
    ) return;

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const token = await getToken();

      if (!token) {
        throw new Error("Authentication unavailable.");
      }

      const response = await fetch(
        `${API}/admin/mailbox/contacts/${encodeURIComponent(selected.id)}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: senderAddress,
            displayName: senderAddresses[0]?.name || "",
            confirmed: true,
          }),
          cache: "no-store",
          signal: AbortSignal.timeout(20000),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Contact registration failed.");
      }

      setRememberedLeadId(selected.id);
      setContactConfirmed(false);
      setNotice(
        "Contact remembered. Future messages can be recognized. No outreach permission granted."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to remember contact."
      );
    } finally {
      setBusy(false);
    }
  }

  async function searchLeads() {
    if (busy || saved || !query.trim()) return;

    setBusy(true);
    setError("");
    setNotice("");
    setSelected(null);
    setContactConfirmed(false);
    setConfirmed(false);
    setLeads([]);
    setSearched(false);

    try {
      const data = await request(
        `/leads?page=1&q=${encodeURIComponent(query.trim())}`
      );

      setLeads(data.leads || []);
      setSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setBusy(false);
    }
  }

  async function recordReply() {
    if (
      busy ||
      saved ||
      !selected ||
      !confirmed ||
      !note.trim() ||
      !["CONTACTED", "FOLLOW_UP_DUE", "REPLIED"].includes(selected.status)
    ) return;

    if (selected.status === "REPLIED" && (!receivedDate || !Number.isFinite(Date.parse(receivedDate)))) {
      setError("Message date is unavailable. Record a confirmed reply with its actual date in the relationship review.");
      return;
    }
    setBusy(true);
    setError("");

    try {
      await request(`/leads/${encodeURIComponent(selected.id)}/action`, {
        method: "POST",
        body: JSON.stringify({
          action: "REPLIED",
          note: note.trim(),
          confirmed: true,
          ...(selected.status === "REPLIED" && receivedDate && Number.isFinite(Date.parse(receivedDate)) ? {
            occurredAt: new Date(receivedDate).toISOString()
          } : {}),
        }),
      });

      setSaved(true);
      setConfirmed(false);
      setNotice(
        "Reply recorded. Open follow-up tasks cancelled. No email sent."
      );
      setSelected({ ...selected, status: "REPLIED" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to record reply.");
    } finally {
      setBusy(false);
    }
  }

  const field =
    "w-full rounded-xl border border-white/10 bg-[#090d0b] px-4 py-2.5 text-sm text-white outline-none focus:border-emerald-500";

  const button =
    "rounded-xl border border-white/10 px-4 py-2.5 text-sm hover:bg-white/5 disabled:opacity-40";

  return (
    <section className="space-y-4 rounded-2xl border border-emerald-500/20 bg-[#141b17] p-5">
      <p className="text-xs font-semibold tracking-widest text-emerald-400">
        COMMERCIAL INTELLIGENCE
      </p>

      <h3 className="text-lg font-semibold">
        Record a commercial reply
      </h3>

      <p className="break-all text-xs text-zinc-400">
        Message sender: {sender}
      </p>

      <p className="text-sm text-zinc-400">
        Select an existing business relationship and confirm
        that this message is a genuine reply from that relationship.
      </p>

      {recognition && (
        <div className="space-y-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <p className="text-xs font-semibold tracking-widest text-emerald-400">
            AUTOMATIC RELATIONSHIP RECOGNITION
          </p>

          <p className="text-sm font-semibold">
            {recognition.status.replace(/_/g, " ")}
          </p>

          {recognition.lead && (
            <p className="text-sm text-emerald-300">
              {recognition.lead.name} - {recognition.lead.status}
            </p>
          )}

          {recognition.nextAction === "REVIEW_POSSIBLE_COMMERCIAL_REPLY" && (
            <p className="text-sm text-zinc-300">
              Possible commercial reply. Review the message before confirming.
            </p>
          )}

          <p className="text-xs text-zinc-400">
            Sender matching is not identity verification or outreach consent.
          </p>
        </div>
      )}

      <div className="flex gap-2">
        <input
          className={field}
          placeholder="Search relationship by name..."
          maxLength={200}
          value={query}
          disabled={busy || saved}
          onChange={event => {
            setQuery(event.target.value);
            setSelected(null);
    setContactConfirmed(false);
            setConfirmed(false);
            setLeads([]);
            setSearched(false);
          }}
        />

        <button
          type="button"
          className={button}
          disabled={busy || saved || !query.trim()}
          onClick={() => void searchLeads()}
        >
          Search
        </button>
      </div>

      {searched && leads.length === 0 && (
        <p className="text-sm text-zinc-400">
          No matching commercial relationships.
        </p>
      )}

      {!saved && leads.map(lead => (
        <button
          key={lead.id}
          type="button"
          disabled={busy}
          onClick={() => {
            setSelected(lead);
            setContactConfirmed(false);
            setConfirmed(false);
            setNote("");
          }}
          className={`block w-full rounded-xl border p-3 text-left ${
            selected?.id === lead.id
              ? "border-emerald-500 bg-emerald-500/5"
              : "border-white/10"
          }`}
        >
          <p className="font-semibold">{lead.name}</p>
          <p className="mt-1 text-xs text-zinc-400">
            {lead.leadType} | {lead.priority} | {lead.status}
          </p>
        </button>
      ))}

      {selected && (
        <div className="space-y-3 border-t border-white/10 pt-4">
          <p className="font-semibold text-emerald-400">
            {selected.name} - {selected.status}
          </p>

          {!saved &&
            senderAddress &&
            selected.status !== "DO_NOT_CONTACT" && (
              <div
                key={selected.id}
                className="space-y-3 rounded-xl border border-white/10 bg-[#090d0b] p-4"
              >
                <p className="text-sm font-semibold">
                  Commercial Contact Memory
                </p>

                <p className="break-all text-xs text-zinc-400">
                  {senderAddress}
                </p>

                {rememberedLeadId === selected.id ? (
                  <p className="text-sm text-emerald-400">
                    Contact remembered successfully.
                  </p>
                ) : (
                  <>
                    <label className="flex items-start gap-3 text-xs text-zinc-300">
                      <input
                        type="checkbox"
                        checked={contactConfirmed}
                        disabled={busy}
                        onChange={event =>
                          setContactConfirmed(event.target.checked)
                        }
                      />
                      I independently confirm this address belongs to
                      the selected relationship and may be stored.
                    </label>

                    <button
                      type="button"
                      className={button}
                      disabled={busy || !contactConfirmed}
                      onClick={() => void rememberContact()}
                    >
                      Remember contact
                    </button>
                  </>
                )}
              </div>
          )}

          {!saved && ["CONTACTED", "FOLLOW_UP_DUE", "REPLIED"].includes(selected.status) && (
            <>
              <textarea
                className={field}
                rows={3}
                maxLength={2000}
                disabled={busy}
                placeholder="Briefly describe the actual commercial reply..."
                value={note}
                onChange={event => {
                  setNote(event.target.value);
                  setConfirmed(false);
                }}
              />

              <label className="flex items-start gap-3 text-sm text-zinc-300">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy}
                  onChange={event => setConfirmed(event.target.checked)}
                />
                I confirm the sender belongs to this relationship,
                the message is a genuine commercial reply, and
                this record is accurate.
              </label>

              <button
                type="button"
                disabled={busy || !confirmed || !note.trim()}
                onClick={() => void recordReply()}
                className="rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-40"
              >
                {busy ? "Saving..." : "Record incoming reply"}
              </button>
            </>
          )}

          {!saved && !["CONTACTED", "FOLLOW_UP_DUE", "REPLIED"].includes(selected.status) && (
            <p className="text-sm text-zinc-400">
              A reply cannot be recorded from this relationship status.
            </p>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-300">{error}</p>
      )}

      {notice && (
        <p role="status" className="text-sm text-emerald-400">{notice}</p>
      )}

      <a
        href="/admin/agents?tab=leads"
        className="block text-sm text-emerald-400 hover:underline"
      >
        Open Sales &amp; Leads
      </a>

      <p className="text-xs text-zinc-500">
        Manual confirmation required. No automatic email sending.
        Only your commercial note is recorded.
      </p>
    </section>
  );
}