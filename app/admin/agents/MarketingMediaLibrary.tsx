"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useRef, useState } from "react";

const API = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100"
).replace(/\/$/, "");
const endpoint = API + "/admin/agents/marketing/assets";
const panel = "rounded-2xl border border-white/10 bg-[#141b17] p-5";
const button = "rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-200 hover:bg-white/5 disabled:opacity-40";
const primary = "rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-black disabled:opacity-40";

type AssetSlot = {
  key: string;
  title: string;
  audience: "ARTIST" | "CURATOR";
  contentType: "IMAGE" | "SHORT_VIDEO";
  registered: {
    key: string;
    byteLength: number;
    rightsConfirmedAt: string;
    revokedAt: string | null;
    storageReleasedAt?: string | null;
    releasedBytes?: number | null;
  } | null;
};

type MediaList = {
  ok: boolean;
  assets: AssetSlot[];
  usedBytes: number;
  limitBytes: number;
  fileLimitBytes: number;
  generatedUsedBytes?: number;
  generatedLimitBytes?: number;
  archivedCount?: number;
  releasedBytes?: number;
  cleanupEnabled?: boolean;
};

type SelectedAsset = { key: string; file: File };

function mb(bytes: number) {
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

async function parseResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) {
    throw new Error(data?.error || "Marketing request failed (HTTP " + response.status + ").");
  }
  return data as T;
}

