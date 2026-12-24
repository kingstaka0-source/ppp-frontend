"use client";
import {useAuth} from "@clerk/nextjs";
import {useEffect,useState} from "react";

type Framework={annualMessage:string;quarterlySpotlight:string;weeklyFormat:string};
type Result={ok:true;visits:number;registrations:number;artists:number;curators:number;pro:number;framework:Framework;windowStart:string;asOf:string};
const API=(process.env.NEXT_PUBLIC_API_URL||"http://127.0.0.1:3100").replace(/\/$/,"")+"/admin/agents/marketing/social";
const labels:[keyof Framework,string,string][]=[
    ["annualMessage","ABM · Annual Big Message","e.g. Independent music deserves to be heard"],
    ["quarterlySpotlight","QS · Quarterly Spotlight","e.g. Artist activation"],
    ["weeklyFormat","PRW · Perfect Repeatable Week","e.g. Monday actionable pitching tip"]
];
export default function CampaignAttributionPanel({recordId,sharedBio=false}:{recordId?:string;sharedBio?:boolean}){
    const {getToken}=useAuth();
    const [open,setOpen]=useState(!recordId);
    const endpoint=API+(recordId?"/records/"+encodeURIComponent(recordId):"");
    const [data,setData]=useState<Result|null>(null);
    const [framework,setFramework]=useState<Framework>({annualMessage:"",quarterlySpotlight:"",weeklyFormat:""});
    const [notice,setNotice]=useState("");
    const [busy,setBusy]=useState(false);
    const [refresh,setRefresh]=useState(0);
    useEffect(()=>{if(!open)return;const ctrl=new AbortController();setData(null);setNotice("");setBusy(true);
        (async()=>{try{
            const token=await getToken();if(!token)throw new Error();
            const r=await fetch(endpoint+"/attribution",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:ctrl.signal});
            if(!r.ok)throw new Error();const v:Result=await r.json();
            if(!v.ok||!v.framework||![v.visits,v.registrations,v.artists,v.curators,v.pro].every(Number.isFinite))throw new Error();
            if(!ctrl.signal.aborted){setData(v);setFramework(v.framework);}
        }catch{if(!ctrl.signal.aborted)setNotice("Attribution unavailable. Check backend release and migration.");}
        finally{if(!ctrl.signal.aborted)setBusy(false);}})();
        return()=>ctrl.abort();
    },[open,endpoint,getToken,refresh]);
    async function save(){
        if(busy||!data)return;setBusy(true);setNotice("");
        try{
            const token=await getToken();if(!token)throw new Error();
            const r=await fetch(endpoint+"/framework",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(framework),cache:"no-store",signal:AbortSignal.timeout(15000)});
            if(!r.ok)throw new Error();setNotice("Campaign framework saved.");
        }catch{setNotice("Framework not saved. Please retry.");}
        finally{setBusy(false);}
    }
    return <section className="mt-4 rounded-xl border border-white/10 p-4">
        <button type="button" className="font-medium text-sm text-emerald-400" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?"Hide":"Show"} {recordId?"publication":"overall"} attribution & campaign framework</button>
        {open&&<div className="mt-4 space-y-4">
            <div className="flex items-center justify-between gap-2"><h4 className="text-sm font-semibold">{sharedBio?"Shared Instagram profile link":"Campaign funnel · last 30 days"}</h4><button className="text-xs text-emerald-400" type="button" disabled={busy} onClick={()=>setRefresh(i=>i+1)}>Refresh</button></div>
            {data?<>{sharedBio?<p className="text-xs leading-relaxed text-zinc-400">This post directs people to the shared Instagram bio link. Individual-post registrations and visits cannot be attributed from that link. Use Instagram insights for reach and profile/link activity.</p>:<><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
            {[[ "Opt-in visit tokens",data.visits],["New verified accounts",data.registrations],["Linked artists",data.artists],["Linked curators",data.curators],["Current PRO with Stripe refs",data.pro]].map(([label,value])=><div key={label} className="rounded-lg bg-white/[0.03] p-3"><p className="text-xs text-zinc-400">{label}</p><p className="mt-1 text-xl font-semibold">{value}</p></div>)}
            </div><p className="text-xs text-zinc-300">Verified account share of retained opt-in tokens: {data.visits?((data.registrations/data.visits)*100).toFixed(1)+"%":"—"}</p><p className="text-xs leading-relaxed text-zinc-400">First opted-in registered link per browser, with verified account creation within 7 days. Visits are tokens, not unique humans. Current artist and curator links can overlap; PRO with stored Stripe references is not proof of payment. No historic backfill, cross-browser matching, automatic Meta metrics or verified campaign revenue. Shared Instagram bio links are excluded from this publication-attribution funnel.</p></>}
            <form className="space-y-3" onSubmit={e=>{e.preventDefault();void save();}}>
                <h4 className="text-sm font-semibold">Campaign framework</h4>
                <p className="text-xs text-zinc-400">{recordId?"Founder planning labels for this recorded publication.":"Your current marketing plan for new campaigns. Use publication labels to record which message each post supports."} They do not change approved posts, auto-generate content or publish anything.</p>
                {labels.map(([key,label,placeholder])=><label key={key} className="block text-xs text-zinc-400">{label}<input maxLength={180} className="mt-1 block w-full rounded-lg border border-white/15 bg-[#090d0b] px-3 py-2 text-sm text-white" placeholder={placeholder} value={framework[key]} onChange={e=>setFramework(v=>({...v,[key]:e.target.value}))}/></label>)}
                <button type="submit" disabled={busy} className="rounded-lg border border-white/15 px-3 py-2 text-sm disabled:opacity-50">Save framework</button>
            </form></>:busy?<p className="text-sm text-zinc-400">Loading attribution…</p>:null}
            {notice&&<p role="status" className="text-xs text-amber-200">{notice}</p>}
        </div>}
    </section>;
}
