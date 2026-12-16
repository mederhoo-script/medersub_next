'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Save, Wifi } from 'lucide-react';

type Config={enabled:boolean;exchange_rate:number;markup_percent:number;key_configured:boolean};

export default function Ahm7AdminPage(){
  const [config,setConfig]=useState<Config>({enabled:false,exchange_rate:1500,markup_percent:15,key_configured:false});
  const [apiKey,setApiKey]=useState('');
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [testing,setTesting]=useState(false);
  const [message,setMessage]=useState('');
  const [wallet,setWallet]=useState<number|null>(null);

  useEffect(()=>{fetch('/api/admin/ahm7').then(r=>r.json()).then(d=>setConfig(c=>({...c,...d}))).catch(()=>setMessage('Unable to load settings.')).finally(()=>setLoading(false));},[]);
  const save=async(e:React.FormEvent)=>{e.preventDefault();setSaving(true);setMessage('');try{const r=await fetch('/api/admin/ahm7',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...config,api_key:apiKey})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Save failed');setConfig(c=>({...c,key_configured:d.key_configured}));setApiKey('');setMessage('AHM7 settings saved securely.');}catch(e){setMessage(e instanceof Error?e.message:'Unable to save.');}finally{setSaving(false);}};
  const test=async()=>{setTesting(true);setMessage('');try{const r=await fetch('/api/admin/ahm7',{method:'PUT'});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Connection failed');setWallet(Number(d.wallet?.balances?.crypto||0));setMessage('AHM7 API connection successful.');}catch(e){setMessage(e instanceof Error?e.message:'Connection failed.');}finally{setTesting(false);}};
  if(loading)return <div className="p-10 text-center"><Loader2 className="mx-auto animate-spin"/></div>;
  return <div className="max-w-2xl space-y-5"><div><p className="text-sm font-semibold text-blue-600">SUPPLIER INTEGRATION</p><h1 className="text-2xl font-bold text-gray-900">AHM7 Digital Products</h1><p className="mt-1 text-sm text-gray-500">Configure supplier access and customer NGN pricing.</p><Link href="/admin/ahm7/orders" className="mt-2 inline-flex rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700">View orders & manual fulfilment</Link></div>
    <form onSubmit={save} className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5">
      <label className="flex items-center justify-between"><span><strong className="block text-sm text-gray-900">Enable digital products</strong><span className="text-xs text-gray-500">Make the AHM7 catalogue visible to customers.</span></span><input type="checkbox" checked={config.enabled} onChange={e=>setConfig({...config,enabled:e.target.checked})} className="h-5 w-5"/></label>
      <div><label className="mb-1 block text-sm font-medium text-gray-700">AHM7 API key</label><input type="password" autoComplete="new-password" value={apiKey} onChange={e=>setApiKey(e.target.value)} placeholder={config.key_configured?'Saved securely — enter only to replace':'Paste your ahm7_live_ API key'} className="w-full rounded-lg border border-gray-200 px-3 py-3"/><p className="mt-1 text-xs text-gray-500">{config.key_configured?'A key is saved in Supabase Vault. It is never returned to the browser.':'The API key is stored server-side in Supabase Vault.'}</p></div>
      <div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium text-gray-700">USDT to NGN rate<input type="number" min="1" step="0.01" required value={config.exchange_rate} onChange={e=>setConfig({...config,exchange_rate:Number(e.target.value)})} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-3"/></label><label className="block text-sm font-medium text-gray-700">Markup (%)<input type="number" min="0" max="500" step="0.1" required value={config.markup_percent} onChange={e=>setConfig({...config,markup_percent:Number(e.target.value)})} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-3"/></label></div>
      <div className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900">Example: A supplier price of $2.16 at ₦{config.exchange_rate.toLocaleString()} with {config.markup_percent}% markup becomes approximately <strong>₦{Math.ceil(2.16*config.exchange_rate*(1+config.markup_percent/100)).toLocaleString()}</strong>.</div>
      {message&&<p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-700">{message}</p>}
      <div className="flex flex-wrap gap-3"><button disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">{saving?<Loader2 className="h-4 w-4 animate-spin"/>:<Save className="h-4 w-4"/>}Save settings</button><button type="button" onClick={test} disabled={testing||!config.key_configured&&!apiKey} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-4 py-3 text-sm font-semibold text-gray-700 disabled:opacity-50">{testing?<Loader2 className="h-4 w-4 animate-spin"/>:<Wifi className="h-4 w-4"/>}Test supplier connection</button></div>
      {wallet!==null&&<p className="text-sm text-gray-600">Supplier crypto wallet balance: <strong>{wallet.toFixed(2)} USDT</strong></p>}
    </form>
  </div>;
}
