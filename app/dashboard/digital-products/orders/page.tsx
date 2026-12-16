'use client';

import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {RefreshCw,Package,Clock3,CheckCircle2,XCircle,ArrowLeft} from 'lucide-react';

type Order={reference:string;product_id:string;product_name:string;quantity:number;status:string;order_type:string;fulfillment_status:string;supplier_status:string|null;delivery_data:unknown;charged_amount_ngn:number;created_at:string;updated_at:string;refunded_at:string|null};
const money=(n:number)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format(Number(n||0));
const pretty=(v:unknown)=>typeof v==='string'?v:JSON.stringify(v,null,2);

export default function DigitalProductOrdersPage(){
 const [orders,setOrders]=useState<Order[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 const load=useCallback(async()=>{setLoading(true);setError('');try{const r=await fetch('/api/digital-products/orders',{cache:'no-store'});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Unable to load orders.');setOrders(d.orders||[]);}catch(e){setError(e instanceof Error?e.message:'Unable to load orders.');}finally{setLoading(false);}},[]);
 useEffect(()=>{load();},[load]);
 return <div className="mx-auto max-w-4xl space-y-5">
  <div className="flex items-center justify-between gap-3"><div><Link href="/dashboard/digital-products" className="inline-flex items-center gap-1 text-sm text-blue-600"><ArrowLeft className="h-4 w-4"/> Store</Link><h1 className="mt-2 text-2xl font-bold text-gray-900">My digital orders</h1><p className="text-sm text-gray-500">Track purchases and view delivered products.</p></div><button onClick={load} className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm"><RefreshCw className={`h-4 w-4 ${loading?'animate-spin':''}`}/>Refresh</button></div>
  {error&&<p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
  {loading?<div className="rounded-xl bg-white p-8 text-center text-sm text-gray-500">Loading orders…</div>:orders.length===0?<div className="rounded-xl border border-dashed bg-white p-10 text-center"><Package className="mx-auto h-9 w-9 text-gray-300"/><p className="mt-3 font-semibold">No digital orders yet</p><Link className="mt-3 inline-block text-sm text-blue-600" href="/dashboard/digital-products">Browse products</Link></div>:<div className="space-y-3">{orders.map(o=><article key={o.reference} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-gray-900">{o.product_name}</h2><p className="mt-1 text-xs text-gray-500">{o.reference} · Qty {o.quantity}</p><p className="mt-1 text-xs text-gray-400">{new Date(o.created_at).toLocaleString()}</p></div><div className="text-right"><p className="font-bold text-gray-900">{money(o.charged_amount_ngn)}</p><span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold ${o.status==='success'?'bg-emerald-50 text-emerald-700':o.status==='failed'?'bg-red-50 text-red-700':'bg-amber-50 text-amber-700'}`}>{o.status==='success'?<CheckCircle2 className="h-3 w-3"/>:o.status==='failed'?<XCircle className="h-3 w-3"/>:<Clock3 className="h-3 w-3"/>}{o.order_type==='manual'&&o.status==='pending'?(o.fulfillment_status==='processing'?'Processing':'Awaiting fulfilment'):o.status}</span></div></div>
  {o.status==='success'&&Boolean(o.delivery_data)&&<div className="mt-4 rounded-lg bg-gray-50 p-3"><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Delivery details</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs text-gray-800">{pretty(o.delivery_data)}</pre></div>}
  {o.status==='pending'&&<p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{o.order_type==='manual'?(o.fulfillment_status==='processing'?'Our team is processing your order.':'Your order has been received and is waiting for our team to fulfil it.'):'Supplier confirmation is still pending. Your order is being checked; please do not purchase again.'}</p>}
  {o.refunded_at&&<p className="mt-2 text-xs text-gray-500">Refunded {new Date(o.refunded_at).toLocaleString()}</p>}</article>)}</div>}
 </div>;
}
