import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAdmin } from '@/lib/admin-auth';

export async function GET(req: Request) {
  try {
    if (!await requireAdmin()) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const userId = new URL(req.url).searchParams.get('userId');
    if (!userId) return NextResponse.json({ error: 'User ID required' }, { status: 400 });

    const { data, error } = await supabaseAdmin.from('virtual_accounts')
      .select('id,user_id,provider,account_reference,account_number,account_name,bank_name,bank_code,status,created_at')
      .eq('user_id', userId).order('created_at', { ascending: true });
    if (error) throw error;
    return NextResponse.json({ accounts: data || [] });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Unable to load virtual accounts.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    if (!await requireAdmin()) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    const accountId = String(body.accountId || '');
    if (!accountId) return NextResponse.json({ error: 'Virtual account ID required' }, { status: 400 });
    if (body.providerClosureConfirmed !== true) {
      return NextResponse.json({
        error: 'Close or deactivate this account with its provider first. The available provider APIs do not support remote deletion for every provider. Confirm external closure before removing the local record.'
      }, { status: 409 });
    }

    const { data: account, error: lookupError } = await supabaseAdmin.from('virtual_accounts')
      .select('id,provider,account_number,user_id').eq('id', accountId).maybeSingle();
    if (lookupError) throw lookupError;
    if (!account) return NextResponse.json({ error: 'Virtual account not found.' }, { status: 404 });

    const { error } = await supabaseAdmin.from('virtual_accounts').delete().eq('id', accountId);
    if (error) throw error;
    return NextResponse.json({ success: true, removed: { provider: account.provider, accountNumber: account.account_number } });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Unable to remove virtual account.' }, { status: 500 });
  }
}
