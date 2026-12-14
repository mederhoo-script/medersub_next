import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const BILLSTACK_API_BASE = 'https://api.billstack.co/v2/thirdparty';

export type BillStackBank = 'PROVIDUS' | '9PSB' | 'SAFEHAVEN' | 'BANKLY' | 'PALMPAY';

export async function getBillStackSecret(name: 'api_key' | 'webhook_secret' = 'api_key') {
  const { data, error } = await supabaseAdmin.rpc('get_billstack_secret', { p_name: name });
  if (error) throw new Error('BillStack credentials are not configured in Supabase Vault.');
  return typeof data === 'string' ? data.trim() : '';
}

export async function billStackFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const apiKey = await getBillStackSecret('api_key');
  if (!apiKey) throw new Error('BillStack API key has not been configured by an administrator.');

  const headers = new Headers(init.headers || {});
  headers.set('Accept', 'application/json');
  headers.set('Content-Type', 'application/json');
  headers.set('Authorization', `Bearer ${apiKey}`);

  const response = await fetch(`${BILLSTACK_API_BASE}/${path.replace(/^\/+/, '')}`, {
    ...init,
    headers,
    cache: 'no-store',
  });
  const raw = await response.text();
  let payload: any = null;
  try { payload = raw ? JSON.parse(raw) : null; } catch { payload = { message: raw }; }
  if (!response.ok || payload?.status === false) {
    throw new Error(payload?.message || `BillStack request failed (${response.status}).`);
  }
  return payload as T;
}

export async function verifyBillStackWebhook(rawBody: string, timestamp: string, signature: string) {
  const secret = (await getBillStackSecret('webhook_secret')) || (await getBillStackSecret('api_key'));
  if (!secret || !timestamp || !signature) return false;

  const timestampNumber = Number(timestamp);
  if (!Number.isFinite(timestampNumber)) return false;
  const timestampSeconds = timestampNumber > 1e12 ? timestampNumber / 1000 : timestampNumber;
  if (Math.abs(Date.now() / 1000 - timestampSeconds) > 300) return false;

  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`, 'utf8').digest('hex');
  const supplied = signature.trim().replace(/^sha256=/i, '');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(supplied, 'hex');
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

export function normalizeBillStackBank(value: unknown): BillStackBank | null {
  const bank = String(value || '').trim().toUpperCase();
  return ['PROVIDUS', '9PSB', 'SAFEHAVEN', 'BANKLY', 'PALMPAY'].includes(bank) ? bank as BillStackBank : null;
}