export function MarketingAssetPreview({
  assetKey, contentType, available, onReady
}: {
  assetKey: string;
  contentType: string;
  available: boolean;
  onReady?: (ready: boolean) => void;
}) {
  const { getToken } = useAuth();
  const controller = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      controller.current?.abort();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = null;
    };
  }, []);

  useEffect(() => {
    if (!available) {
      controller.current?.abort();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = null;
      setUrl("");
      setBusy(false);
      onReady?.(false);
    }
  }, [available, onReady]);

  async function loadPreview() {
    if (!available || busy || url) return;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setError("");
    onReady?.(false);

    try {
      const token = await getToken();
      if (!token) throw new Error("Authentication required.");

      const response = await fetch(
        endpoint + "/" + encodeURIComponent(assetKey) + "/preview",
        {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
          signal: abort.signal
        }
      );
      if (!response.ok) await parseResponse(response);

      const expected = contentType === "IMAGE" ? "image/png"
        : contentType === "SHORT_VIDEO" ? "video/mp4" : null;
      const blob = await response.blob();

      if (!expected || blob.type !== expected || blob.size > 10 * 1024 * 1024) {
        throw new Error("Unexpected preview format.");
      }
      if (!abort.signal.aborted) {
        objectUrl.current = URL.createObjectURL(blob);
        setUrl(objectUrl.current);
      }
    } catch (err) {
      if (!abort.signal.aborted) {
        setError(err instanceof Error ? err.message : "Preview failed.");
      }
    } finally {
      if (!abort.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {!available ? (
        <p className="text-sm text-zinc-400">Media not available for review.</p>
      ) : !url ? (
        <button type="button" className={button} disabled={busy} onClick={loadPreview}>
          {busy ? "Loading private preview..." : "View private preview"}
        </button>
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border border-white/10 bg-black/40">
            {contentType === "IMAGE" ? (
              // Authenticated media is displayed using a temporary blob URL.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={assetKey.replace(/-/g, " ")}
                className="mx-auto max-h-[480px] w-auto max-w-full object-contain"
                onLoad={() => onReady?.(true)}
                onError={() => {
                  onReady?.(false);
                  setError("Image could not be displayed.");
                }}
              />
            ) : (
              <video src={url} controls preload="metadata"
                className="mx-auto max-h-[520px] w-full"
                onLoadedMetadata={() => onReady?.(true)}
                onError={() => {
                  onReady?.(false);
                  setError("Video could not be played.");
                }}
              />
            )}
          </div>
          <button type="button" className={button} onClick={() => {
            if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
            objectUrl.current = null;
            setUrl("");
            setError("");
            onReady?.(false);
          }}>Close preview</button>
        </>
      )}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </div>
  );
}

export default function MarketingMediaLibrary({ onUpdated, onBusyChange }: {
  onUpdated: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [data, setData] = useState<MediaList | null>(null);
  const [selected, setSelected] = useState<SelectedAsset[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<string[]>([]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    const abort = new AbortController();

    async function load() {
      setLoading(true);
      setError("");
      try {
        const token = await getToken();
        if (!token) throw new Error("Authentication required.");
        const response = await fetch(endpoint, {
          headers: { Authorization: "Bearer " + token },
          cache: "no-store",
          signal: abort.signal
        });
        const result = await parseResponse<MediaList>(response);
        if (!abort.signal.aborted) setData(result);
      } catch (err) {
        if (!abort.signal.aborted) {
          setData(null);
          setError(err instanceof Error ? err.message : "Loading failed.");
        }
      } finally {
        if (!abort.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => abort.abort();
  }, [getToken, isLoaded, isSignedIn, refresh]);

  function selectFiles(files: FileList | null) {
    if (!data || !files || busy) return;
    const slots = new Map(data.assets.map(asset => [
      asset.key + (asset.contentType === "IMAGE" ? ".png" : ".mp4"), asset
    ] as const));
    const next: SelectedAsset[] = [];
    const seen = new Set<string>();
    const notes: string[] = [];
    for (const file of Array.from(files)) {
      const asset = slots.get(file.name);
      if (!asset) {
        notes.push(file.name + ": not a recognized media filename.");
      } else if (asset.registered) {
        notes.push(file.name + ": already registered or revoked; skipped.");
      } else if (file.size === 0 || file.size > data.fileLimitBytes) {
        notes.push(file.name + ": invalid file size.");
      } else if (!seen.has(asset.key)) {
        seen.add(asset.key);
        next.push({ key: asset.key, file });
      }
    }
    setSelected(next);
    setConfirmed(false);
    setMessages(notes);
    setError("");
  }

  async function upload() {
    if (!data || busy || loading || !confirmed || selected.length === 0) return;
    if (selected.reduce((sum, item) => sum + item.file.size, 0) +
        data.usedBytes > data.limitBytes) {
      setError("Selected files exceed the media storage limit.");
      return;
    }
    setBusy(true);
    onBusyChange(true);
    setError("");
    setMessages([]);
    const failed: SelectedAsset[] = [];
    let completed = 0;
    try {
      for (const item of selected) {
        try {
          const token = await getToken();
          if (!token) throw new Error("Authentication required.");
          const response = await fetch(
            endpoint + "/" + encodeURIComponent(item.key) + "?rightsConfirmed=true",
            {
              method: "POST",
              headers: {
                Authorization: "Bearer " + token,
                "Content-Type": "application/octet-stream"
              },
              body: item.file
            }
          );
          await parseResponse(response);
          completed++;
          setMessages(previous => [...previous, "Registered: " + item.file.name]);
        } catch (err) {
          failed.push(item);
          setMessages(previous => [...previous,
            "Not registered: " + item.file.name + " - " +
            (err instanceof Error ? err.message : "Upload failed")]);
        }
      }
    } finally {
      setSelected(failed);
      setConfirmed(false);
      setBusy(false);
      onBusyChange(false);
      if (inputRef.current) inputRef.current.value = "";
      setRefresh(value => value + 1);
      if (completed) onUpdated();
    }
  }

  async function revoke(asset: AssetSlot) {
    if (busy || !asset.registered || asset.registered.revokedAt) return;
    if (!window.confirm(
      "Revoke usage rights? Previews and existing approvals will be blocked. The bytes remain stored. This cannot be undone in V1."
    )) return;
    setBusy(true);
    onBusyChange(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Authentication required.");
      const response = await fetch(
        endpoint + "/" + encodeURIComponent(asset.key) + "/revoke",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ confirmed: true })
        }
      );
      await parseResponse(response);
      setMessages(previous => [...previous, "Rights revoked: " + asset.title]);
      setRefresh(value => value + 1);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Revocation failed.");
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  if (!isLoaded) return <div className={panel}>Loading access...</div>;
  if (!isSignedIn) return <div className={panel}>Sign in to continue.</div>;

  const selectedBytes = selected.reduce((sum, item) => sum + item.file.size, 0);
  const active = data?.assets.filter(
    asset => asset.registered && !asset.registered.revokedAt && !asset.registered.storageReleasedAt
  ).length ?? 0;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-xl font-semibold">Media Library</h3>
        <button type="button" className={button} disabled={busy || loading}
          onClick={() => setRefresh(value => value + 1)}>Refresh</button>
      </div>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      {loading && <p className="text-sm text-zinc-400">Loading private media...</p>}
      {data && (
        <>
          <div className={panel + " space-y-3"}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold">Private storage</h4>
              <span className="text-sm text-zinc-400">
                {mb(data.usedBytes)} / {mb(data.limitBytes)}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-emerald-400"
                style={{ width: Math.min(100, data.usedBytes / data.limitBytes * 100) + "%" }}
              />
            </div>
            <p className="text-sm text-zinc-400">
              {active} of {data.assets.length} assets available. Maximum {mb(data.fileLimitBytes)} per file.
            </p>
            {data.generatedLimitBytes !== undefined && (
              <div className="space-y-1 text-sm text-zinc-400">
                <p>Generated videos: {mb(data.generatedUsedBytes ?? 0)} / {mb(data.generatedLimitBytes)}</p>
                <p>{data.archivedCount ?? 0} archived · {mb(data.releasedBytes ?? 0)} released</p>
                <p>{data.cleanupEnabled ? "Automatic cleanup enabled" : "Automatic cleanup disabled"} — when space is needed, only generated videos verified as published on both channels for at least 7 days are eligible.</p>
              </div>
            )}
          </div>
          <div className={panel + " space-y-4"}>
            <h4 className="font-semibold">Register marketing media</h4>
            <p className="text-sm text-zinc-400">
              Extract the TuneReach Media Library ZIP, then select the PNG and MP4 files.
              Existing files are skipped. The manifest does not need to be uploaded.
            </p>
            <input ref={inputRef} type="file" multiple accept=".png,.mp4"
              disabled={busy || loading} onChange={event => selectFiles(event.target.files)}
              className="block w-full text-sm text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-400 file:px-4 file:py-2 file:font-semibold file:text-black"
            />
            {selected.length > 0 && (
              <>
                <p className="text-sm text-zinc-300">
                  {selected.length} selected files ({mb(selectedBytes)})
                </p>
                <ul className="max-h-44 space-y-1 overflow-y-auto rounded-lg bg-black/20 p-3 text-xs text-zinc-400">
                  {selected.map(item => <li key={item.key}>{item.file.name}</li>)}
                </ul>
                <label className="flex items-start gap-3 text-sm text-zinc-200">
                  <input type="checkbox" className="mt-1 accent-emerald-400"
                    checked={confirmed} disabled={busy}
                    onChange={event => setConfirmed(event.target.checked)}
                  />
                  <span>
                    I confirm that TuneReach has the necessary usage rights for all selected files,
                    including any music, artwork, imagery and screen content.
                    Registration does not approve publication.
                  </span>
                </label>
                <button type="button" className={primary}
                  disabled={busy || loading || !confirmed || selectedBytes + data.usedBytes > data.limitBytes}
                  onClick={upload}>
                  {busy ? "Registering media..." : "Register " + selected.length + " files"}
                </button>
                {selectedBytes + data.usedBytes > data.limitBytes && (
                  <p className="text-sm text-amber-300">Storage limit exceeded.</p>
                )}
              </>
            )}
            {messages.length > 0 && (
              <div aria-live="polite" className="max-h-52 space-y-1 overflow-y-auto rounded-lg bg-black/20 p-3 text-xs text-zinc-300">
                {messages.map((message, index) => <p key={index}>{message}</p>)}
              </div>
            )}
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            {data.assets.map(asset => {
              const available = !!asset.registered && !asset.registered.revokedAt && !asset.registered.storageReleasedAt;
              const status = asset.registered?.storageReleasedAt ? "MEDIA ARCHIVED" : asset.registered?.revokedAt ? "RIGHTS REVOKED" :
                available ? "READY" : "NOT REGISTERED";
              return (
                <article key={asset.key} className={panel + " space-y-3"}>
                  <div className="flex flex-wrap justify-between gap-2 text-xs">
                    <span className="text-zinc-400">
                      {asset.audience} / {asset.contentType.replace(/_/g, " ")}
                    </span>
                    <span className={available ? "text-emerald-400" : "text-amber-300"}>
                      {status}
                    </span>
                  </div>
                  <h4 className="font-semibold">{asset.title}</h4>
                  <p className="break-all text-xs text-zinc-500">
                    {asset.key}{asset.contentType === "IMAGE" ? ".png" : ".mp4"}
                  </p>
                  {asset.registered && (
                    <p className="text-xs text-zinc-400">{asset.registered.storageReleasedAt ? mb(asset.registered.releasedBytes ?? 0) + " released; history retained" : mb(asset.registered.byteLength)}</p>
                  )}
                  {available && (
                    <>
                      <MarketingAssetPreview
                        assetKey={asset.key}
                        contentType={asset.contentType}
                        available={available}
                      />
                      <button type="button" className={button} disabled={busy}
                        onClick={() => revoke(asset)}>Revoke usage rights</button>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}