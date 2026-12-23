import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
const allowed = ['inlomax', 'smeapi', 'rapidbills', 'vtu_ng'];

export async function GET() {
  if (!await requireAdmin()) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { data, error } = await supabaseAdmin.rpc('supplier_provider_status');
  if (error) return NextResponse.json({ error: 'Unable to load supplier settings.' }, { status: 500 });
  return NextResponse.json({ providers: data || [] }, { headers: { 'Cache-Control': 'no-store' } });
}
export async function POST(request: Request) {
  if (!await requireAdmin()) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const body = await request.json();
    const id = String(body.providerId || '');
    const key = typeof body.apiKey === 'string' ? body.apiKey : null;
    if (!allowed.includes(id) || (key && key.length > 4096)) return NextResponse.json({ error: 'Invalid supplier settings.' }, { status: 400 });
    const { error } = await supabaseAdmin.rpc('save_supplier_provider_secret', { p_provider_id: id, p_api_key: key, p_enabled: body.enabled !== false });
    if (error) return NextResponse.json({ error: 'Could not save credentials. Enter an API key first.' }, { status: 400 });
    return NextResponse.json({ success: true, providerId: id }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
}
