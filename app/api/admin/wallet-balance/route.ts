import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireAdmin } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    const body = await req.json();
    const userId = String(body.userId || '').trim();
    const newBalance = Number(body.newBalance);
    const reason = String(body.reason || '').trim().slice(0, 300);
    if (!userId) return NextResponse.json({ error: 'Select a user.' }, { status: 400 });
    if (!Number.isFinite(newBalance) || newBalance < 0 || Math.round(newBalance * 100) !== newBalance * 100) {
      return NextResponse.json({ error: 'Enter a valid balance with up to 2 decimal places.' }, { status: 400 });
    }
    const { data, error } = await supabaseAdmin.rpc('admin_set_wallet_balance', {
      p_user_id: userId, p_new_balance: newBalance, p_admin_id: admin.id, p_reason: reason || null,
    });
    if (error) return NextResponse.json({ error: error.message || 'Could not update wallet balance.' }, { status: 400 });
    return NextResponse.json({ success: true, result: data });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Could not update wallet balance.' }, { status: 500 });
  }
}
