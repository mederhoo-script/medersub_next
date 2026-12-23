import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const names: Record<string,string> = { billam:'Billam', inlomax:'Inlomax', meledata:'MELE DATA', rapidbills:'RapidBills', smeapi:'SMEAPI' };
type Config = { provider_id:string; catalogue_url:string; secondary_catalogue_url:string|null; auth_scheme:string; source_kind:string; secrets:Record<string,string>; enabled:boolean };
type Offer = { id:string; name:string; network:string; size:number; days:number|null; family:string; price:number };

function rows(v:any, depth=0):any[] {
  if (Array.isArray(v)) return v.filter((x)=>x && typeof x==='object');
  if (!v || typeof v!=='object' || depth>4) return [];
  for (const k of ['dataPlans','data_plans','plans','products','bundles','results','items','data','pricing']) {
    if (v[k]!==undefined) { const found=rows(v[k],depth+1); if(found.length) return found; }
  }
  return [];
}
function normalize(id:string,payload:unknown):Offer[] {
  return rows(payload).flatMap((p:any)=>{
    const title=String(p.dataPlan??p.plan_name??p.planName??p.product_name??p.name??p.title??p.bundle_name??p.description??'');
    const raw=String(p.network??p.network_name??p.operator??p.provider_name??p.biller??'').toUpperCase().replace(/[\s_-]+/g,'');
    const network=raw==='1'||raw.includes('MTN')?'MTN':raw==='2'||raw.includes('GLO')?'GLO':raw==='4'||raw.includes('AIRTEL')?'AIRTEL':raw==='3'||raw.includes('T2')||raw.includes('9MOBILE')?'T2MOBILE':raw;
    const match=(title+' '+String(p.data??p.size??p.volume??p.bundle??'')).match(/(\d+(?:\.\d+)?)\s*(GB|MB)\b/i);
    const size=Number(p.data_size_mb??p.dataSizeMb??p.size_mb)|| (match?Number(match[1])*(match[2].toUpperCase()==='GB'?1024:1):0);
    const price=Number(p.reseller_cost??p.cost_price??p.price??p.amount??p.selling_price??p.sellingPrice);
    const duration=String(p.validity??p.duration??p.validity_text??p.expiry??p.days??'');
    const dm=duration.match(/(\d+)\s*(day|days|d|week|weeks|month|months)/i);
    const days=Number(p.validity_days??p.validityDays) || (dm?Number(dm[1])*(/week/i.test(dm[2])?7:/month/i.test(dm[2])?30:1):null);
    const rawFamily=String(p.plan_type??p.planType??p.data_type??p.dataType??p.type??p.category??title).toUpperCase();
    const family=/CORPORATE[\s_-]*GIFT|\bCG\b/.test(rawFamily)?'CG':/GIFT/.test(rawFamily)?'GIFTING':/SME/.test(rawFamily)?'SME':/DIRECT/.test(rawFamily)?'DIRECT':rawFamily.replace(/[^A-Z0-9]+/g,' ').trim()||'OTHER';
    return network&&size>0&&Number.isFinite(price)&&price>0?[{id,name:names[id]||id,network,size,days,family,price}]:[];
  });
}
async function requestCatalogue(url:string,config:Config) {
  const headers:Record<string,string>={Accept:'application/json'};
  const key=config.secrets?.api_key;
  if(key && ['Token','Bearer'].includes(config.auth_scheme)) headers.Authorization=config.auth_scheme+' '+key;
  else if(key && config.auth_scheme) headers[config.auth_scheme]=key;
  if(config.secrets?.public_key) headers['X-Public-Key']=config.secrets.public_key;
  if(config.secrets?.client_id) headers['X-Client-Id']=config.secrets.client_id;
  if(config.secrets?.client_secret) headers['X-Client-Secret']=config.secrets.client_secret;
  const response=await fetch(url,{headers,cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!response.ok) throw new Error('Supplier API '+response.status);
  return response.json();
}
async function fetchOffers(config:Config):Promise<Offer[]> {
  if(!config.catalogue_url) return [];
  const primary=requestCatalogue(config.catalogue_url,config);
  const secondary=config.secondary_catalogue_url?requestCatalogue(config.secondary_catalogue_url,config):Promise.resolve(null);
  const [a,b]=await Promise.all([primary,secondary]);
  const second=b?normalize(config.provider_id,b):[];
  return second.length?second:normalize(config.provider_id,a);
}
function compare(offers:Offer[]) {
  const known=new Map<string,Set<number>>();
  for(const o of offers) if(o.days!==null) { const k=[o.network,o.size,o.family].join('|'); const s=known.get(k)||new Set<number>(); s.add(o.days); known.set(k,s); }
  const grouped=new Map<string,Offer[]>();
  for(const item of offers) {
    const s=known.get([item.network,item.size,item.family].join('|'));
    const o=item.days===null&&s?.size===1?{...item,days:[...s][0]}:item;
    const k=[o.network,o.size,o.days??'unknown',o.family].join('|'); const list=grouped.get(k)||[]; list.push(o); grouped.set(k,list);
  }
  return [...grouped.values()].map((list)=>{
    const unique=new Map<string,Offer>();
    for(const o of list) if(!unique.has(o.id)||unique.get(o.id)!.price>o.price) unique.set(o.id,o);
    const all=[...unique.values()].sort((a,b)=>a.id.localeCompare(b.id));
    const best=[...all].sort((a,b)=>a.price-b.price)[0];
    return {network:best.network,data_size_mb:best.size,validity_days:best.days,plan_family:best.family,lowest_price:best.id,suppliers:all.map((o)=>o.name),api_prices:all.map((o)=>o.price),offers:all.length};
  }).sort((a,b)=>a.network.localeCompare(b.network)||a.data_size_mb-b.data_size_mb||(a.validity_days??9999)-(b.validity_days??9999)||a.plan_family.localeCompare(b.plan_family));
}

export async function GET() {
  if(!await requireAdmin()) return NextResponse.json({error:'Forbidden'},{status:403,headers:{'Cache-Control':'no-store'}});
  try {
    const {data,error}=await supabaseAdmin.rpc('supplier_provider_credentials');
    if(error) throw new Error('Supplier credentials unavailable');
    const configs=(data||[]) as Config[];
    const result=await Promise.all(configs.filter((c)=>c.catalogue_url&&!String(c.source_kind).includes('sandbox')).map(async(c)=>{
      try { const offers=await fetchOffers(c); return {provider_id:c.provider_id,provider_name:names[c.provider_id]||c.provider_id,status:'success',plans:offers.length,offers}; }
      catch { return {provider_id:c.provider_id,provider_name:names[c.provider_id]||c.provider_id,status:'failed',plans:0,offers:[] as Offer[]}; }
    }));
    const offers=result.flatMap((r)=>r.offers);
    return NextResponse.json({fetched_at:new Date().toISOString(),providers:result.map(({offers:_offers,...r})=>r),groups:compare(offers),total_offers:offers.length},{headers:{'Cache-Control':'no-store, no-cache, must-revalidate, proxy-revalidate',Pragma:'no-cache',Expires:'0'}});
  } catch {
    return NextResponse.json({error:'Live supplier catalogues could not be loaded.'},{status:502,headers:{'Cache-Control':'no-store'}});
  }
}
