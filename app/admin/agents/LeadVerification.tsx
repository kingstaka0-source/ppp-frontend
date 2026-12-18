"use client";

import { useAuth } from "@clerk/nextjs";
import { useState } from "react";

const API =
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:3100";

type Lead = {
  id: string;
  sourceType?: string;
  status: string;
  identityVerified: boolean;
  contactVerified: boolean;
  consentVerified: boolean;
  outreachAllowed: boolean;
};

type Props = {
  lead: Lead;
  onUpdated: () => void | Promise<void>;
};

export default function LeadVerification({
  lead,
  onUpdated,
}: Props) {
  const { getToken } = useAuth();

  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [decision, setDecision] =
    useState<"REVOKE" | "REJECT" | null>(null);

  const existingRelationship = ["CONTACTED", "FOLLOW_UP_DUE", "REPLIED"].includes(lead.status);
  const approved =
    (lead.status === "READY_FOR_OUTREACH" || existingRelationship) &&
    lead.identityVerified &&
    lead.contactVerified &&
    lead.consentVerified;

  const allSteps = [
    {
      key: "IDENTITY",
      title: "Identity verification",
      description:
        "Confirm the identity using independently verified evidence.",
      done: lead.identityVerified,
      available: true,
    },
    {
      key: "CONTACT",
      title: "Contact verification",
      description:
        "Confirm that the specific contact belongs to this lead.",
      done: lead.contactVerified,
      available: lead.identityVerified,
    },
    {
      key: "PERMISSION",
      title: "Permission verification",
      description:
        "Document explicit permission, its purpose and permitted contact channel.",
      done: lead.consentVerified,
      available:
        lead.identityVerified && lead.contactVerified,
    },
    {
      key: "FOUNDER_APPROVAL",
      title: "Founder approval",
      description:
        "Review the recorded evidence and approve manual commercial review.",
      done: approved,
      available:
        lead.identityVerified &&
        lead.contactVerified &&
        lead.consentVerified &&
        lead.status === "VERIFIED",
    },
  ];

  // For existing commercial activity, preserve its real relationship status.
  // Three evidence checks are still required; each actual message needs final founder approval.
  const steps = existingRelationship ? allSteps.slice(0, 3) : allSteps;
  const completed = steps.filter(step => step.done).length;

  const editable =
    (lead.sourceType === "MANUAL" ||
      lead.sourceType === "FIRST_PARTY") &&
    (["PENDING_REVIEW", "VERIFIED"].includes(lead.status) || existingRelationship) &&
    !lead.outreachAllowed;

  const currentStep = editable
    ? steps.find(step => !step.done && step.available)
    : undefined;

  const canReject =
    (lead.sourceType === "MANUAL" ||
      lead.sourceType === "FIRST_PARTY") &&
    (["PENDING_REVIEW", "VERIFIED", "READY_FOR_OUTREACH"].includes(lead.status) || existingRelationship) &&
    !lead.outreachAllowed;

  const canRevoke =
    canReject &&
    (
      lead.identityVerified ||
      lead.contactVerified ||
      lead.consentVerified
    );

  function chooseDecision(
    next: "REVOKE" | "REJECT" | null
  ) {
    setDecision(next);
    setNote("");
    setConfirmed(false);
    setError("");
    setNotice("");
  }

  async function submitVerification() {
    if (
      lead.sourceType !== "MANUAL" &&
      lead.sourceType !== "FIRST_PARTY"
    ) {
      setError("Commercial verification is unavailable for this source.");
      return;
    }
    const selectedStep = decision ?? currentStep?.key;

    if (
      (decision === "REVOKE" && !canRevoke) ||
      (decision === "REJECT" && !canReject)
    ) {
      return;
    }
    if (
      !selectedStep ||
      !note.trim() ||
      !confirmed ||
      busy
    ) {
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const token = await getToken();

      if (!token) {
        throw new Error("Authentication required.");
      }

      const response = await fetch(
        `${API}/admin/agents/leads/${encodeURIComponent(lead.id)}/verification`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          cache: "no-store",
          signal: AbortSignal.timeout(35000),
          body: JSON.stringify({
            step: selectedStep,
            note: note.trim(),
            confirmed: true,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || data.ok !== true) {
        throw new Error(
          data.error === "BRAVE_RESEARCH_ONLY"
            ? "This is a research-only record. Commercial verification is unavailable."
            : data.error || "Verification could not be saved."
        );
      }

      setNote("");
      setConfirmed(false);
      setDecision(null);
      setNotice(
        selectedStep === "REVOKE"
          ? "Verification revoked. Contact permission must be reviewed again."
          : selectedStep === "REJECT"
            ? "Lead rejected. Do not contact."
            : "Verification recorded. No email was sent."
      );

      try {
        await onUpdated();
      } catch {
        setNotice(
          "Verification saved. Reopen this lead to refresh its status."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Verification request failed."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-emerald-500/20 bg-black/20 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-emerald-400">
            LEAD VERIFICATION
          </p>
          <h3 className="mt-1 text-lg font-semibold text-white">
            Founder-controlled verification
          </h3>
          <p className="mt-1 text-xs text-zinc-400">
            Manual evidence review and approval.
          </p>
        </div>

        <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-zinc-300">
          {approved
            ? existingRelationship ? "Evidence verified" : "Approved"
            : editable
              ? "Pending review"
              : "Read only"}
        </span>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="text-zinc-400">
            Verification progress
          </span>
          <span className="font-semibold text-emerald-400">
            {completed} / {steps.length}
          </span>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all"
            style={{ width: `${completed / steps.length * 100}%` }}
          />
        </div>
      </div>

      <div className="space-y-3">
        {steps.map(step => {
          const active = currentStep?.key === step.key;

          return (
            <div
              key={step.key}
              className={`rounded-lg border p-3 ${
                active
                  ? "border-emerald-500/30 bg-emerald-500/5"
                  : "border-white/10"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">
                    {step.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    {step.description}
                  </p>
                </div>

                <span
                  className={`shrink-0 rounded-full px-2 py-1 text-xs ${
                    step.done
                      ? "bg-emerald-500/10 text-emerald-400"
                      : active
                        ? "bg-amber-500/10 text-amber-300"
                        : "bg-white/5 text-zinc-500"
                  }`}
                >
                  {step.done
                    ? "Completed"
                    : active
                      ? "Ready"
                      : editable
                        ? "Locked"
                        : "Not recorded"}
                </span>
              </div>

              {active && !decision && (
                <div className="mt-4 space-y-3">
                  <textarea
                    rows={4}
                    maxLength={2000}
                    disabled={busy}
                    value={note}
                    onChange={event => {
                      setNote(event.target.value);
                      setConfirmed(false);
                    }}
                    placeholder="Record the evidence, source and relevant details..."
                    className="w-full rounded-lg border border-white/10 bg-black/40 p-3 text-sm text-white outline-none focus:border-emerald-500/50"
                  />

                  <p className="text-right text-xs text-zinc-500">
                    {note.length} / 2000
                  </p>

                  <label className="flex items-start gap-2 text-xs leading-relaxed text-zinc-300">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      disabled={busy}
                      onChange={event =>
                        setConfirmed(event.target.checked)
                      }
                      className="mt-0.5 accent-emerald-500"
                    />
                    I confirm that the recorded evidence
                    is accurate and supports this decision.
                  </label>

                  <button
                    type="button"
                    disabled={
                      busy ||
                      !confirmed ||
                      !note.trim()
                    }
                    onClick={submitVerification}
                    className="w-full rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {busy
                      ? "Saving..."
                      : step.key === "FOUNDER_APPROVAL"
                        ? "Approve lead"
                        : `Confirm ${step.title.toLowerCase()}`}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {canReject && (
        <div className="space-y-3 rounded-lg border border-white/10 bg-black/20 p-3">
          <div>
            <p className="text-sm font-semibold text-white">
              Founder review decisions
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Revoke existing verification or block this
              lead from further commercial outreach.
            </p>
          </div>

          {!decision && (
            <div className="flex flex-wrap gap-2">
              {canRevoke && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => chooseDecision("REVOKE")}
                  className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 disabled:opacity-40"
                >
                  Revoke verification
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => chooseDecision("REJECT")}
                className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300 disabled:opacity-40"
              >
                Reject lead
              </button>
            </div>
          )}

          {decision && (
            <div className="space-y-3">
              <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-relaxed text-amber-300">
                {decision === "REVOKE"
                  ? "All verification flags will be reset. This lead must be reviewed again."
                  : "This lead will be marked DO_NOT_CONTACT. Verification will be revoked and open tasks cancelled."}
                {" "}Existing audit history will be preserved.
              </p>

              <textarea
                rows={4}
                maxLength={2000}
                disabled={busy}
                value={note}
                onChange={event => {
                  setNote(event.target.value);
                  setConfirmed(false);
                }}
                placeholder="Record the reason for this decision..."
                className="w-full rounded-lg border border-white/10 bg-black/40 p-3 text-sm text-white outline-none focus:border-amber-500/50"
              />

              <label className="flex items-start gap-2 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy}
                  onChange={event =>
                    setConfirmed(event.target.checked)
                  }
                  className="mt-0.5 accent-amber-500"
                />
                I confirm this decision and the recorded reason.
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || !confirmed || !note.trim()}
                  onClick={submitVerification}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-40 ${
                    decision === "REJECT"
                      ? "bg-red-600 text-white"
                      : "bg-amber-500 text-black"
                  }`}
                >
                  {busy
                    ? "Saving..."
                    : decision === "REVOKE"
                      ? "Confirm revocation"
                      : "Confirm rejection"}
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => chooseDecision(null)}
                  className="rounded-lg border border-white/10 px-4 py-2 text-xs text-zinc-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {lead.status === "DO_NOT_CONTACT" && (
        <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs font-semibold text-red-300">
          DO NOT CONTACT — Lead blocked.
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {notice && (
        <p role="status" className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          {notice}
        </p>
      )}

      <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-xs leading-relaxed text-zinc-400">
        <p className="font-semibold text-emerald-400">
          Automatic outreach disabled
        </p>
        <p className="mt-1">
          Verification and founder approval do not send
          emails or grant automatic outreach permission.
          Contact permission must be supported by evidence.
        </p>
      </div>
    </section>
  );
}