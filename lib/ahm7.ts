import { supabaseAdmin } from '@/lib/supabase-admin';

export const AHM7_BASE_URL = 'https://api.ahm7official.store/v1';

export type Ahm7Product = {
  id: string; name: string; keyword?: string; description?: string; category?: string;
  imageUrl?: string; prices?: Record<string, number>; effectivePrices?: Record<string, number>;
  originalPrices?: Record<string, number>; inStock?: boolean; stock?: number; soldCount?: number;
  ratingAverage?: number; reviewCount?: number; unlimited?: boolean; deliveryType?: 'instant' | 'manual';
  buyerInfoRequired?: boolean; buyerInfoPrompt?: string; instructions?: string;
  termsAndConditions?: string; minQuantity?: number; maxQuantity?: number;
  bulkTiers?: Array<{minQty:number;percent:number;unitPrice:number}>;
  hasDiscount?: boolean; discountKind?: string | null; discountExpiresAt?: string | null;
  popularOnWeb?: boolean; isBundle?: boolean; plans?: unknown[];
};

export type Ahm7Config = {
  enabled: boolean;
  exchange_rate: number;
  markup_percent: number;
  currency: 'usdt';
};

export async function getAhm7Config(): Promise<Ahm7Config> {
  const { data } = await supabaseAdmin.from('system_settings').select('value').eq('key','ahm7_config').maybeSingle();
  const v = (data?.value || {}) as Partial<Ahm7Config>;
  return {
    enabled: v.enabled === true,
    exchange_rate: Number(v.exchange_rate || 0),
    markup_percent: Number(v.markup_percent || 0),
    currency: 'usdt',
  };
}

export async function getAhm7Key(): Promise<string | null> {
  const { data, error } = await supabaseAdmin.rpc('get_ahm7_secret');
  if (error) {
    console.error('[AHM7] Unable to read Vault credential:', error.message);
    return null;
  }
  return typeof data === 'string' && data ? data : null;
}

export class Ahm7ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly payload: any) {
    super(message);
    this.name = 'Ahm7ApiError';
  }
}

export async function ahm7Request<T>(path: string, init: RequestInit = {}, authenticated = false): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept','application/json');
  if (init.body) headers.set('Content-Type','application/json');
  if (authenticated) {
    const key = await getAhm7Key();
    if (!key) throw new Error('AHM7 API key is not configured.');
    headers.set('x-api-key', key);
  }
  const response = await fetch(`${AHM7_BASE_URL}${path}`, {
    ...init, headers, cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.ok === false) {
    const message = payload?.message || payload?.error || `AHM7 request failed (${response.status})`;
    throw new Ahm7ApiError(String(message), response.status, payload);
  }
  return payload as T;
}

export function unwrapAhm7Order(payload: any): Record<string, any> {
  return payload?.order && typeof payload.order === 'object' ? payload.order : payload;
}

export function ahm7OrderStatus(value: unknown): 'success' | 'failed' | 'pending' {
  const status = String(value || '').toLowerCase();
  if (['approved', 'success', 'completed', 'delivered'].includes(status)) return 'success';
  if (['failed', 'failure', 'error', 'rejected', 'cancelled', 'canceled'].includes(status)) return 'failed';
  return 'pending';
}

export function priceProduct(product: Ahm7Product, config: Ahm7Config) {
  const unitUsdt = Number(product.effectivePrices?.usdt ?? product.prices?.usdt ?? 0);
  const originalUsdt = Number(product.originalPrices?.usdt ?? product.prices?.usdt ?? unitUsdt);
  const costNgn = unitUsdt * config.exchange_rate;
  const sellingNgn = Math.ceil(costNgn * (1 + config.markup_percent / 100));
  const originalNgn = Math.ceil(originalUsdt * config.exchange_rate * (1 + config.markup_percent / 100));
  return { unitUsdt, costNgn, sellingNgn, originalNgn, profitNgn: sellingNgn - costNgn };
}

export function productAvailable(product: Ahm7Product) {
  return product.inStock !== false && (product.unlimited === true || Number(product.stock ?? 0) > 0);
}
