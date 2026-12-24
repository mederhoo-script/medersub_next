import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { getBillamWallet } from '@/lib/vtu-providers';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
    if (!await requireAdmin()) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    try {
        const wallet = await getBillamWallet();
        if (wallet.status !== 'success') {
            return NextResponse.json({ status: 'error', message: (wallet as { message?: string }).message || 'Unable to load Billam wallet.' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
        }
        return NextResponse.json(wallet, { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } });
    } catch {
        return NextResponse.json({ status: 'error', message: 'Unable to load Billam wallet.' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
    }
}
