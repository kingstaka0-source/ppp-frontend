"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback, useEffect, useState } from "react";
import MarketingMediaLibrary, { MarketingAssetPreview } from "./MarketingMediaLibrary";
import MarketingSeoIntelligence from "./MarketingSeoIntelligence";

const API =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100";

const endpoint = "/admin/agents/marketing/drafts";

type MarketingDraft = {
  id: string;
  planDate: string;
  audience: string;
  contentType: string;
  topic: string;
  headline: string;
  caption: string;
  hashtags: string[];
  callToAction: string;
  destinationUrl: string;
  assetKey: string | null;
  articleBody: string | null;
  materialStatus: string;
  status: string;
  revision: number;
  reviewNote: string | null;
};

type SocialPublishing = { available: boolean; reason: string | null; targets: {channel:string;label:string}[] };
type ProviderDiagnostic = {phase:string;failure?:string;uploadId?:string;mediaId?:string;httpStatus?:number;metaCode?:number;metaSubcode?:number;containerStatus?:string};
type SocialPublishJob = { providerDiagnostics?:ProviderDiagnostic|null; id:string; draftId:string; channel:string; status:string; postUrl:string|null; errorCode:string|null };
const socialUnavailable:SocialPublishing = {available:false,reason:"META_CONNECTION_REQUIRED",targets:[]};

type DraftList = {
  ok: boolean;
  drafts: MarketingDraft[];
  total: number;
  pageSize: number;
  socialPublishing?: SocialPublishing;
  socialPublishJobs?: SocialPublishJob[];
};

type DraftResult = {
  ok: boolean;
  draft: MarketingDraft;
};

type Publication = {
  draftId: string;
  slug: string;
  sourceRevision: number;
  publishedAt: string;
  unpublishedAt: string | null;
};

type PublicationList = {
  ok: boolean;
  publications: Publication[];
};

type PublicationResult = {
  ok: boolean;
  publication: Publication;
  revision: number;
};

type PublicationState = "loading" | "ready" | "error";

type RequestFunction = <T>(
  path?: string,
  body?: Record<string, unknown>
) => Promise<T>;

const panel =
  "rounded-2xl border border-white/10 bg-[#141b17] p-5";

const field =
  "w-full rounded-lg border border-white/10 bg-[#090d0b] px-3 py-2.5 text-sm text-white";

const button =
  "rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-200 hover:bg-white/5 disabled:opacity-40";

const primary =
  "rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-black disabled:opacity-40";

function format(value: string) {
  return value.replace(/_/g, " ");
}

