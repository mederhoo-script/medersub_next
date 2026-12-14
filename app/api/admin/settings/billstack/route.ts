import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';

const DEFAULT_CONFIG = {
  enabled: false,
  autoProvidus: true,
  defaultBank: 'PROVIDUS',
  enabledBanks: ['PROVIDUS', '9PSB', 'SAFEHAVEN', 'BANKLY', 'PALMPAY'],
};

export async function GET() {
  if (!await requireAdmin()) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const [{ data }, { data: key }] = await Promise.all([
    supabaseAdmin.from('system_settings').select('value').eq('key', 'billstack_config').maybeSingle(),
    supabaseAdmin.rpc('get_billstack_secret', { p_name: 'api_key' }),
  ]);
  return NextResponse.json({
    config: { ...DEFAULT_CONFIG, ...(data?.value || {}) },
    apiKeyConfigured: Boolean(key),
  });
}

export async function POST(req: Request) {
  if (!await requireAdmin()) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const body = await req.json();
    if (body.apiKey) {
      const { error } = await supabaseAdmin.rpc('set_billstack_secret', { p_name: 'api_key', p_secret: String(body.apiKey).trim() });
      if (error) throw new Error(error.message);
    }
    if (body.webhookSecret) {
      const { error } = await supabaseAdmin.rpc('set_billstack_secret', { p_name: 'webhook_secret', p_secret: String(body.webhookSecret).trim() });
      if (error) throw new Error(error.message);
    }

    const { data: savedApiKey, error: keyLookupError } = await supabaseAdmin.rpc('get_billstack_secret', { p_name: 'api_key' });
    if (keyLookupError) throw new Error(keyLookupError.message);
    if (body.enabled === true && !savedApiKey) {
      return NextResponse.json({ error: 'Save your BillStack API key before enabling the integration.' }, { status: 400 });
    }

    const enabledBanks = Array.isArray(body.enabledBanks)
      ? body.enabledBanks.filter((bank: string) => ['PROVIDUS', '9PSB', 'SAFEHAVEN', 'BANKLY', 'PALMPAY'].includes(bank))
      : DEFAULT_CONFIG.enabledBanks;
    const defaultBank = ['PROVIDUS', '9PSB', 'SAFEHAVEN', 'BANKLY', 'PALMPAY'].includes(body.defaultBank) ? body.defaultBank : 'PROVIDUS';
    const config = {
      enabled: body.enabled === true,
      autoProvidus: body.autoProvidus !== false,
      defaultBank,
      enabledBanks: Array.from(new Set(['PROVIDUS', defaultBank, ...enabledBanks])),
    };
    const { error } = await supabaseAdmin.from('system_settings').upsert({
      key: 'billstack_config',
      value: config,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'key' });
    if (error) throw new Error(error.message);
    return NextResponse.json({ success: true, config, apiKeyConfigured: Boolean(savedApiKey) });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Unable to save BillStack settings.' }, { status: 500 });
  }
}
