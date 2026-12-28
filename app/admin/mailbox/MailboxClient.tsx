"use client";

import { useAuth } from "@clerk/nextjs";
import BusinessEmailWorkspace, {
  type ReplyReference,
} from "./BusinessEmailWorkspace";
import CommercialReplyPanel, {
  type SenderAddress,
  type SenderRecognition,
} from "./CommercialReplyPanel";
import { useCallback, useEffect, useRef, useState } from "react";

const API =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100";

type MailMessage = {
  recognition?: SenderRecognition;
  uid: number;
  subject: string;
  from: {
    name: string;
    address: string;
  }[];
  date: string | null;
  unread: boolean;
};

type MessageDetail = {
  uidValidity?: string;
  messageId?: string | null;
  replyToAddresses?: SenderAddress[];
  fromAddresses?: SenderAddress[];
  recognition?: SenderRecognition;
  uid: number;
  subject: string;
  from: string;
  to: string;
  date: string | null;
  text: string;
  unread: boolean;
  attachmentCount: number;
  readOnly: boolean;
  automaticSending: boolean;
};

type Inbox = {
  mailbox: string;
  folder: string;
  total: number;
  messages: MailMessage[];
  readOnly: boolean;
  automaticSending: boolean;
};

function Metric({
  label,
  value,
}: {
  label: string;
  value: number | string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#141b17] p-5">
      <p className="text-sm text-zinc-400">{label}</p>
      <p className="mt-3 text-3xl font-semibold text-emerald-400">
        {value}
      </p>
    </div>
  );
}

