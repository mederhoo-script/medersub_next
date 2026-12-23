'use client';
import { useCallback,useEffect,useMemo,useState } from 'react';
import { Activity,Check,Clock3,Database,KeyRound,LoaderCircle,RefreshCw,Search,ShieldCheck } from 'lucide-react';

const providers=[
 {id:'billam',name:'Billam',auth:'Bearer'},
 {id:'inlomax',name:'Inlomax',auth:'Token'},
 {id:'meledata',name:'MELE DATA',auth:'Token'},
 {id:'rapidbills',name:'RapidBills',auth:'Bearer'},
 {id:'smeapi',name:'SMEAPI',auth:'Token'},
];
const money=(n:number)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:2}).format(n);
const size=(n:number)=>n>=1024?(n/1024)+'GB':n+'MB';

export default function SupplierPriceIntelligence() {
 const [groups,setGroups]=useState<any[]>([]),[health,setHealth]=useState<any[]>([]),[settings,setSettings]=useState<any[]>([]);
 const [keys,setKeys]=useState<Record<string,string>>({}),[enabled,setEnabled]=useState<Record<string,boolean>>({});
 const [search,setSearch]=useState(''),[family,setFamily]=useState('all'),[loading,setLoading]=useState(true),[refreshing,setRefreshing]=useState(false),[saving,setSaving]=useState('');
 const [error,setError]=useState(''),[fetchedAt,setFetchedAt]=useState(''),[total,setTotal]=useState(0);
 const load=useCallback(async(refresh=false)=>{
  setError('');setGroups([]);setHealth([]);setFetchedAt('');setTotal(0);setLoading(!refresh);setRefreshing(refresh);
  try {
   const [a,b]=await Promise.all([fetch('/api/admin/supplier-prices',{cache:'no-store'}),fetch('/api/admin/supplier-prices/settings',{cache:'no-store'})]);
   const live=await a.json(),config=await b.json();
   if(!a.ok||!b.ok) throw new Error(live.error||config.error||'Could not fetch live supplier prices.');
   setGroups(live.groups||[]);setHealth(live.providers||[]);setSettings(config.providers||[]);
   setEnabled(Object.fromEntries((config.providers||[]).map((p:any)=>[p.provider_id,p.enabled])));
   setFetchedAt(live.fetched_at||'');setTotal(live.total_offers||0);
  } catch(e) {setError(e instanceof Error?e.message:'Unable to fetch live catalogues.');}
  finally {setLoading(false);setRefreshing(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 const save=async(id:string)=>{
  setSaving(id);setError('');
  try {
   const r=await fetch('/api/admin/supplier-prices/settings',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({providerId:id,apiKey:keys[id]||null,enabled:enabled[id]!==false})});
   const body=await r.json();if(!r.ok) throw new Error(body.error||'Could not save API key.');
   setKeys((v)=>({...v,[id]:''}));await load(true);
  } catch(e) {setError(e instanceof Error?e.message:'Could not save key.');}
  finally {setSaving('');}
 };
 const families=[...new Set(groups.map((g)=>g.plan_family))].sort();
 const filtered=useMemo(()=>groups.filter((g)=>{
  const q=search.toLowerCase();const matches=!q||[g.network,size(g.data_size_mb),g.plan_family,g.suppliers.join(' '),g.lowest_price].join(' ').toLowerCase().includes(q);
  return matches&&(family==='all'||family===g.plan_family);
 }),[groups,search,family]);
 const connected=settings.filter((s)=>s.has_key&&s.enabled).length;
 return <main className="mx-auto max-w-[1450px] space-y-6 pb-10">
  <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
   <div><span className="mb-2 inline-flex rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700"><Activity size={14} className="mr-2"/> MEDERSUB / LIVE DATA</span><h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Supplier price intelligence</h1><p className="mt-1 text-sm text-slate-500">Fresh supplier API prices on every visit. Catalogue responses are never stored.</p></div>
   <button onClick={()=>void load(true)} disabled={loading||refreshing} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white disabled:opacity-50">{refreshing?<LoaderCircle size={17} className="animate-spin"/>:<RefreshCw size={17}/>} Refresh live prices</button>
  </header>
  <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
   <div className="rounded-2xl border bg-white p-4"><div className="flex gap-2 text-xs text-slate-500"><ShieldCheck size={15}/> Live connections</div><div className="mt-2 text-2xl font-bold">{connected} / {providers.length}</div></div>
   <div className="rounded-2xl border bg-white p-4"><div className="flex gap-2 text-xs text-slate-500"><Database size={15}/> Live offers</div><div className="mt-2 text-2xl font-bold">{total}</div></div>
   <div className="rounded-2xl border bg-white p-4"><div className="flex gap-2 text-xs text-slate-500"><Clock3 size={15}/> Last fetch</div><div className="mt-2 text-sm font-semibold">{fetchedAt?new Date(fetchedAt).toLocaleString('en-NG'):'Waiting for fetch'}</div></div>
  </section>
  {error&&<div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
  <section className="space-y-3"><div><h2 className="font-bold text-slate-900">API connections</h2><p className="text-xs text-slate-500">Keys are encrypted in Supabase Vault and never returned to the browser.</p></div>
   <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">{providers.map((p)=>{
    const saved=settings.find((s)=>s.provider_id===p.id),status=health.find((h)=>h.provider_id===p.id);
    return <article key={p.id} className="rounded-2xl border border-slate-200 bg-white p-4">
     <div className="flex justify-between"><b>{p.name}</b><span className={'h-2.5 w-2.5 rounded-full '+(status?.status==='success'?'bg-emerald-500':saved?.has_key?'bg-amber-400':'bg-slate-300')}/></div>
     <p className="mt-1 text-xs text-slate-500">{saved?.has_key?'Key saved securely':'Not configured'} · {p.auth}</p>
     <div className="mt-3 flex items-center gap-2 rounded-xl border bg-slate-50 px-3"><KeyRound size={15}/><input type="password" autoComplete="new-password" value={keys[p.id]||''} onChange={(e)=>setKeys((v)=>({...v,[p.id]:e.target.value}))} placeholder={saved?.has_key?'Enter to replace key':'Paste API key'} className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none"/></div>
     <label className="mt-3 flex items-center gap-2 text-xs"><input type="checkbox" checked={enabled[p.id]!==false} onChange={(e)=>setEnabled((v)=>({...v,[p.id]:e.target.checked}))}/> Include in comparison</label>
     <button onClick={()=>void save(p.id)} disabled={saving===p.id||(!keys[p.id]&&!saved?.has_key)} className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-violet-50 text-sm font-semibold text-violet-700 disabled:opacity-50">{saving===p.id?<LoaderCircle size={15} className="animate-spin"/>:<Check size={15}/>} Save connection</button>
     {status&&<p className="mt-2 text-xs text-slate-400">{status.status==='success'?status.plans+' plans fetched':'Live API request failed'}</p>}
    </article>;
   })}</div>
  </section>
  <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
   <div className="flex flex-col justify-between gap-3 border-b p-4 sm:flex-row sm:items-center"><div><h2 className="font-bold">Comparable data plans</h2><p className="text-xs text-slate-500">Matched by network, size, validity and plan family. Ambiguous validity is not inferred.</p></div><div className="flex gap-2"><div className="flex items-center gap-2 rounded-xl border px-3"><Search size={14}/><input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search" className="h-10 w-32 text-sm outline-none"/></div><select value={family} onChange={(e)=>setFamily(e.target.value)} className="rounded-xl border px-3 text-sm"><option value="all">All families</option>{families.map((f)=><option key={f}>{f}</option>)}</select></div></div>
   {loading?<div className="flex min-h-48 items-center justify-center gap-3 text-sm text-slate-500"><LoaderCircle className="animate-spin"/> Fetching fresh catalogues…</div>:!filtered.length?<div className="p-12 text-center text-sm text-slate-500">{groups.length?'No matching plans.':'No live plans returned by the configured suppliers.'}</div>:<>
    <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[950px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{['Network','Data','Validity','Plan family','Lowest price','Suppliers carrying it','API price','Offers'].map((h)=><th key={h} className="px-4 py-3">{h}</th>)}</tr></thead><tbody className="divide-y">{filtered.map((g,i)=><tr key={i} className="hover:bg-violet-50/40"><td className="px-4 py-3 font-semibold">{g.network}</td><td className="px-4 py-3">{size(g.data_size_mb)}</td><td className="px-4 py-3">{g.validity_days===null?'Not provided':g.validity_days+' days'}</td><td className="px-4 py-3">{g.plan_family}</td><td className="px-4 py-3 font-bold text-emerald-700">{g.lowest_price}</td><td className="px-4 py-3">{g.suppliers.join(', ')}</td><td className="px-4 py-3 text-xs">{g.api_prices.map(money).join(', ')}</td><td className="px-4 py-3 text-right">{g.offers}</td></tr>)}</tbody></table></div>
    <div className="divide-y md:hidden">{filtered.map((g,i)=><article key={i} className="space-y-3 p-4"><div className="flex justify-between gap-3"><div className="font-bold">{g.network} · {size(g.data_size_mb)}<div className="mt-1 text-xs font-normal text-slate-500">{g.validity_days===null?'Validity not provided':g.validity_days+' days'} · {g.plan_family}</div></div><span className="h-fit rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">{g.lowest_price}</span></div><div className="grid grid-cols-2 gap-3 text-xs"><div><div className="text-slate-400">Suppliers</div><div className="mt-1 font-medium">{g.suppliers.join(', ')}</div></div><div><div className="text-slate-400">Offers</div><div className="mt-1 font-semibold">{g.offers}</div></div></div><div className="border-t pt-2 text-xs text-slate-500"><b>API prices:</b> {g.api_prices.map(money).join(', ')}</div></article>)}</div>
   </>}
   <footer className="border-t bg-slate-50 px-4 py-3 text-xs text-slate-500">{filtered.length} comparable plans · live only · no saved catalogue responses</footer>
  </section>
 </main>;
}
