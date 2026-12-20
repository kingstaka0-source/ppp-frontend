"use client";
import { useAuth } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const API=(process.env.NEXT_PUBLIC_API_URL||"http://127.0.0.1:3100").replace(/\/$/,"")+"/public/campaign-attribution";
const STORAGE="tunereach_campaign_consent_v1";
const DAY=86400000;
type Consent={token:string;expiresAt:number;claimUntil:number;confirmed:boolean};
function readStored():Consent|null {
    try{
        const raw=localStorage.getItem(STORAGE);if(!raw)return null;
        const v=JSON.parse(raw) as Consent;
        if(!/^[a-f0-9]{64}$/.test(v.token)||!Number.isFinite(v.expiresAt)||!Number.isFinite(v.claimUntil)||v.expiresAt<=Date.now()){localStorage.removeItem(STORAGE);return null;}
        return v;
    }catch{return null;}
}
function taggedLink():string|null{
    const url=new URL(window.location.href);
    const path=url.pathname.replace(/\/$/,"")||"/";
    if(!["https://tunereach.app","https://www.tunereach.app"].includes(url.origin)||
       (!["/","/pricing","/sign-up","/for-curators","/curator/sign-up","/articles"].includes(path)&&!/^\/articles\/[a-z0-9-]{1,80}$/.test(path)))return null;
    const keys=["utm_source","utm_medium","utm_campaign","utm_content"];
    if(keys.some(k=>url.searchParams.getAll(k).length!==1))return null;
    if(!["facebook","instagram"].includes(url.searchParams.get("utm_source")??"")||url.searchParams.get("utm_medium")!=="organic_social"||
       !/^tunereach_(artist|curator)_\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get("utm_campaign")??"")||! /^[a-f0-9]{24}$/.test(url.searchParams.get("utm_content")??""))return null;
    const clean=new URL(url.origin+path);for(const k of keys)clean.searchParams.set(k,url.searchParams.get(k)!);
    return clean.toString();
}
async function request(path:string,body:object,authToken?:string|null){
    const response=await fetch(API+path,{method:"POST",headers:{"Content-Type":"application/json",...(authToken?{Authorization:"Bearer "+authToken}:{})},
        credentials:"omit",cache:"no-store",body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw new Error("Campaign measurement unavailable.");
    return response.json();
}
export default function CampaignAttributionConsent(){
    const {isLoaded,isSignedIn,userId,getToken}=useAuth();
    const pathname=usePathname();
    const [candidate,setCandidate]=useState<string|null>(null);
    const [stored,setStored]=useState<Consent|null>(null);
    const [declined,setDeclined]=useState(false);
    const [busy,setBusy]=useState(false);
    const [message,setMessage]=useState("");
    const attempted=useRef("");
    useEffect(()=>{
        if(!isLoaded)return;
        setStored(readStored());
        setCandidate(isSignedIn?null:taggedLink());
    },[isLoaded,isSignedIn,pathname]);
    useEffect(()=>{
        if(!isLoaded||!isSignedIn||!userId||!stored?.confirmed||stored.claimUntil<Date.now())return;
        const key=userId+":"+stored.token;if(attempted.current===key)return;
        attempted.current=key;
        (async()=>{try{const access=await getToken();if(!access)throw new Error();
            await request("/claim",{token:stored.token},access);
        }catch{attempted.current="";}})();
    },[isLoaded,isSignedIn,userId,stored,getToken]);
    async function accept(){
        if(!candidate||busy||isSignedIn||declined)return;
        setBusy(true);setMessage("");
        try{
            const token=stored?.token??Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
            const pending={token,expiresAt:Date.now()+90*DAY,claimUntil:Date.now()+7*DAY,confirmed:false};
            localStorage.setItem(STORAGE,JSON.stringify(pending));setStored(pending);
            const result=await request("/visit",{consent:true,token,campaignUrl:candidate});
            const entry={token,expiresAt:Date.parse(result.expiresAt),claimUntil:Date.parse(result.claimUntil),confirmed:true};
            if(!Number.isFinite(entry.expiresAt)||!Number.isFinite(entry.claimUntil))throw new Error();
            localStorage.setItem(STORAGE,JSON.stringify(entry));setStored(entry);setCandidate(null);
        }catch{setMessage("Measurement could not be saved. You can continue without it or try again.");}
        finally{setBusy(false);}
    }
    async function withdraw(){
        if(busy)return;setBusy(true);setMessage("");
        try{
            const access=isSignedIn?await getToken():null;
            if(isSignedIn&&!access)throw new Error();
            if(stored||access)await request("/withdraw",{token:stored?.token},access);
            localStorage.removeItem(STORAGE);setStored(null);setCandidate(null);setDeclined(true);
            setMessage("Campaign measurement withdrawn.");
        }catch{setMessage("Withdrawal could not be completed. Please retry.");}
        finally{setBusy(false);}
    }
    if(!isLoaded||pathname?.startsWith("/admin"))return null;
    const prompt=!!candidate&&!declined&&!stored?.confirmed&&!isSignedIn;
    const privacy=pathname==="/privacy";
    if(!prompt&&!privacy)return null;
    return <aside aria-label="Optional TuneReach campaign measurement" className={prompt?"fixed bottom-4 right-4 z-[70] w-[calc(100%-2rem)] max-w-md rounded-xl border border-emerald-500/30 bg-[#101512] p-4 text-sm text-white shadow-xl":"mx-auto my-6 max-w-3xl rounded-xl border border-white/15 bg-[#101512] p-4 text-sm text-white"}>
        <p className="font-semibold">Optional campaign measurement</p>
        <p className="mt-2 text-xs leading-relaxed text-zinc-300">Help TuneReach understand which campaign led you here. With your permission, we store a random browser token and the campaign. If you create a new verified account within 7 days, it can be linked using a pseudonymous account reference. Records expire after 90 days; this does not change account access, pricing or payments. No email address, full browsing URL or advertising identifier is stored by this feature.</p>
        <p className="mt-1 text-xs text-zinc-400">You can withdraw this measurement on our <a className="text-emerald-400 underline" href="/privacy">Privacy page</a>. Other site analytics are separate.</p>
        <div className="mt-3 flex flex-wrap gap-2">
            {prompt&&<><button type="button" disabled={busy} onClick={()=>void accept()} className="rounded-lg border border-emerald-600 px-3 py-2 text-sm text-emerald-300 disabled:opacity-50">Allow measurement</button><button type="button" disabled={busy} onClick={()=>{if(stored)void withdraw();else{setDeclined(true);setCandidate(null);}}} className="rounded-lg border border-white/30 px-3 py-2 text-sm text-white disabled:opacity-50">Continue without</button></>}
            {privacy&&(stored||isSignedIn)&&<button type="button" onClick={()=>void withdraw()} disabled={busy} className="rounded-lg border border-white/30 px-3 py-2 text-sm disabled:opacity-50">Withdraw campaign measurement</button>}
            {privacy&&!stored&&!isSignedIn&&<span className="text-xs text-zinc-400">No measurement token found in this browser.</span>}
        </div>
        {message&&<p role="status" className="mt-2 text-xs text-amber-200">{message}</p>}
    </aside>;
}
