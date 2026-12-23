import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const names: Record<string, string> = { inlomax: 'Inlomax', smeapi: 'SMEAPI', rapidbills: 'RapidBills', vtu_ng: 'VTU.ng' };
type Offer = { id: string; name: string; network: string; size: number; days: number | null; family: string; price: number };

function rows(v: any, depth = 0): any[] {
  if (Array.isArray(v)) return v.filter((x) => x && typeof x === 'object');
  if (!v || typeof v !== 'object' || depth > 4) return [];
  for (const k of ['dataPlans', 'data_plans', 'plans', 'products', 'bundles', 'results', 'items', 'data', 'pricing']) {
    if (v[k] !== undefined) { const found = rows(v[k], depth + 1); if (found.length) return found; }
  }
  return [];
}
function normalize(id: string, payload: unknown, fallback?: string): Offer[] {
  return rows(payload).flatMap((p: any) => {
    const title = String(p.dataPlan ?? p.plan_name ?? p.name ?? p.title ?? p.bundle_name ?? p.description ?? '');
    const rawNet = String(p.network ?? p.network_name ?? p.operator ?? fallback ?? '').toUpperCase().replace(/[\s_-]+/g, '');
    const network = rawNet === '1' || rawNet.includes('MTN') ? 'MTN' : rawNet === '2' || rawNet.includes('GLO') ? 'GLO' : rawNet === '4' || rawNet.includes('AIRTEL') ? 'AIRTEL' : rawNet === '3' || rawNet.includes('T2') || rawNet.includes('9MOBILE') ? 'T2MOBILE' : rawNet;
    const match = (title + ' ' + String(p.data ?? p.size ?? p.volume ?? '')).match(/(\d+(?:\.\d+)?)\s*(GB|MB)\b/i);
    const size = Number(p.data_size_mb ?? p.size_mb) || (match ? Number(match[1]) * (match[2].toUpperCase() === 'GB' ? 1024 : 1) : 0);
    const price = Number(p.reseller_cost ?? p.cost_price ?? p.price ?? p.amount ?? p.selling_price);
    const duration = String(p.validity ?? p.duration ?? p.validity_text ?? '');
    const dayMatch = duration.match(/(\d+)\s*(day|days|week|weeks|month|months)/i);
    const days = Number(p.validity_days ?? p.days) || (dayMatch ? Number(dayMatch[1]) * (/week/i.test(dayMatch[2]) ? 7 : /month/i.test(dayMatch[2]) ? 30 : 1) : null);
    const rawFamily = String(p.plan_type ?? p.data_type ?? p.dataType ?? p.type ?? title).toUpperCase();
    const family = /CORPORATE[\s_-]*GIFT|\bCG\b/.test(rawFamily) ? 'CG' : /GIFT/.test(rawFamily) ? 'GIFTING' : /SME/.test(rawFamily) ? 'SME' : /DIRECT/.test(rawFamily) ? 'DIRECT' : rawFamily.trim() || 'OTHER';
    return network && size > 0 && price > 0 && Number.isFinite(price) ? [{ id, name: names[id] || id, network, size, days, family, price }] : [];
  });
}
async function getJson(url: string, key: string, scheme: 'Token' | 'Bearer' = 'Token') {
  const r = await fetch(url, { headers: { Authorization: scheme + ' ' + key, Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('Supplier API ' + r.status);
  return r.json();
}
async function fetchOffers(id: string, key: string): Promise<Offer[]> {
  if (id === 'inlomax') return normalize(id, await getJson('https://inlomax.com/api/services', key));
  if (id === 'smeapi') return normalize(id, await getJson('https://smeapi.com.ng/api/dataplans/', key));
  if (id === 'rapidbills') {
    const base = 'https://www.rapidbills.ng/api/reseller/v1';
    const result = await getJson(base + '/pricing/', key, 'Bearer');
    return normalize(id, result);
  }
  if (id === 'vtu_ng') {
    const nets = ['mtn', 'glo', 'airtel', 't2mobile'];
    const lists = await Promise.all(nets.map(async (n) => normalize(id, await getJson('https://api.vtu.ng/v1/bills/data-plans?network=' + n, key, 'Bearer'), n)));
    return lists.flat();
  }
  return [];
}
function compare(offers: Offer[]) {
  const known = new Map<string, Set<number>>();
  for (const o of offers) if (o.days !== null) {
    const k = [o.network, o.size, o.family].join('|'); const s = known.get(k) || new Set<number>(); s.add(o.days); known.set(k, s);
  }
  const grouped = new Map<string, Offer[]>();
  for (const item of offers) {
    const s = known.get([item.network, item.size, item.family].join('|'));
    const o = item.days === null && s?.size === 1 ? { ...item, days: [...s][0] } : item;
    const k = [o.network, o.size, o.days ?? 'unknown', o.family].join('|'); const list = grouped.get(k) || []; list.push(o); grouped.set(k, list);
  }
  return [...grouped.values()].map((list) => {
    const unique = new Map<string, Offer>();
    for (const o of list) if (!unique.has(o.id) || unique.get(o.id)!.price > o.price) unique.set(o.id, o);
    const all = [...unique.values()].sort((a, b) => a.id.localeCompare(b.id));
    const best = [...all].sort((a, b) => a.price - b.price)[0];
    return { network: best.network, data_size_mb: best.size, validity_days: best.days, plan_family: best.family, lowest_price: best.id, suppliers: all.map((o) => o.name), api_prices: all.map((o) => o.price), offers: all.length };
  }).sort((a, b) => a.network.localeCompare(b.network) || a.data_size_mb - b.data_size_mb || (a.validity_days ?? 9999) - (b.validity_days ?? 9999));
}

export async function GET() {
  if (!await requireAdmin()) return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  try {
    const { data, error } = await supabaseAdmin.rpc('supplier_provider_credentials');
    if (error) throw new Error('Credentials unavailable');
    const result = await Promise.all(((data || []) as { provider_id: string; api_key: string }[]).map(async (c) => {
      try { const offers = await fetchOffers(c.provider_id, c.api_key); return { provider_id: c.provider_id, provider_name: names[c.provider_id], status: 'success', plans: offers.length, offers }; }
      catch { return { provider_id: c.provider_id, provider_name: names[c.provider_id], status: 'failed', plans: 0, offers: [] as Offer[] }; }
    }));
    const offers = result.flatMap((r) => r.offers);
    return NextResponse.json({ fetched_at: new Date().toISOString(), providers: result.map(({ offers: _offers, ...r }) => r), groups: compare(offers), total_offers: offers.length }, { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate', Pragma: 'no-cache' } });
  } catch {
    return NextResponse.json({ error: 'Live supplier catalogues could not be loaded.' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
