'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, RefreshCw, ShoppingBag, Zap, Clock3, Star, Package, Loader2, CheckCircle2 } from 'lucide-react';

type Product = {
  id:string;name:string;description:string;category:string;imageUrl:string|null;inStock:boolean;stock:number|null;
  unlimited:boolean;deliveryType:string;buyerInfoRequired:boolean;buyerInfoPrompt:string;instructions:string;
  termsAndConditions:string;minQuantity:number;maxQuantity:number;soldCount:number;ratingAverage:number;
  reviewCount:number;popularOnWeb:boolean;hasDiscount:boolean;unitPriceNgn:number;originalPriceNgn:number;available:boolean;
};
type PurchaseResult={reference:string;status:string;amountNgn:number;delivery?:unknown;message?:string};
const money=(amount:number)=>new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format(amount);

export default function DigitalProductsPage(){
  const [products,setProducts]=useState<Product[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [search,setSearch]=useState('');
  const [category,setCategory]=useState('All');
  const [selected,setSelected]=useState<Product|null>(null);
  const [quantity,setQuantity]=useState(1);
  const [pin,setPin]=useState('');
  const [buyerInfo,setBuyerInfo]=useState('');
  const [buying,setBuying]=useState(false);
  const [purchaseError,setPurchaseError]=useState('');
  const [purchaseResult,setPurchaseResult]=useState<PurchaseResult|null>(null);
  const [purchaseKey,setPurchaseKey]=useState('');

  const load=useCallback(async()=>{
    setLoading(true);setError('');
    try{
      const params=new URLSearchParams({page:'1'});
      if(search.trim())params.set('search',search.trim());
      if(category!=='All')params.set('category',category);
      const response=await fetch(`/api/digital-products?${params}`,{cache:'no-store'});
      const data=await response.json();
      if(!response.ok||!data.ok)throw new Error(data.error||'Could not load products.');
      setProducts(data.products||[]);
    }catch(e){setError(e instanceof Error?e.message:'Could not load products.');}
    finally{setLoading(false);}
  },[search,category]);

  useEffect(()=>{
    const initialSearch=new URLSearchParams(window.location.search).get('search');
    if(initialSearch)setSearch(initialSearch);
  },[]);

  useEffect(()=>{load();},[load]);

  // Keep the product dialog above the fixed mobile navigation and prevent the page behind it from scrolling.
  useEffect(()=>{
    if(!selected)return;
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow="hidden";
    const onKeyDown=(event:KeyboardEvent)=>{if(event.key==="Escape"&&!buying)setSelected(null);};
    window.addEventListener("keydown",onKeyDown);
    return()=>{document.body.style.overflow=previousOverflow;window.removeEventListener("keydown",onKeyDown);};
  },[selected,buying]);
  const categories=useMemo(()=>['All',...Array.from(new Set(products.map(p=>p.category).filter(Boolean))).sort()], [products]);
  const canCheckout=Boolean(selected?.available);
  const total=selected?selected.unitPriceNgn*quantity:0;

  const purchase=async()=>{
    if(!selected||!canCheckout)return;
    setBuying(true);setPurchaseError('');setPurchaseResult(null);
    try{
      const response=await fetch('/api/digital-products/purchase',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        productId:selected.id,quantity,transactionPin:pin,idempotencyKey:purchaseKey,buyerInfo,
      })});
      const data=await response.json();
      if(!response.ok||!data.ok)throw new Error(data.error||'Purchase could not be completed.');
      setPurchaseResult(data.order);
      setPin('');
      if(data.order?.status==='success')load();
    }catch(e){setPurchaseError(e instanceof Error?e.message:'Purchase failed.');}
    finally{setBuying(false);}
  };

  return <div className="mx-auto w-full min-w-0 max-w-5xl space-y-1 pb-2">
    <div className="flex flex-wrap items-center justify-between gap-1.5">
      <div className="space-y-0"><p className="text-[10px] font-semibold leading-3 text-blue-600">MEDERSUB STORE</p><h1 className="text-lg font-bold leading-5 text-gray-900">Digital Products</h1><p className="text-[11px] leading-3 text-gray-500">Premium digital products, delivered to your account.</p></div>
      <Link href="/dashboard/digital-products/orders" className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-gray-700">My orders</Link><button onClick={load} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-gray-700"><RefreshCw className={`h-3.5 w-3.5 ${loading?'animate-spin':''}`}/> Refresh</button>
    </div>
    <div className="flex flex-col gap-1.5 sm:flex-row">
      <div className="relative flex-1"><Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search digital products..." className="w-full rounded-lg border border-gray-200 bg-white py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-blue-500"/></div>
      <select value={category} onChange={e=>setCategory(e.target.value)} className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs">{categories.map(c=><option key={c}>{c}</option>)}</select>
    </div>
    {error&&<div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    {loading?<div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3">{Array.from({length:6}).map((_,i)=><div key={i} className="h-48 animate-pulse rounded-xl bg-gray-100"/>)}</div>
    :products.length===0?<div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center"><Package className="mx-auto h-9 w-9 text-gray-300"/><p className="mt-3 font-semibold text-gray-800">No products found</p><p className="mt-1 text-sm text-gray-500">Try another search or check back later.</p></div>
    :<div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 lg:grid-cols-4">{products.map(p=><button key={p.id} onClick={()=>{setSelected(p);setQuantity(1);setPurchaseResult(null);setPurchaseError('');setPin('');setBuyerInfo('');setPurchaseKey(crypto.randomUUID());}} className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-sm transition-all duration-150 active:scale-[0.99] active:bg-blue-50 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[3/2] bg-gray-50"><div className="absolute inset-0 flex items-center justify-center"><ShoppingBag className="h-7 w-7 text-gray-300"/></div>{p.imageUrl&&<img src={p.imageUrl} alt={p.name} loading="lazy" onError={e=>{e.currentTarget.style.display="none";}} className="absolute inset-0 h-full w-full object-contain"/>}
        {p.popularOnWeb&&<span className="absolute left-2 top-2 rounded-md bg-amber-400 px-1.5 py-0.5 text-[9px] font-bold text-gray-900">POPULAR</span>}
        <span className={`absolute bottom-2 left-2 rounded-md px-1.5 py-0.5 text-[9px] font-semibold ${p.available?'bg-emerald-100 text-emerald-700':'bg-red-100 text-red-700'}`}>{p.available?(p.unlimited?'In stock':`${p.stock} left`):'Out of stock'}</span>
      </div>
      <div className="flex flex-1 flex-col space-y-1 p-2"><p className="text-[10px] font-medium uppercase tracking-wide text-gray-400">{p.category}</p><h2 className="line-clamp-2 text-[11px] leading-4 font-semibold text-gray-900 sm:text-xs">{p.name}</h2>
        <div className="flex items-center gap-1 text-[9px] leading-3 text-gray-500">{p.deliveryType==='instant'?<Zap className="h-3 w-3 text-amber-500"/>:<Clock3 className="h-3 w-3 text-blue-500"/>}{p.deliveryType==='instant'?'Instant delivery':'Manual delivery'}{p.reviewCount>0&&<span className="ml-auto inline-flex items-center gap-1"><Star className="h-3 w-3 fill-amber-400 text-amber-400"/>{p.ratingAverage.toFixed(1)}</span>}</div>
        <div className="flex flex-wrap items-baseline gap-1"><span className="text-xs font-bold leading-4 text-blue-700">{money(p.unitPriceNgn)}</span>{p.hasDiscount&&p.originalPriceNgn>p.unitPriceNgn&&<span className="text-[9px] text-gray-400 line-through">{money(p.originalPriceNgn)}</span>}</div>
      </div>
    </button>)}</div>}
    {selected&&<div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto overscroll-contain bg-black/60 p-3 sm:p-4" onClick={()=>!buying&&setSelected(null)}><div role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()} className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-lg min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain rounded-2xl bg-white p-4 shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:p-5">
      <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase text-blue-600">{selected.category}</p><h2 className="mt-1 text-xl font-bold text-gray-900">{selected.name}</h2></div><button disabled={buying} onClick={()=>setSelected(null)} className="rounded-full bg-gray-100 px-3 py-1 text-sm">Close</button></div>
      <p className="mt-3 whitespace-pre-line text-sm leading-6 text-gray-600">{selected.description}</p>
      <div className="mt-4 rounded-xl bg-gray-50 p-4"><div className="flex justify-between"><span className="text-sm text-gray-500">Unit price</span><strong className="text-lg text-blue-700">{money(selected.unitPriceNgn)}</strong></div><p className="mt-2 text-xs text-gray-500">{selected.deliveryType==='instant'?'Instant supplier processing is requested after payment.':'This product requires manual supplier processing.'}</p></div>
      {(selected.buyerInfoRequired||selected.deliveryType==='manual')&&<div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"><strong>Manual fulfilment.</strong> {selected.buyerInfoPrompt||'Your order will be processed by our team after payment.'} You can track the order from My digital orders.</div>}
      {selected.termsAndConditions&&<div className="mt-3"><h3 className="text-sm font-semibold">Terms and conditions</h3><p className="mt-1 whitespace-pre-line text-sm text-gray-600">{selected.termsAndConditions}</p></div>}
      {selected.instructions&&<div className="mt-3"><h3 className="text-sm font-semibold">Product instructions</h3><p className="mt-1 whitespace-pre-line text-sm text-gray-600">{selected.instructions}</p></div>}
      {purchaseResult?<div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm"><div className="flex items-center gap-2 font-semibold text-gray-900">{purchaseResult.status==='success'?<CheckCircle2 className="h-5 w-5 text-emerald-600"/>:<Clock3 className="h-5 w-5 text-amber-600"/>}Order {purchaseResult.status}</div><p className="mt-2">Reference: <strong>{purchaseResult.reference}</strong></p><p>Paid: <strong>{money(purchaseResult.amountNgn)}</strong></p>{purchaseResult.message&&<p className="mt-2">{purchaseResult.message}</p>}{Boolean(purchaseResult.delivery)&&<pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-white p-3 text-xs">{JSON.stringify(purchaseResult.delivery,null,2)}</pre>}</div>
      :canCheckout?<div className="mt-4 space-y-3">{selected.buyerInfoRequired&&<label className="block text-sm font-medium text-gray-700">{selected.buyerInfoPrompt||'Required customer information'}<textarea value={buyerInfo} onChange={e=>setBuyerInfo(e.target.value)} maxLength={2000} rows={3} placeholder="Enter the requested information" className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"/><span className="mt-1 block text-xs font-normal text-gray-500">Only provide the information needed to fulfil this product.</span></label>}<label className="block text-sm font-medium text-gray-700">Quantity<div className="mt-1 flex items-center gap-3"><button type="button" onClick={()=>setQuantity(q=>Math.max(Math.max(1,selected.minQuantity),q-1))} className="h-10 w-10 rounded-lg border">−</button><span className="min-w-8 text-center font-semibold">{quantity}</span><button type="button" onClick={()=>setQuantity(q=>Math.min(selected.maxQuantity>0?selected.maxQuantity:100,selected.unlimited?100:Math.min(selected.stock||1,100),q+1))} className="h-10 w-10 rounded-lg border">+</button></div></label><div className="flex justify-between rounded-lg bg-gray-50 p-3 text-sm"><span>Total</span><strong>{money(total)}</strong></div><label className="block text-sm font-medium text-gray-700">Transaction PIN<input type="password" inputMode="numeric" maxLength={4} value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,'').slice(0,4))} placeholder="Enter 4-digit PIN" className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-3 tracking-[0.4em]"/></label>{purchaseError&&<p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{purchaseError}</p>}<button disabled={buying||pin.length!==4||(selected.buyerInfoRequired&&!buyerInfo.trim())} onClick={purchase} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white disabled:bg-gray-300">{buying?<><Loader2 className="h-4 w-4 animate-spin"/>Processing...</>:selected.deliveryType==='manual'||selected.buyerInfoRequired?`Place order · ${money(total)}`:`Pay ${money(total)}`}</button><p className="text-center text-[11px] text-gray-500">Your wallet is charged securely. Manual orders are fulfilled by the Medersub team.</p></div>
      :<button disabled className="mt-5 w-full rounded-xl bg-gray-300 px-4 py-3 font-semibold text-gray-600">{selected.available?'Automated checkout unavailable for this product':'Currently unavailable'}</button>}
    </div></div>}
  </div>;
}