function formatDate(value: string | null) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function MailboxClient() {
  const { getToken, isLoaded, isSignedIn } = useAuth();

  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState<"compose" | "drafts">("compose");
  const [replyReference, setReplyReference] = useState<ReplyReference | undefined>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const requestId = useRef(0);
  const messageRequestId = useRef(0);

  const [selectedUid, setSelectedUid] = useState<number | null>(null);
  const [selectedMessage, setSelectedMessage] = useState<MessageDetail | null>(null);
  const [messageLoading, setMessageLoading] = useState(false);
  const [messageError, setMessageError] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("drafts") === "1") {
      setWorkspaceTab("drafts");
      setWorkspaceOpen(true);
    }
  }, []);

  const closeMessage = useCallback(() => {
    messageRequestId.current++;
    setSelectedUid(null);
    setSelectedMessage(null);
    setMessageLoading(false);
    setMessageError("");
  }, []);

  const openMessage = useCallback(async (uid: number) => {
    const id = ++messageRequestId.current;

    setSelectedUid(uid);
    setSelectedMessage(null);
    setMessageError("");
    setMessageLoading(true);

    try {
      const token = await getToken();

      if (!token) {
        throw new Error("Authentication unavailable.");
      }

      const response = await fetch(
        `${API}/admin/mailbox/messages/${uid}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
          signal: AbortSignal.timeout(45000),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new Error("Founder access required.");
        }

        if (response.status === 404) {
          throw new Error("Message no longer available.");
        }

        if (response.status === 413) {
          throw new Error("Message exceeds the 5 MB viewing limit.");
        }

        if (response.status === 429) {
          throw new Error("Mailbox is busy. Please try again.");
        }

        throw new Error("Unable to open this message.");
      }

      if (
        data.uid !== uid ||
        typeof data.text !== "string" ||
        typeof data.subject !== "string" ||
        data.readOnly !== true ||
        data.automaticSending !== false
      ) {
        throw new Error("Invalid message response.");
      }

      if (id !== messageRequestId.current) return;

      setSelectedMessage(data);
    } catch (error) {
      if (id !== messageRequestId.current) return;

      setMessageError(
        error instanceof Error
          ? error.message
          : "Unable to open message."
      );
    } finally {
      if (id === messageRequestId.current) {
        setMessageLoading(false);
      }
    }
  }, [getToken]);

  const loadInbox = useCallback(async () => {
    const id = ++requestId.current;

    setLoading(true);
    setError("");

    try {
      const token = await getToken();

      if (!token) {
        throw new Error("Authentication unavailable.");
      }

      const response = await fetch(`${API}/admin/mailbox/inbox`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(45000),
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new Error("Administrator access required.");
        }

        if (data.error === "BUSINESS_MAIL_NOT_CONFIGURED") {
          throw new Error("Business mailbox is not configured yet.");
        }

        if (data.error === "BUSINESS_MAIL_BUSY") {
          throw new Error("Mailbox is busy. Please try again.");
        }

        throw new Error("Unable to connect to the business mailbox.");
      }

      if (
        !Array.isArray(data.messages) ||
        typeof data.total !== "number" ||
        data.readOnly !== true ||
        data.automaticSending !== false
      ) {
        throw new Error("Invalid mailbox response.");
      }

      if (id !== requestId.current) return;

      setInbox(data);
      setLastUpdated(new Date().toISOString());
    } catch (err) {
      if (id !== requestId.current) return;

      setInbox(null);
      setLastUpdated(null);

      setError(
        err instanceof Error
          ? err.message
          : "Mailbox connection failed."
      );
    } finally {
      if (id === requestId.current) {
        setLoading(false);
      }
    }
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) {
      closeMessage();
    }

    return () => {
      messageRequestId.current++;
    };
  }, [isLoaded, isSignedIn, closeMessage]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) {
      requestId.current++;
      setInbox(null);
      setLastUpdated(null);
      setLoading(false);
      return;
    }

    void loadInbox();

    return () => {
      requestId.current++;
    };
  }, [isLoaded, isSignedIn, loadInbox]);

  const unread = inbox?.messages.filter(
    message => message.unread
  ).length;

  const query = search.trim().toLowerCase();

  const messages = (inbox?.messages || []).filter(message => {
    if (unreadOnly && !message.unread) return false;

    const searchable = [
      message.subject,
      ...message.from.map(
        sender => `${sender.name} ${sender.address}`
      ),
    ].join(" ").toLowerCase();

    return !query || searchable.includes(query);
  });

  return (
    <main className="space-y-6 p-5 md:p-8">

      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.2em] text-emerald-400">
            BUSINESS COMMUNICATION
          </p>

          <button
            type="button"
            className="mb-3 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400"
            onClick={() => {
              setReplyReference(undefined);
              setWorkspaceTab("drafts");
              setWorkspaceOpen(true);
            }}
          >
            + Compose / Drafts
          </button>

          {workspaceOpen && (
            <div className="fixed inset-0 z-[100] overflow-y-auto bg-black/80 p-4 backdrop-blur-sm md:p-8">
              <div className="mx-auto max-w-4xl">
                <BusinessEmailWorkspace
                  reply={replyReference}
                  initialTab={replyReference ? "compose" : workspaceTab}
                  onClose={() => {
                    setWorkspaceOpen(false);
                    setReplyReference(undefined);
                  }}
                />
              </div>
            </div>
          )}

          <h1 className="mt-2 text-3xl font-bold md:text-4xl">
            Business Inbox
          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            dimitri@tunereach.app
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
            Manual sending only
          </span>

          <button
            type="button"
            onClick={() => void loadInbox()}
            disabled={loading || !isLoaded || !isSignedIn}
            className="rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-semibold text-black hover:bg-emerald-300 disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh inbox"}
          </button>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <Metric
          label="Total messages"
          value={inbox?.total ?? "-"}
        />
        <Metric
          label="Recent unread"
          value={unread ?? "-"}
        />
        <Metric
          label="Recent messages"
          value={inbox?.messages.length ?? "-"}
        />
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-300">
          {error}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#141b17]">

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 p-5">
          <div>
            <h2 className="text-lg font-semibold">Inbox</h2>

            <p className="mt-1 text-xs text-zinc-500">
              Latest 25 messages from Porkbun
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              aria-label="Search recent messages"
              placeholder="Search sender or subject..."
              value={search}
              onChange={event => setSearch(event.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#090d0b] px-4 py-2.5 text-sm text-white outline-none focus:border-emerald-500 sm:w-64"
            />

            <button
              type="button"
              aria-pressed={unreadOnly}
              onClick={() => setUnreadOnly(value => !value)}
              className={`rounded-xl border px-4 py-2.5 text-sm ${
                unreadOnly
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                  : "border-white/10 text-zinc-300"
              }`}
            >
              Unread only
            </button>
          </div>
        </div>

        {loading && !inbox && (
          <div className="p-10 text-center text-sm text-zinc-400">
            Connecting to your business mailbox...
          </div>
        )}

        {!loading && inbox && messages.length === 0 && (
          <div className="p-10 text-center text-sm text-zinc-400">
            No matching messages.
          </div>
        )}

        {inbox && messages.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="bg-[#101512] text-xs text-zinc-500">
                <tr>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Sender</th>
                  <th className="px-5 py-4">Subject</th>
                  <th className="px-5 py-4">Received</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-white/5">
                {messages.map(message => (
                  <tr
                    key={message.uid}
                    className={message.unread
                      ? "bg-emerald-500/[0.03]"
                      : ""}
                  >
                    <td className="px-5 py-4">
                      <span className={`rounded-full px-2.5 py-1 text-xs ${
                        message.unread
                          ? "bg-emerald-500/10 text-emerald-400"
                          : "bg-white/5 text-zinc-400"
                      }`}>
                        {message.unread ? "Unread" : "Read"}
                      </span>
                    </td>

                    <td className="max-w-[240px] px-5 py-4">
                      {message.from.map((sender, index) => (
                        <div key={index} className="break-all">
                          <p className="font-medium text-zinc-200">
                            {sender.name || sender.address}
                          </p>

                          {sender.name && (
                            <p className="mt-1 text-xs text-zinc-500">
                              {sender.address}
                            </p>
                          )}
                        </div>
                      ))}
                    </td>

                    <td className={`max-w-[420px] break-words px-5 py-4 ${
                      message.unread
                        ? "font-semibold text-white"
                        : "text-zinc-400"
                    }`}>
                      <button
                        type="button"
                        onClick={() => void openMessage(message.uid)}
                        disabled={loading || messageLoading}
                        className="text-left transition hover:text-emerald-400 hover:underline disabled:opacity-50"
                      >
                        {message.subject}
                      </button>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-xs text-zinc-400">
                      {formatDate(message.date)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-white/10 px-5 py-4 text-xs text-zinc-500">
          {lastUpdated
            ? `Last refreshed: ${formatDate(lastUpdated)}`
            : "Mailbox not refreshed yet"}
        </div>

      </section>

      {selectedUid !== null && isSignedIn && (
        <section
          role="dialog"
          aria-label="Email message"
          className="fixed inset-0 z-50 flex justify-end bg-black/70"
        >
          <div className="flex h-full w-full max-w-3xl flex-col border-l border-white/10 bg-[#101512] shadow-2xl">

            <header className="flex items-center justify-between gap-4 border-b border-white/10 p-5">
              <div>
                <p className="text-xs font-semibold tracking-widest text-emerald-400">
                  BUSINESS INBOX
                </p>
                <h2 className="mt-1 text-lg font-semibold">
                  Email message
                </h2>
              </div>

              <button
                type="button"
                onClick={closeMessage}
                className="rounded-xl border border-white/10 px-4 py-2 text-sm text-zinc-300 hover:bg-white/5"
              >
                Close
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-5 md:p-8">

              {messageLoading && (
                <p className="text-sm text-zinc-400">
                  Opening message...
                </p>
              )}

              {messageError && (
                <div role="alert" className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-300">
                  {messageError}

                  <button
                    type="button"
                    onClick={() => void openMessage(selectedUid)}
                    className="mt-3 block text-emerald-400 hover:underline"
                  >
                    Try again
                  </button>
                </div>
              )}

              {selectedMessage && (
                <article className="space-y-6">

                  <h2 className="break-words text-2xl font-bold">
                    {selectedMessage.subject}
                  </h2>

                  <div className="space-y-2 rounded-xl border border-white/10 bg-[#141b17] p-4 text-sm">
                    <p className="break-all">
                      <span className="text-zinc-500">From: </span>
                      {selectedMessage.from}
                    </p>

                    <p className="break-all">
                      <span className="text-zinc-500">To: </span>
                      {selectedMessage.to}
                    </p>

                    <p>
                      <span className="text-zinc-500">Date: </span>
                      {formatDate(selectedMessage.date)}
                    </p>
                  </div>

                  <div className="whitespace-pre-wrap break-words rounded-xl border border-white/10 bg-[#141b17] p-5 text-sm leading-7 text-zinc-200">
                    {selectedMessage.text}
                  </div>

                  {selectedMessage.uidValidity &&
                    selectedMessage.messageId &&
                    (
                      selectedMessage.replyToAddresses?.length
                        ? selectedMessage.replyToAddresses.length === 1
                        : selectedMessage.fromAddresses?.length === 1
                    ) && (
                      <button
                        type="button"
                        className="rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400"
                        onClick={() => {
                          const addresses =
                            selectedMessage.replyToAddresses?.length
                              ? selectedMessage.replyToAddresses
                              : selectedMessage.fromAddresses || [];

                          setReplyReference({
                            uid: selectedMessage.uid,
                            uidValidity: selectedMessage.uidValidity!,
                            subject: /^re:/i.test(selectedMessage.subject)
                              ? selectedMessage.subject
                              : `Re: ${selectedMessage.subject}`,
                            recipient: addresses[0].address,
                            leadId: selectedMessage.recognition?.lead?.id,
                          });

                          closeMessage();
                          setWorkspaceOpen(true);
                        }}
                      >
                        Reply to email
                      </button>
                    )}

                  <CommercialReplyPanel
                    key={selectedMessage.uid}
                    sender={selectedMessage.from}
                    senderAddresses={selectedMessage.fromAddresses}
                    recognition={selectedMessage.recognition}
                    receivedDate={selectedMessage.date}
                  />

                  {selectedMessage.attachmentCount > 0 && (
                    <div className="rounded-xl border border-white/10 p-4 text-sm text-zinc-400">
                      Attachments: {selectedMessage.attachmentCount}.
                      Attachment downloads are not enabled.
                    </div>
                  )}

                </article>
              )}

            </div>

            <footer className="border-t border-white/10 p-4 text-xs text-zinc-500">
              Secure plain-text viewer. Incoming messages remain read-only.
              External images and automatic sending are disabled.
            </footer>

          </div>
        </section>
      )}

      <section className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-zinc-400">
        <p className="font-semibold text-emerald-400">
          Secure business communication
        </p>

        <p className="mt-2">
          Incoming messages are retrieved directly from Porkbun.
          Outgoing drafts and send records are stored in TuneReach.
          Automatic commercial sending is disabled.
        </p>

        <p className="mt-2 text-xs text-zinc-500">
          Attachment downloads and sending email replies
          are not available in this version.
        </p>
      </section>

    </main>
  );
}