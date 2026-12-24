"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState } from "react";
import CampaignAttributionPanel from "./CampaignAttributionPanel";

const API=(process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100").replace(/\/$/,"");
const endpoint=API+"/admin/agents/marketing/social";
const panel="rounded-2xl border border-white/10 bg-[#101512] p-5";
const button="inline-flex items-center justify-center rounded-lg border border-white/15 px-3 py-2 text-sm text-zinc-200 hover:bg-white/5 disabled:opacity-40";
const primary="inline-flex items-center justify-center rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-40";
const field="w-full rounded-lg border border-white/15 bg-[#090d0b] px-3 py-2 text-sm text-white";
const channelLabels={FACEBOOK:"Facebook",INSTAGRAM:"Instagram"} as const;
const channels=["FACEBOOK","INSTAGRAM"] as const;
type Channel=typeof channels[number];
type Publication={id:string;draftId:string;sourceRevision:number;audience:string;contentType:string;headline:string;channel:Channel;
    campaignUrl:string;postUrl:string;publishedAt:string;recordedAt:string;reach:number|null;linkClicks:number|null;metricsRecordedAt:string|null;providerVerifiedAt?:string|null};
type Readiness={ready:true;links:Record<Channel,string>;asset:{key:string;mimeType:string;byteLength:number}}|{ready:false;reason:string};
type Draft={id:string;planDate:string;audience:string;contentType:string;headline:string;caption:string;hashtags:string[];callToAction:string;
    destinationUrl:string;status:string;materialStatus:string;revision:number;approvedAt:string|null;readiness:Readiness;records:Publication[];publishIntent?:boolean};
type Snapshot={ok:true;asOf:string;pageSize:number;page:number;recordPage:number;total:number;recordTotal:number;counts:Record<string,number>;drafts:Draft[];records:Publication[]};
const reasonLabels:Record<string,string>={FOUNDER_APPROVAL_REQUIRED:"Founder approval required",CURRENT_MEDIA_REQUIRED:"Ready, rights-confirmed media required",
    REVIEW_DESTINATION:"Review the public TuneReach destination and plan date",CONTENT_REQUIRED:"Caption, headline or call to action missing",UNSUPPORTED_DRAFT:"Not a supported social draft"};
const errorLabels:Record<string,string>={FOUNDER_ACCESS_REQUIRED:"Founder access required.",SOCIAL_CAMPAIGNS_UNAVAILABLE:"Social campaign data unavailable. Check backend deployment and migration status.",
    SOCIAL_PUBLISH_INTENT_EXISTS:"An automated publication intent exists. Do not manually repost this draft until its status is resolved.",SOCIAL_ALREADY_RECORDED:"This draft/channel or post link is already recorded. Refresh to see the record.",SOCIAL_REVISION_CONFLICT:"The draft revision changed. Refresh and review the current approved content.",
    SOCIAL_DRAFT_NOT_READY:"The current approved media or caption is not ready, or the publication time predates approval.",INVALID_SOCIAL_POST_LINK:"Use a direct Facebook or Instagram post/reel permalink for the selected channel.",
    INVALID_SOCIAL_URL:"Use a valid HTTPS social post URL.",INVALID_SOCIAL_INPUT:"Check the confirmation, link and publication time (not in the future).",
    INVALID_SOCIAL_METRICS:"Enter at least one whole nonnegative metric. Leave unknown values blank.",SOCIAL_METRICS_CONFLICT:"Another metrics snapshot was recorded. Refresh before updating.",
    SOCIAL_CONFLICT_REFRESH:"The record changed. Refresh and try again.",SOCIAL_DRAFT_NOT_FOUND:"Draft no longer found. Refresh the content plan.",SOCIAL_RECORD_NOT_FOUND:"Record no longer found. Refresh the page."};
function errText(e:unknown){const message=e instanceof Error?e.message:"Request failed";return errorLabels[message]??message;}
const PROFILE_BIO_URLS=new Set([
    "https://tunereach.app/?utm_source=instagram&utm_medium=organic_social&utm_campaign=profile_bio",
    "https://tunereach.app/for-curators?utm_source=instagram&utm_medium=organic_social&utm_campaign=profile_bio_curators"
]);
const hasSharedBio=(record:Publication)=>record.channel==="INSTAGRAM"&&PROFILE_BIO_URLS.has(record.campaignUrl);
const count=(n:number|null)=>n===null?"—":new Intl.NumberFormat("en-GB").format(n);
const date=(s:string)=>new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Amsterdam"}).format(new Date(s));
function localTime(){const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,19);}
async function parseResponse<T>(response:Response):Promise<T>{const data=await response.json().catch(()=>null);if(!response.ok||!data?.ok)throw new Error(data?.error||`Request failed (${response.status}).`);return data as T;}
function Clipboard({text,label}:{text:string;label:string}){
    const [status,setStatus]=useState("");
    return <div className="flex flex-wrap items-center gap-2"><button className={button} type="button" onClick={async()=>{
        try{await navigator.clipboard.writeText(text);setStatus("Copied");}catch{setStatus("Copy manually from the text above.");}
    }}>{label}</button><span role="status" className="text-xs text-zinc-400">{status}</span></div>;
}
function MediaDownload({asset}:{asset:{key:string;mimeType:string;byteLength:number}}){
    const {getToken}=useAuth();const [busy,setBusy]=useState(false);const [error,setError]=useState("");
    async function download(){setBusy(true);setError("");try{
        const token=await getToken();if(!token)throw new Error("Authentication required.");
        const response=await fetch(API+"/admin/agents/marketing/assets/"+encodeURIComponent(asset.key)+"/preview",{headers:{Authorization:`Bearer ${token}`},cache:"no-store",signal:AbortSignal.timeout(30000)});
        if(!response.ok)throw new Error("Media no longer available. Review its current status before posting.");
        const blob=await response.blob();if(blob.type!==asset.mimeType||blob.size!==asset.byteLength||blob.size>10*1024*1024)throw new Error("Media changed or invalid. Refresh and review again.");
        const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=asset.key.replace(/[^A-Za-z0-9._-]/g,"_")+(asset.mimeType==="image/png"?".png":".mp4");
        document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);
    }catch(e){setError(errText(e));}finally{setBusy(false);}}
    return <div><button type="button" className={primary} disabled={busy} onClick={download}>{busy?"Downloading…":"Download approved media"}</button>{error&&<p role="alert" className="mt-2 text-sm text-amber-300">{error}</p>}</div>;
}
type PostRequest=(path:string,body:object)=>Promise<void>;
function RegisterPost({draft,channel,post,onSaved}:{draft:Draft;channel:Channel;post:PostRequest;onSaved:()=>void}){
    const [url,setUrl]=useState("");const [publishedAt,setPublishedAt]=useState(localTime);const [confirmed,setConfirmed]=useState(false);
    const [busy,setBusy]=useState(false);const [error,setError]=useState("");
    return <form className="mt-4 space-y-3" onSubmit={async e=>{e.preventDefault();if(busy||!confirmed)return;setBusy(true);setError("");try{
        const time=new Date(publishedAt);if(!Number.isFinite(time.getTime()))throw new Error("Select the actual local publication time.");
        await post(`/drafts/${encodeURIComponent(draft.id)}/record`,{revision:draft.revision,channel,postUrl:url.trim(),publishedAt:time.toISOString(),confirmed:true,usedCampaignLink:true});onSaved();
    }catch(e){setError(errText(e));}finally{setBusy(false);}}}>
        <p className="text-sm font-semibold">Record an already published post</p>
        <label className="block text-xs text-zinc-400">Post or reel permalink<input className={field+" mt-1"} type="url" required value={url} onChange={e=>setUrl(e.target.value)} placeholder={`https://www.${channel.toLowerCase()}.com/…`} maxLength={2000}/></label>
        <label className="block text-xs text-zinc-400">Actual publication time (your local timezone)<input className={field+" mt-1"} type="datetime-local" step="1" required value={publishedAt} onChange={e=>setPublishedAt(e.target.value)}/></label>
        <label className="flex gap-2 text-xs leading-relaxed text-zinc-300"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required className="accent-emerald-500"/>I have published this approved revision manually on {channelLabels[channel]} and used its campaign link in the intended link placement. I checked the final copy and asset.</label>
        <button className={button} disabled={!confirmed||busy||!url||!publishedAt}>{busy?"Saving…":"Save manual publication"}</button>
        {error&&<p role="alert" className="text-sm text-amber-300">{error}</p>}
    </form>;
}
function DraftCard({draft,post,onSaved}:{draft:Draft;post:PostRequest;onSaved:()=>void}){
    const ready=draft.readiness;
    const remaining=channels.filter(channel=>!draft.records.some(r=>r.channel===channel));
    const caption=[draft.caption,draft.callToAction,draft.hashtags.join(" ")].filter(Boolean).join("\n\n");
    return <article className={panel+" space-y-4"}>
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs text-zinc-400">{draft.planDate} · {draft.audience==="CURATOR"?"Curator acquisition":"Artist acquisition"} · {draft.contentType==="IMAGE"?"Image":"Short video"}</p>
            <h3 className="mt-2 text-lg font-semibold break-words">{draft.headline}</h3></div><div className="flex flex-wrap gap-2 text-xs"><span className="rounded-full border border-white/10 px-2.5 py-1 text-zinc-300">{draft.status} · r{draft.revision}</span>
            <span className={`rounded-full border px-2.5 py-1 ${ready.ready?"border-emerald-500/25 text-emerald-400":"border-amber-500/25 text-amber-300"}`}>{draft.materialStatus==="MEDIA_ARCHIVED"?"Media archived":draft.publishIntent?"Publication tracked":ready.ready?remaining.length?"Ready for manual posting":"Both channels recorded":"Not ready"}</span></div></div>
        {!ready.ready&&draft.materialStatus!=="MEDIA_ARCHIVED"&&<p className="text-sm text-zinc-400">{reasonLabels[ready.reason]??"Review draft"}. <Link href="/admin/agents?tab=marketing" className="text-emerald-400 hover:underline">Open Marketing & Growth</Link></p>}
        {!!draft.records.length&&<div className="grid gap-2 sm:grid-cols-2">{draft.records.map(record=><div key={record.id} className="rounded-xl bg-white/[0.03] p-3 text-xs text-zinc-400"><span className="font-medium text-zinc-200">{channelLabels[record.channel]} · {record.providerVerifiedAt?"provider verified":"recorded manually"}</span><p className="mt-1">{date(record.publishedAt)} · revision {record.sourceRevision}</p><a href={record.postUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-emerald-400">View recorded post ↗</a></div>)}</div>}
        {draft.publishIntent&&remaining.length>0&&<p className="text-xs text-amber-300">This draft has a publication intent. Do not manually repost; review its channel status in Marketing &amp; Growth.</p>}
        {ready.ready&&!draft.publishIntent&&remaining.length>0&&<details className="rounded-xl border border-white/10 p-4"><summary className="cursor-pointer text-sm font-medium text-emerald-400">Open approved publication package</summary>
            <div className="mt-4 space-y-4">
                <div><p className="mb-2 text-xs text-zinc-400">Approved text, CTA and hashtags</p><pre className="mb-3 whitespace-pre-wrap break-words rounded-xl border border-white/10 bg-[#090d0b] p-4 font-sans text-sm leading-relaxed">{caption}</pre><Clipboard label="Copy approved text" text={caption}/></div>
                <MediaDownload asset={ready.asset}/>
                <p className="text-xs leading-relaxed text-zinc-400">Use the campaign URL in the channel&apos;s supported link placement. Replace any duplicate destination in the final post with the tagged version, verify the destination and review the complete post before publishing. Opt-in attribution begins after you record the publication. Only new verified accounts attributed to an eligible recorded link are counted.</p>
                <div className="grid gap-3 xl:grid-cols-2">{remaining.map(channel=><section key={channel} className="min-w-0 rounded-xl border border-white/10 p-4"><h4 className="mb-3 font-semibold">{channelLabels[channel]}</h4><label className="text-xs text-zinc-400">Campaign link<input className={field+" mb-2 mt-1"} readOnly value={ready.links[channel]} onFocus={e=>e.currentTarget.select()}/></label><Clipboard label="Copy campaign link" text={ready.links[channel]}/><RegisterPost draft={draft} channel={channel} post={post} onSaved={onSaved}/></section>)}</div>
            </div>
        </details>}
    </article>;
}
function MetricsEditor({record,post,onSaved}:{record:Publication;post:PostRequest;onSaved:()=>void}){
    const [reach,setReach]=useState(record.reach===null?"":String(record.reach));const [clicks,setClicks]=useState(record.linkClicks===null?"":String(record.linkClicks));
    const [confirmed,setConfirmed]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState("");
    return <details className="mt-3"><summary className="cursor-pointer text-xs text-emerald-400">{record.metricsRecordedAt?"Update":"Enter"} reported Meta results</summary>
        <form className="mt-3 space-y-3" onSubmit={async e=>{e.preventDefault();if(busy||!confirmed)return;setBusy(true);setError("");try{
            const numeric=(s:string)=>s.trim()===""?null:Number(s);await post(`/records/${encodeURIComponent(record.id)}/metrics`,{reach:numeric(reach),linkClicks:numeric(clicks),priorMetricsRecordedAt:record.metricsRecordedAt,confirmed:true});onSaved();
        }catch(e){setError(errText(e));}finally{setBusy(false);}}}>
            <div className="grid gap-2 sm:grid-cols-2"><label className="block text-xs text-zinc-400">Reported reach<input className={field+" mt-1"} type="number" min="0" max="2147483647" step="1" placeholder="Unknown" value={reach} onChange={e=>setReach(e.target.value)}/></label><label className="block text-xs text-zinc-400">Reported link clicks<input className={field+" mt-1"} type="number" min="0" max="2147483647" step="1" placeholder="Unknown" value={clicks} onChange={e=>setClicks(e.target.value)}/></label></div>
            <label className="flex gap-2 text-xs text-zinc-400"><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} className="accent-emerald-500"/>These are the current cumulative figures for this post from Meta Business Suite. Unknown fields remain blank. This replaces the previous snapshot, not an increment.</label>
            <button type="submit" disabled={busy||!confirmed||(!reach&&!clicks)} className={button}>{busy?"Saving…":"Save reported figures"}</button>{error&&<p className="text-sm text-amber-300" role="alert">{error}</p>}
        </form></details>;
}
function Pager({page,total,size,onChange}:{page:number;total:number;size:number;onChange:(page:number)=>void}){
    const last=Math.max(1,Math.ceil(total/size));return <div className="flex items-center justify-between gap-3 text-xs text-zinc-400"><p>Page {page} of {last} · {count(total)} records</p><div className="flex gap-2"><button className={button} disabled={page<=1} onClick={()=>onChange(page-1)}>Previous</button><button className={button} disabled={page>=last} onClick={()=>onChange(page+1)}>Next</button></div></div>;
}
export default function SocialMediaPage(){
    const {getToken}=useAuth();
    const [data,setData]=useState<Snapshot|null>(null);const [error,setError]=useState("");const [loading,setLoading]=useState(true);
    const [page,setPage]=useState(1);const [recordPage,setRecordPage]=useState(1);const [audience,setAudience]=useState("");const [status,setStatus]=useState("");const [refresh,setRefresh]=useState(0);const [notice,setNotice]=useState("");
    useEffect(()=>{const controller=new AbortController();setLoading(true);setError("");setData(null);
        (async()=>{try{const token=await getToken();if(!token)throw new Error("Authentication required.");const query=new URLSearchParams({page:String(page),recordPage:String(recordPage)});if(audience)query.set("audience",audience);if(status)query.set("status",status);
            const response=await fetch(`${endpoint}?${query}`,{headers:{Authorization:`Bearer ${token}`},cache:"no-store",signal:controller.signal});const snapshot=await parseResponse<Snapshot>(response);
            if(!Array.isArray(snapshot.drafts)||!Array.isArray(snapshot.records)||!snapshot.counts||!Number.isFinite(Date.parse(snapshot.asOf)))throw new Error("Invalid social campaign response.");if(!controller.signal.aborted)setData(snapshot);
        }catch(e){if(!controller.signal.aborted)setError(errText(e));}finally{if(!controller.signal.aborted)setLoading(false);}})();return()=>controller.abort();
    },[getToken,page,recordPage,audience,status,refresh]);
    async function post(path:string,body:object){const token=await getToken();if(!token)throw new Error("Authentication required.");
        const response=await fetch(endpoint+path,{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(25000)});await parseResponse(response);}
    function saved(){setNotice("Record saved. No Meta post or external request was initiated by TuneReach.");setRefresh(n=>n+1);}
    return <main className="mx-auto max-w-[1500px] space-y-7 px-4 py-8 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-3xl font-semibold tracking-tight">Social Media & Acquisition</h1><p className="mt-2 text-sm text-zinc-400">Turn approved agent content into artist and curator campaigns.</p></div><div className="flex flex-wrap gap-2"><Link href="/admin/agents?tab=marketing" className={button}>Marketing & Growth</Link><Link href="/admin/acquisition" className={button}>Acquisition funnel</Link><a href="https://business.facebook.com/latest/" rel="noreferrer" target="_blank" className={primary}>Meta Business Suite ↗</a><button type="button" className={button} disabled={loading} onClick={()=>{setNotice("");setRefresh(n=>n+1);}}>Refresh</button></div></header>
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-zinc-300"><strong className="text-emerald-400">Social publishing.</strong> Use Marketing & Growth to approve and queue connected Meta destinations. You can also publish separately approved content manually and record its results here. Instagram bio links are shared across posts and do not provide individual post attribution.</div>
        {notice&&<p role="status" className="text-sm text-emerald-400">{notice}</p>}
        <CampaignAttributionPanel/>
        {loading?<p role="status" className="text-sm text-zinc-400">Loading campaign plan…</p>:error?<div role="alert" className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-sm text-amber-300">{error}</div>:data&&<>
            <p className="text-xs text-zinc-400">Snapshot {date(data.asOf)} (Amsterdam). Counts include stored social drafts, not independently verified posts.</p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["Drafts awaiting review",data.counts.DRAFT??0],["Approved draft records",data.counts.APPROVED??0],["Rejected draft records",data.counts.REJECTED??0],["Recorded posts",data.recordTotal]].map(([label,value])=><div key={String(label)} className={panel}><p className="text-sm text-zinc-400">{label}</p><p className="mt-3 text-2xl font-semibold">{count(Number(value))}</p></div>)}</div>
            <section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">Content plan</h2><p className="mt-1 text-xs text-zinc-400">Newest planned date first; dates do not schedule automatic publishing.</p></div><div className="flex flex-wrap gap-2"><label className="text-xs text-zinc-400">Audience<select className={field+" mt-1"} value={audience} onChange={e=>{setAudience(e.target.value);setPage(1);}}><option value="">All</option><option value="ARTIST">Artists</option><option value="CURATOR">Curators</option></select></label><label className="text-xs text-zinc-400">Review status<select className={field+" mt-1"} value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="">All</option><option value="DRAFT">Awaiting review</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select></label></div></div>
                {data.drafts.length?data.drafts.map(draft=><DraftCard key={`${draft.id}:${draft.revision}`} draft={draft} post={post} onSaved={saved}/>):<div className={panel+" text-sm text-zinc-400"}>No matching social drafts. Review content in Marketing & Growth.</div>}<Pager page={data.page} total={data.total} size={data.pageSize} onChange={setPage}/>
            </section>
            <section className="space-y-4"><h2 className="text-xl font-semibold">Recorded publications & results</h2><p className="text-xs leading-relaxed text-zinc-400">Publication links are identified as manually recorded or provider verified. Reach and click figures are manually entered and are not verified with Meta. Reach may overlap between posts, and clicks are not signups or payments. Use the acquisition and revenue dashboards for overall progress; eligible first-party campaign attribution is shown separately.</p>
                {data.records.length?data.records.map(record=><article key={`${record.id}:${record.metricsRecordedAt??"unreported"}`} className={panel}><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs text-zinc-400">{channelLabels[record.channel]} · {record.providerVerifiedAt?"provider verified":"manual record"} · {record.audience} · revision {record.sourceRevision} · {date(record.publishedAt)}</p><h3 className="mt-1 font-semibold break-words">{record.headline}</h3><a href={record.postUrl} rel="noreferrer" target="_blank" className="mt-2 inline-block text-sm text-emerald-400">View reported post ↗</a></div><div className="grid grid-cols-2 gap-3 text-sm"><div className="rounded-xl bg-white/[0.03] p-3"><p className="text-xs text-zinc-400">Reported reach</p><p className="mt-1 text-xl font-semibold">{count(record.reach)}</p></div><div className="rounded-xl bg-white/[0.03] p-3"><p className="text-xs text-zinc-400">Reported clicks</p><p className="mt-1 text-xl font-semibold">{count(record.linkClicks)}</p></div></div></div><label className="mt-3 block text-xs text-zinc-400">{hasSharedBio(record)?"Shared Instagram profile link":"Campaign URL"}<input className={field+" mt-1"} readOnly value={record.campaignUrl} onFocus={e=>e.currentTarget.select()}/></label><p className="mt-3 text-xs text-zinc-400">{record.metricsRecordedAt?`Latest manual figures entered ${date(record.metricsRecordedAt)}.`:"No figures entered yet."}</p><MetricsEditor record={record} post={post} onSaved={saved}/><CampaignAttributionPanel recordId={record.id} sharedBio={hasSharedBio(record)}/></article>):<div className={panel+" text-sm text-zinc-400"}>No publication records yet. Existing Meta posts are not automatically imported.</div>}
                <Pager page={data.recordPage} total={data.recordTotal} size={data.pageSize} onChange={setRecordPage}/>
            </section>
        </>}
    </main>;
}
