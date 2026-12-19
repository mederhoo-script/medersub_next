import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAdmin } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!await requireAdmin()) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const { data, error } = await supabaseAdmin
      .from('transactions')
      .select('id,user_id,type,amount,charged_amount,status,reference,service_type,meta,created_at,profiles(full_name,email)')
      .eq('provider', 'admin')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data || []);
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Unable to load wallet adjustments.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json();
    const userId = String(body.userId || '').trim();
    const action = String(body.action || '').toLowerCase();
    const amount = Number(body.amount);
    const note = String(body.note || '').trim().slice(0, 300);

    if (!userId) return NextResponse.json({ error: 'Select a user.' }, { status: 400 });
    if (!['credit', 'debit'].includes(action)) return NextResponse.json({ error: 'Choose credit or debit.' }, { status: 400 });
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Enter a valid whole amount in naira.' }, { status: 400 });
    }

    const reference = `ADM-${action.toUpperCase()}-${Date.now()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const { data, error } = await supabaseAdmin.rpc('process_admin_wallet_adjustment', {
      p_user_id: userId,
      p_amount: amount,
      p_action: action,
      p_reference: reference,
      p_admin_id: admin.id,
      p_note: note || null,
    });

    if (error) {
      const message = error.message || 'Wallet adjustment failed.';
      const status = /insufficient wallet balance|user not found|amount must|action must|references? required/i.test(message) ? 400 : 500;
      return NextResponse.json({ error: message }, { status });
    }

    return NextResponse.json({ success: true, result: data });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Wallet adjustment failed.' }, { status: 500 });
  }
}