function DraftCard({
  draft,
  publication,
  publicationState,
  socialPublishing,
  socialJobs,
  request,
  onUpdated
}: {
  draft: MarketingDraft;
  publication: Publication | undefined;
  publicationState: PublicationState;
  socialPublishing: SocialPublishing;
  socialJobs: SocialPublishJob[];
  request: RequestFunction;
  onUpdated: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [headline, setHeadline] = useState(draft.headline);
  const [caption, setCaption] = useState(draft.caption);
  const [hashtags, setHashtags] = useState(draft.hashtags.join(" "));
  const [articleBody, setArticleBody] = useState(draft.articleBody || "");
  const [note, setNote] = useState("");
  const [mediaReviewed, setMediaReviewed] = useState(false);
  const [recheckUrl, setRecheckUrl] = useState("");

  const locked = socialJobs.length > 0 || draft.materialStatus === "MEDIA_ARCHIVED";
  const canApprove =
    !locked &&
    draft.status === "DRAFT" &&
    draft.materialStatus === "READY" &&
    (
      draft.contentType === "SEO_ARTICLE"
        ? (draft.articleBody?.trim().length || 0) >= 250
        : !!draft.assetKey &&
          ["IMAGE", "SHORT_VIDEO"].includes(draft.contentType) &&
          mediaReviewed
    );

  const isArticle = draft.contentType === "SEO_ARTICLE";
  const isPublished = !!publication && publication.unpublishedAt === null;
  const canPublish =
    isArticle &&
    publicationState === "ready" &&
    !isPublished &&
    draft.status === "APPROVED" &&
    draft.materialStatus === "READY" &&
    (draft.articleBody?.trim().length || 0) >= 250;

  async function changePublication(action: "publish" | "unpublish") {
    if (busy || editing || publicationState !== "ready") return;
    if (action === "publish" ? !canPublish : !isPublished) return;

    const confirmed = window.confirm(
      action === "publish"
        ? "Publish this approved article on the public TuneReach website? It will be accessible to visitors and search engines."
        : "Unpublish this article? It will be removed from the public website and sitemap."
    );
    if (!confirmed) return;

    setBusy(true);
    setError("");

    try {
      await request<PublicationResult>(
        "/" + encodeURIComponent(draft.id) + "/" + action,
        { revision: draft.revision, confirmed: true }
      );
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publication request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (busy) return;
    if (isArticle && draft.status === "APPROVED" && !window.confirm(
      "Saving changes returns this article to draft and withdraws any live version. Continue?"
    )) return;

    setBusy(true);
    setError("");

    try {
      const body: Record<string, unknown> = {
        revision: draft.revision,
        headline,
        caption,
        hashtags: hashtags.split(/[\s,]+/).filter(Boolean)
      };

      if (draft.contentType === "SEO_ARTICLE" && articleBody.trim()) {
        body.articleBody = articleBody;
      }

      if (draft.articleBody && !articleBody.trim()) {
        throw new Error("The existing article cannot be saved empty.");
      }

      await request<DraftResult>(
        `/${encodeURIComponent(draft.id)}/edit`,
        body
      );

      setEditing(false);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }

  async function approveAndPublish() {
    if (busy || editing || locked || isArticle || !canApprove || !socialPublishing.available) return;
    if (!window.confirm("Approve and publish this exact content on " +
        socialPublishing.targets.map(target=>target.label).join(" and ") +
        "? These are public organic posts. No ads will be purchased. Facebook uses the campaign URL. Instagram uses Link in bio for the TuneReach home and For Curators destinations; other destinations retain their campaign URL.")) return;
    setBusy(true);
    setError("");
    try {
      await request(`/${encodeURIComponent(draft.id)}/approve-and-publish`,{
        revision:draft.revision,confirmed:true,publishToFacebook:true,publishToInstagram:true,note
      });
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publication request failed.");
    } finally { setBusy(false); }
  }

  function canRecheck(job: SocialPublishJob) {
    return draft.status === "APPROVED" && draft.contentType === "SHORT_VIDEO" &&
      job.channel === "FACEBOOK" && job.status === "NEEDS_REVIEW" && job.errorCode === "PROVIDER_OUTCOME_UNKNOWN";
  }

  function canRecheckInstagram(job: SocialPublishJob) {
    const d=job.providerDiagnostics;
    return draft.status==="APPROVED" && ["IMAGE","SHORT_VIDEO"].includes(draft.contentType) &&
      job.channel==="INSTAGRAM" && job.status==="NEEDS_REVIEW" && job.errorCode==="PROVIDER_OUTCOME_UNKNOWN" &&
      !!d?.mediaId && /^\d{1,40}$/.test(d.mediaId) && !!d.uploadId && /^\d{1,40}$/.test(d.uploadId) &&
      ["VERIFY_RECEIPT","RECEIPT_VERIFIED"].includes(d.phase);
  }

  async function recheckInstagram(job: SocialPublishJob) {
    if(busy||!canRecheckInstagram(job)||!window.confirm("Verify the existing Instagram publication using this job's saved Meta media ID? No new post will be sent."))return;
    setBusy(true);setError("");
    try {
      await request(`/${encodeURIComponent(draft.id)}/social-jobs/${encodeURIComponent(job.id)}/recheck-instagram`,{revision:draft.revision,confirmed:true});
      onUpdated();
    } catch {
      setError("Instagram publication could not be verified. No changes were made to the publication status; do not repost.");
    } finally {setBusy(false);}
  }

  async function recheckPublication(job: SocialPublishJob) {
    if (busy || !canRecheck(job) || !recheckUrl.trim()) return;
    if (!window.confirm("Confirm that you opened this Facebook Reel and its video matches this approved draft. TuneReach will read the existing publication from Meta and record it only if verified. No new post will be sent.")) return;
    setBusy(true);
    setError("");
    try {
      await request(`/${encodeURIComponent(draft.id)}/social-jobs/${encodeURIComponent(job.id)}/recheck`, {
        revision: draft.revision, postUrl: recheckUrl.trim(), confirmed: true
      });
      setRecheckUrl("");
      onUpdated();
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      const messages: Record<string,string> = {
        INVALID_REEL_RECHECK_INPUT: "Enter the direct Facebook Reel URL, for example https://www.facebook.com/reel/123.",
        REEL_RECHECK_NOT_ELIGIBLE: "This job is no longer eligible. Refresh and check its current status.",
        REEL_RECHECK_ALREADY_RECORDED: "That publication is already recorded. No duplicate record was added.",
        REEL_RECHECK_UNCONFIRMED: "Meta has not confirmed that this Reel is published. Nothing was changed.",
        REEL_RECHECK_MISMATCH: "The Meta evidence does not match the approved job. Nothing was changed.",
        SOCIAL_PUBLISH_DISABLED: "The Meta connection is not enabled. Nothing was changed.",
        REEL_RECHECK_UNAVAILABLE: "Verification is unavailable. Check again later; do not repost."
      };
      setError(messages[code] || "Recheck failed. Refresh before trying again; do not repost.");
    } finally { setBusy(false); }
  }

  async function review(action: "APPROVE" | "REJECT") {
    if (busy || editing || locked) return;
    if (action === "APPROVE" && !canApprove) return;

    if (!window.confirm(
      action === "APPROVE"
        ? "Approve this draft? Nothing will be published automatically."
        : isArticle
          ? "Reject this article? Any published version will be withdrawn."
          : "Reject this marketing draft?"
    )) return;

    setBusy(true);
    setError("");

    try {
      await request<DraftResult>(
        `/${encodeURIComponent(draft.id)}/review`,
        {
          revision: draft.revision,
          action,
          confirmed: true,
          note
        }
      );

      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Review failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`${panel} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs text-zinc-300">
          {[draft.audience, draft.contentType, draft.materialStatus].map(
            value => (
              <span
                key={value}
                className="rounded-full border border-white/10 px-3 py-1"
              >
                {format(value)}
              </span>
            )
          )}
        </div>

        <span className="text-sm font-medium text-emerald-400">
          {format(draft.status)}
        </span>
      </div>

      <p className="text-xs text-zinc-500">{draft.planDate}</p>

      {editing ? (
        <div className="space-y-3">
          <label className="block text-sm text-zinc-400">
            Headline
            <input
              className={field}
              maxLength={200}
              value={headline}
              onChange={e => setHeadline(e.target.value)}
            />
          </label>

          <label className="block text-sm text-zinc-400">
            Caption
            <textarea
              className={field}
              rows={4}
              maxLength={2200}
              value={caption}
              onChange={e => setCaption(e.target.value)}
            />
          </label>

          <label className="block text-sm text-zinc-400">
            Hashtags
            <input
              className={field}
              value={hashtags}
              onChange={e => setHashtags(e.target.value)}
            />
          </label>

          {draft.contentType === "SEO_ARTICLE" && (
            <label className="block text-sm text-zinc-400">
              Article
              <textarea
                className={field}
                rows={12}
                maxLength={20000}
                value={articleBody}
                onChange={e => setArticleBody(e.target.value)}
              />
            </label>
          )}

          <div className="flex gap-2">
            <button className={primary} disabled={busy} onClick={save}>
              Save draft
            </button>
            <button
              className={button}
              disabled={busy}
              onClick={() => {
                setHeadline(draft.headline);
                setCaption(draft.caption);
                setHashtags(draft.hashtags.join(" "));
                setArticleBody(draft.articleBody || "");
                setEditing(false);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <h3 className="text-xl font-semibold">{draft.headline}</h3>
          <p className="text-sm text-zinc-400">{draft.topic}</p>

          <p className="whitespace-pre-wrap text-zinc-200">
            {draft.caption}
          </p>

          <p className="break-words text-sm text-emerald-400">
            {draft.hashtags.join(" ")}
          </p>

          {draft.articleBody && (
            <div className="whitespace-pre-wrap rounded-xl bg-black/20 p-4 text-sm">
              {draft.articleBody}
            </div>
          )}

          <p className="text-sm text-zinc-400">
            {draft.callToAction} - {draft.destinationUrl}
          </p>

          {draft.assetKey && draft.materialStatus !== "MEDIA_ARCHIVED" && (
            <MarketingAssetPreview
              assetKey={draft.assetKey}
              contentType={draft.contentType}
              available={draft.materialStatus === "READY"}
              onReady={setMediaReviewed}
            />
          )}

          {draft.materialStatus !== "READY" && (
            <p className="rounded-lg border border-amber-500/20 p-3 text-sm text-amber-300">
              {draft.materialStatus === "MEDIA_ARCHIVED"
                ? "Published media archived. Publication history is retained; the original generated file is no longer stored."
                : draft.contentType === "SEO_ARTICLE"
                ? "The article must be completed before approval."
                : "Media and usage rights must be connected before approval."}
            </p>
          )}

          {isArticle && (
            <div className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold">Website publication</h4>
                {publicationState === "ready" && (
                  <span className={isPublished ? "text-sm font-medium text-emerald-400" : "text-sm text-zinc-400"}>
                    {isPublished ? "Published" : "Not published"}
                  </span>
                )}
              </div>

              {publicationState === "loading" ? (
                <p className="text-sm text-zinc-400">Checking publication status...</p>
              ) : publicationState === "error" ? (
                <p className="text-sm text-amber-300">Publication status unavailable. Refresh to retry.</p>
              ) : (
                <>
                  {isPublished ? (
                    <>
                      <a
                        className="inline-block break-all text-sm text-emerald-400 underline"
                        href={"https://www.tunereach.app/articles/" + encodeURIComponent(publication!.slug)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        View live article
                      </a>
                      <div>
                        <button className={button} disabled={busy} onClick={() => changePublication("unpublish")}>
                          Unpublish
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-zinc-400">
                        {canPublish ? "Approved. Publish separately to make this article public." : "Approve the article before publishing."}
                      </p>
                      <button className={primary} disabled={busy || !canPublish} onClick={() => changePublication("publish")}>
                        Publish article
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          )}

          {draft.reviewNote && (
            <p className="text-sm text-zinc-400">
              Review note: {draft.reviewNote}
            </p>
          )}

          {socialJobs.length > 0 && (
            <div className="space-y-2 rounded-xl border border-white/10 p-3">
              {socialJobs.map(job=>(
                <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>{format(job.channel)}</span>
                  <span className={job.status==="PUBLISHED"?"text-emerald-400":"text-amber-300"}>{format(job.status)}</span>
                  {job.postUrl && job.status==="PUBLISHED" && <a className="text-emerald-400 underline" href={job.postUrl} target="_blank" rel="noopener noreferrer">View post</a>}
                  {job.status==="NEEDS_REVIEW" && <p className="w-full text-xs text-zinc-400">Publication was not confirmed. No automatic retry; review the destination before any further action.</p>}
                  {["PROCESSING","NEEDS_REVIEW"].includes(job.status) && job.providerDiagnostics && (
                    <details className="w-full rounded-lg border border-white/10 p-2 text-xs text-zinc-300">
                      <summary className="cursor-pointer">Meta diagnostics · {format(job.providerDiagnostics.phase)}</summary>
                      <div className="mt-2 space-y-1 break-all">
                        {job.providerDiagnostics.failure && <p>Failure: {job.providerDiagnostics.failure}</p>}
                        {job.providerDiagnostics.httpStatus != null && <p>HTTP status: {job.providerDiagnostics.httpStatus}</p>}
                        {job.providerDiagnostics.metaCode != null && <p>Meta error: {job.providerDiagnostics.metaCode}{job.providerDiagnostics.metaSubcode != null ? ` / ${job.providerDiagnostics.metaSubcode}` : ""}</p>}
                        {job.providerDiagnostics.containerStatus && <p>Container status: {job.providerDiagnostics.containerStatus}</p>}
                        {job.providerDiagnostics.uploadId && <p>Upload / container ID: {job.providerDiagnostics.uploadId}</p>}
                        {job.providerDiagnostics.mediaId && <p>Media ID: {job.providerDiagnostics.mediaId}</p>}
                        <p>These are diagnostic checkpoints, not proof of publication.</p>
                      </div>
                    </details>
                  )}
                  {job.status==="NEEDS_REVIEW" && !job.providerDiagnostics && <p className="w-full text-xs text-zinc-400">No detailed Meta diagnostics were saved for this older job.</p>}
                  {canRecheckInstagram(job) && <div className="w-full flex flex-wrap items-center gap-2">
                    <button type="button" className={button} disabled={busy} onClick={()=>void recheckInstagram(job)}>Recheck Instagram publication</button>
                    <span className="text-xs text-zinc-400">Verifies and records only. Does not publish.</span>
                  </div>}
                  {canRecheck(job) && (
                    <div className="w-full space-y-2 border-t border-white/10 pt-3">
                      <label className="block text-xs text-zinc-300" htmlFor={`reel-recheck-${job.id}`}>
                        Existing Facebook Reel URL
                      </label>
                      <input id={`reel-recheck-${job.id}`} type="url" className={field}
                        placeholder="https://www.facebook.com/reel/..." maxLength={2000}
                        value={recheckUrl} disabled={busy} onChange={e=>setRecheckUrl(e.target.value)} />
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" className={button} disabled={busy || !recheckUrl.trim()}
                          onClick={()=>void recheckPublication(job)}>Recheck publication</button>
                        <span className="text-xs text-zinc-400">Verifies and records only. Does not publish.</span>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <input
            disabled={locked || busy}
            className={field}
            placeholder="Optional review note"
            maxLength={1000}
            value={note}
            onChange={e => setNote(e.target.value)}
          />

          <div className="flex flex-wrap gap-2">
            <button
              className={button}
              disabled={busy || locked}
              onClick={() => {
                setMediaReviewed(false);
                setEditing(true);
              }}
            >
              Edit
            </button>

            <button
              className={primary}
              disabled={busy || !canApprove}
              onClick={() => review("APPROVE")}
            >
              {socialPublishing.available && !isArticle ? "Approve only" : "Approve"}
            </button>

            {!isArticle && draft.status === "DRAFT" && (
              <button className={primary} type="button" disabled={busy || !canApprove || !socialPublishing.available}
                title={!socialPublishing.available ? "Connect and verify both Meta destinations first" : undefined}
                onClick={approveAndPublish}>Approve &amp; Publish</button>
            )}

            <button
              className={button}
              disabled={busy || locked || draft.status === "REJECTED"}
              onClick={() => review("REJECT")}
            >
              Reject
            </button>
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </article>
  );
}

export default function MarketingControl() {
  const { getToken, isLoaded, isSignedIn, userId } = useAuth();

  const [view, setView] = useState<"drafts" | "media" | "seo">("drafts");
  const [mediaBusy, setMediaBusy] = useState(false);
  const [drafts, setDrafts] = useState<MarketingDraft[]>([]);
  const [socialPublishing,setSocialPublishing]=useState<SocialPublishing>(socialUnavailable);
  const [socialPublishJobs,setSocialPublishJobs]=useState<SocialPublishJob[]>([]);
  const [publications, setPublications] = useState<Publication[]>([]);
  const [publicationState, setPublicationState] = useState<PublicationState>("loading");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const request: RequestFunction = useCallback(
    async <T,>(
      path = "",
      body?: Record<string, unknown>
    ): Promise<T> => {
      const token = await getToken();

      if (!token) throw new Error("Authentication required.");

      const response = await fetch(
        API.replace(/\/$/, "") + (path === "/publications"
          ? "/admin/agents/marketing/publications"
          : path === "/seo"
            ? "/admin/agents/marketing/seo"
            : endpoint + path),
        {
          method: body === undefined ? "GET" : "POST",
          cache: "no-store",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          ...(body === undefined
            ? {}
            : { body: JSON.stringify(body) })
        }
      );

      const data = await response.json();

      if (!response.ok || !data.ok) {
        throw new Error(
          data.error === "MARKETING_REVISION_CONFLICT"
            ? "This draft has changed. Refresh before editing."
            : data.error || "Marketing request failed."
        );
      }

      return data as T;
    },
    [getToken]
  );

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;

    let active = true;
    setPublicationState("loading");
    setPublications([]);

    void request<PublicationList>("/publications")
      .then(result => {
        if (!Array.isArray(result.publications)) throw new Error("Invalid publication response.");
        if (active) {
          setPublications(result.publications);
          setPublicationState("ready");
        }
      })
      .catch(() => {
        if (active) setPublicationState("error");
      });

    return () => { active = false; };
  }, [isLoaded, isSignedIn, request, refresh]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;

    let active = true;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const query = new URLSearchParams({ page: String(page) });

        if (status) query.set("status", status);

        const result = await request<DraftList>(`?${query}`);

        if (active) {
          setDrafts(result.drafts);
          setSocialPublishing(result.socialPublishing ?? socialUnavailable);
          setSocialPublishJobs(result.socialPublishJobs ?? []);
          setTotal(result.total);
          setPageSize(result.pageSize);
        }
      } catch (err) {
        if (active) {
          setDrafts([]);
          setSocialPublishing(socialUnavailable);
          setSocialPublishJobs([]);
          setError(err instanceof Error ? err.message : "Loading failed.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => { active = false; };
  }, [isLoaded, isSignedIn, request, status, page, refresh]);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-semibold">Marketing &amp; Growth</h2>

        <button
          className={button}
          onClick={() => setRefresh(value => value + 1)}
        >
          Refresh
        </button>
      </div>

      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-emerald-300">
        {socialPublishing.available
          ? "Founder approval required. Approve & Publish queues organic posts for the connected Facebook and Instagram accounts."
          : "Founder approval required. Approve & Publish is prepared; Meta must be connected and verified before automatic publishing is available."}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button"
          className={view === "drafts" ? primary : button}
          disabled={mediaBusy}
          onClick={() => setView("drafts")}>
          Content drafts
        </button>
        <button type="button"
          className={view === "media" ? primary : button}
          onClick={() => setView("media")}>
          Media Library
        </button>
        <button type="button"
          className={view === "seo" ? primary : button}
          disabled={mediaBusy}
          onClick={() => setView("seo")}>
          SEO Intelligence
        </button>
      </div>
      {view === "seo" ? (
        <MarketingSeoIntelligence
          key={userId ?? "pending"}
          request={request}
          refresh={refresh}
          ready={Boolean(isLoaded && isSignedIn && userId)}
        />
      ) : view === "media" ? (
        <MarketingMediaLibrary
          onUpdated={() => setRefresh(value => value + 1)}
          onBusyChange={setMediaBusy}
        />
      ) : (
        <>
      <div className="flex flex-wrap items-center gap-3">
        <select
          className={`${field} max-w-xs`}
          value={status}
          onChange={e => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All drafts</option>
          <option value="DRAFT">Pending approval</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
        <span className="text-sm text-zinc-400">
          {total} drafts
        </span>
      </div>

      {error ? (
        <div role="alert" className={`${panel} text-red-400`}>{error}</div>
      ) : loading ? (
        <div className={panel}>Loading marketing drafts...</div>
      ) : drafts.length === 0 ? (
        <div className={panel}>
          No marketing drafts found.
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {drafts.map(draft => (
            <DraftCard
              key={`${draft.id}:${draft.revision}`}
              draft={draft}
              publication={publications.find(item => item.draftId === draft.id)}
              publicationState={publicationState}
              socialPublishing={socialPublishing}
              socialJobs={socialPublishJobs.filter(job=>job.draftId===draft.id)}
              request={request}
              onUpdated={() => setRefresh(value => value + 1)}
            />
          ))}
        </div>
      )}

      {!loading && !error && (
        <div className="flex items-center justify-end gap-3">
          <button
            className={button}
            disabled={page <= 1}
            onClick={() => setPage(value => value - 1)}
          >
            Previous
          </button>

          <span className="text-sm text-zinc-400">Page {page}</span>

          <button
            className={button}
            disabled={page * pageSize >= total}
            onClick={() => setPage(value => value + 1)}
          >
            Next
          </button>
        </div>
      )}
        </>
      )}
    </section>
  );
}
