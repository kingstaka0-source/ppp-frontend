"use client";

import { useAuth } from "@clerk/nextjs";
import BusinessEmailWorkspace from "../mailbox/BusinessEmailWorkspace";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

const API =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100";

type Contact = {
  id: string;
  email: string;
  displayName: string | null;
  confirmedAt: string | null;
  active: boolean;
};

const field =
  "w-full rounded-lg border border-white/10 bg-[#090d0b] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500";

const button =
  "rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-200 hover:bg-white/5 disabled:opacity-40";

const primary =
  "rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-black hover:bg-emerald-300 disabled:opacity-40";

export default function CommercialContacts({
  leadId,
  leadStatus,
}: {
  leadId: string;
  leadStatus: string;
}) {
  const { getToken } = useAuth();
  const [composeContact, setComposeContact] = useState<Contact | null>(null);

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);

  const locked = useRef(false);

  const base = `/contacts/${encodeURIComponent(leadId)}`;
  const blocked = leadStatus === "DO_NOT_CONTACT";

  const request = useCallback(async <T,>(
    path: string,
    options?: RequestInit
  ): Promise<T> => {
    const token = await getToken();

    if (!token) {
      throw new Error("Authentication unavailable.");
    }

    const response = await fetch(`${API}/admin/mailbox${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });

    const json = await response.json().catch(() => null);

    if (!response.ok || !json?.ok) {
      throw new Error(
        json?.error || `Request failed (${response.status})`
      );
    }

    return json as T;
  }, [getToken]);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const result = await request<{ contacts: Contact[] }>(base);

        if (active) {
          setContacts(result.contacts);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load contacts."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => { active = false; };
  }, [base, request, refresh]);

  async function saveContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (locked.current || blocked || !confirmed || !email.trim()) return;

    locked.current = true;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await request(base, {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          displayName: displayName.trim() || undefined,
          confirmed: true,
        }),
      });

      setEmail("");
      setDisplayName("");
      setConfirmed(false);
      setShowForm(false);
      setNotice("Contact saved. No email was sent.");
      setRefresh(value => value + 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save contact."
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function deactivate(contact: Contact) {
    if (locked.current || !contact.active) return;

    if (!window.confirm(
      `Deactivate ${contact.email} for automatic inbox recognition?`
    )) return;

    locked.current = true;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await request(
        `${base}/${encodeURIComponent(contact.id)}/deactivate`,
        {
          method: "POST",
          body: JSON.stringify({ confirmed: true }),
        }
      );

      setNotice("Contact deactivated. No email was sent.");
      setRefresh(value => value + 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to deactivate contact."
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-white/10 bg-black/10 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Commercial Contacts</h3>
          <p className="mt-1 text-sm text-zinc-400">
            Manage confirmed business contacts for automatic inbox recognition.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={button}
            disabled={busy || loading}
            onClick={() => setRefresh(value => value + 1)}
          >
            Refresh
          </button>

          {!blocked && (
            <button
              type="button"
              className={primary}
              disabled={busy || loading || !!error}
              onClick={() => {
                setShowForm(value => !value);
                setConfirmed(false);
              }}
            >
              {showForm ? "Close form" : "+ Add contact"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}

      {notice && (
        <p role="status" className="text-sm text-emerald-400">
          {notice}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-zinc-400">Loading contacts...</p>
      ) : (
        <>
          {!error && contacts.length === 0 && (
            <p className="rounded-lg border border-dashed border-white/10 p-4 text-sm text-zinc-400">
              No commercial contacts registered yet.
            </p>
          )}

          {composeContact && (
            <div className="fixed inset-0 z-[100] overflow-y-auto bg-black/80 p-4 backdrop-blur-sm md:p-8">
              <div className="mx-auto max-w-4xl">
                <BusinessEmailWorkspace
                  key={composeContact.id}
                  initialLeadId={leadId}
                  initialRecipient={composeContact.email}
                  onClose={() => setComposeContact(null)}
                />
              </div>
            </div>
          )}

          {contacts.map(contact => (
            <div
              key={contact.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 p-3"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {contact.displayName || "Business contact"}
                </p>
                <p className="break-all text-sm text-zinc-400">
                  {contact.email}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full border px-2.5 py-1 text-xs ${
                  contact.active && contact.confirmedAt
                    ? "border-emerald-500/20 text-emerald-400"
                    : "border-white/10 text-zinc-400"
                }`}>
                  {!contact.active
                    ? "Inactive"
                    : contact.confirmedAt
                    ? "Confirmed"
                    : "Unconfirmed"}
                </span>

                {contact.active &&
                  contact.confirmedAt &&
                  !["DO_NOT_CONTACT", "NOT_INTERESTED"].includes(leadStatus) && (
                    <button
                      type="button"
                      className={primary}
                      disabled={busy || loading}
                      onClick={() => setComposeContact(contact)}
                    >
                      Compose Email
                    </button>
                  )}

                {contact.active && (
                  <button
                    type="button"
                    className={button}
                    disabled={busy || loading}
                    onClick={() => void deactivate(contact)}
                  >
                    Deactivate
                  </button>
                )}
              </div>
            </div>
          ))}
        </>
      )}

      {showForm && !blocked && (
        <form
          onSubmit={saveContact}
          className="space-y-4 rounded-lg border border-white/10 p-4"
        >
          <label className="block text-sm text-zinc-400">
            Business email address
            <input
              required
              type="email"
              maxLength={254}
              className={field}
              value={email}
              disabled={busy}
              onChange={event => {
                setEmail(event.target.value);
                setConfirmed(false);
              }}
            />
          </label>

          <label className="block text-sm text-zinc-400">
            Contact name (optional)
            <input
              maxLength={200}
              className={field}
              value={displayName}
              disabled={busy}
              onChange={event => {
                setDisplayName(event.target.value);
                setConfirmed(false);
              }}
            />
          </label>

          <label className="flex items-start gap-3 text-sm text-zinc-300">
            <input
              type="checkbox"
              required
              checked={confirmed}
              disabled={busy}
              onChange={event => setConfirmed(event.target.checked)}
            />
            I confirm this address belongs to this business relationship,
            was independently obtained and may lawfully be stored.
          </label>

          <button
            className={primary}
            disabled={busy || !confirmed || !email.trim()}
          >
            {busy ? "Saving..." : "Save contact"}
          </button>
        </form>
      )}

      <div className="rounded-lg border border-emerald-500/10 bg-emerald-500/5 p-3 text-xs text-zinc-400">
        Confirmed contacts support automatic inbox recognition.
        Recognition does not prove sender identity or grant outreach consent.
        Automatic email sending remains disabled.
      </div>
    </section>
  );
}