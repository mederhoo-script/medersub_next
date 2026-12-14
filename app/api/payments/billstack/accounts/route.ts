import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { billStackFetch, normalizeBillStackBank, type BillStackBank } from '@/lib/billstack';

export const dynamic = 'force-dynamic';

async function currentUser() {
  const store = await cookies();
  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: {
      getAll: () => store.getAll(),
      setAll: (items) => items.forEach(({ name, value, options }) => store.set(name, value, options)),
    } },
  );
  const { data, error } = await client.auth.getUser();
  return { user: data.user, error };
}

async function getConfig() {
  const { data } = await supabaseAdmin.from('system_settings').select('value').eq('key', 'billstack_config').maybeSingle();
  return (data?.value || {}) as {
    enabled?: boolean;
    enabledBanks?: string[];
    autoProvidus?: boolean;
    defaultBank?: string;
  };
}

function splitName(fullName: string, fallback: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { firstName: 'Medersub', lastName: fallback };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') || fallback };
}

async function loadAccounts(userId: string) {
  const { data, error } = await supabaseAdmin.from('virtual_accounts').select('id,user_id,provider,account_reference,account_number,account_name,bank_name,bank_code,status,created_at')
    .eq('user_id', userId).eq('provider', 'billstack').order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

async function provision(user: { id: string; email?: string | null; phone?: string | null; fullName: string }, bank: BillStackBank, bvn?: string) {
  const existing = await supabaseAdmin.from('virtual_accounts').select('*').eq('user_id', user.id).eq('provider', 'billstack').eq('bank_code', bank).maybeSingle();
  if (existing.error) throw new Error(existing.error.message);

  if (existing.data) {
    if (bank === 'PALMPAY' && existing.data.status !== 'active' && bvn) {
      const kyc = await billStackFetch<any>('upgradeVirtualAccount/', {
        method: 'POST',
        body: JSON.stringify({ customer: user.email, bvn }),
      });
      if (kyc?.status !== true) throw new Error(kyc?.message || 'PalmPay BVN verification failed.');
      const { data, error } = await supabaseAdmin.from('virtual_accounts').update({ status: 'active' }).eq('id', existing.data.id).select('*').single();
      if (error) throw new Error(error.message);
      return data;
    }
    return existing.data;
  }

  if (bank === 'PALMPAY' && (!bvn || !/^\d{11}$/.test(bvn))) {
    throw new Error('Enter your 11-digit BVN to generate a PalmPay account. BillStack currently documents BVN verification for this step.');
  }
  if (!user.email) throw new Error('Your account must have an email address before generating a virtual account.');
  if (!user.phone) throw new Error('Add a valid phone number to your profile before generating a virtual account.');

  const { firstName, lastName } = splitName(user.fullName, user.id.slice(0, 6));
  const rawPhone = String(user.phone || '').replace(/\D/g, '');
  const normalizedPhone = rawPhone.startsWith('234') && rawPhone.length === 13 ? `0${rawPhone.slice(3)}` : rawPhone.length === 10 ? `0${rawPhone}` : rawPhone;
  if (!/^0\d{10}$/.test(normalizedPhone)) throw new Error('Add a valid 11-digit Nigerian phone number to your profile before generating a virtual account.');
  const merchantReference = `ms-${user.id.replace(/-/g, '').slice(0, 20)}-${bank.toLowerCase()}`;
  const response = await billStackFetch<any>('generateVirtualAccount/', {
    method: 'POST',
    body: JSON.stringify({
      reference: merchantReference,
      email: user.email,
      phone: normalizedPhone,
      firstName,
      lastName,
      bank,
    }),
  });

  const account = response?.data?.account?.[0];
  if (!response?.status || !account?.account_number || !account?.account_name || !account?.bank_name) {
    throw new Error(response?.message || 'BillStack returned an incomplete virtual account response.');
  }

  let accountStatus = 'active';
  if (bank === 'PALMPAY') {
    try {
      const kyc = await billStackFetch<any>('upgradeVirtualAccount/', {
        method: 'POST',
        body: JSON.stringify({ customer: user.email, bvn }),
      });
      if (kyc?.status !== true) throw new Error(kyc?.message || 'PalmPay BVN verification failed.');
    } catch (error) {
      accountStatus = 'pending_kyc';
      console.error('[billstack] PalmPay account created but KYC upgrade is pending:', error);
    }
  }

  const row = {
    user_id: user.id,
    provider: 'billstack',
    account_reference: merchantReference,
    account_number: String(account.account_number),
    account_name: String(account.account_name),
    bank_name: String(account.bank_name),
    bank_code: bank,
    currency: 'NGN',
    status: accountStatus,
    raw_response: response,
  };
  const { data, error } = await supabaseAdmin.from('virtual_accounts').insert(row).select('*').single();
  if (error) {
    if (error.code === '23505') {
      const { data: saved } = await supabaseAdmin.from('virtual_accounts').select('*').eq('user_id', user.id).eq('provider', 'billstack').eq('bank_code', bank).maybeSingle();
      if (saved) return saved;
    }
    throw new Error(error.message);
  }
  return data;
}

export async function GET() {
  try {
    const { user, error } = await currentUser();
    if (error || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const config = await getConfig();
    if (!config.enabled) return NextResponse.json({ error: 'BillStack virtual accounts are not enabled yet.' }, { status: 503 });

    const { data: profile, error: profileError } = await supabaseAdmin.from('profiles').select('full_name,phone').eq('id', user.id).maybeSingle();
    if (profileError) throw new Error(profileError.message);

    const defaultBank = normalizeBillStackBank(config.defaultBank) || 'PROVIDUS';
    if (config.autoProvidus !== false && (config.enabledBanks || ['PROVIDUS']).includes(defaultBank)) {
      await provision({
        id: user.id,
        email: user.email,
        phone: profile?.phone || user.phone || null,
        fullName: profile?.full_name || user.user_metadata?.full_name || user.email || 'Medersub User',
      }, defaultBank);
    }

    return NextResponse.json({ accounts: await loadAccounts(user.id), autoProvidus: config.autoProvidus !== false, defaultBank, enabledBanks: config.enabledBanks || ['PROVIDUS'] });
  } catch (error: any) {
    console.error('[billstack-accounts] GET failed:', error?.message || error);
    return NextResponse.json({ error: error?.message || 'Unable to load BillStack accounts.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { user, error } = await currentUser();
    if (error || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const config = await getConfig();
    if (!config.enabled) return NextResponse.json({ error: 'BillStack virtual accounts are not enabled yet.' }, { status: 503 });

    const body = await req.json().catch(() => ({}));
    const bank = normalizeBillStackBank(body.bank);
    if (!bank) return NextResponse.json({ error: 'Select a supported bank.' }, { status: 400 });
    const enabledBanks = config.enabledBanks || ['PROVIDUS'];
    if (!enabledBanks.includes(bank)) return NextResponse.json({ error: 'This bank is currently unavailable.' }, { status: 403 });

    const { data: profile, error: profileError } = await supabaseAdmin.from('profiles').select('full_name,phone').eq('id', user.id).maybeSingle();
    if (profileError) throw new Error(profileError.message);
    const account = await provision({
      id: user.id,
      email: user.email,
      phone: profile?.phone || user.phone || null,
      fullName: profile?.full_name || user.user_metadata?.full_name || user.email || 'Medersub User',
    }, bank, String(body.bvn || '').replace(/\D/g, ''));

    return NextResponse.json({ virtualAccount: account, accounts: await loadAccounts(user.id) });
  } catch (error: any) {
    console.error('[billstack-accounts] POST failed:', error?.message || error);
    return NextResponse.json({ error: error?.message || 'Unable to create BillStack account.' }, { status: 400 });
  }
}
