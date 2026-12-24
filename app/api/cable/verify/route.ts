import { NextResponse } from 'next/server';
import { inlomax } from '@/lib/inlomax';
import { normalizeVtuProviderConfig, selectVtuProvider, validateBillamCable } from '@/lib/vtu-providers';
import { supabaseAdmin } from '@/lib/supabase-admin';

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { serviceID, iucNum, network } = body;

        if (!serviceID || !iucNum) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        const { data: setting } = await supabaseAdmin.from('system_settings').select('value').eq('key', 'vtu_provider_config').maybeSingle();
        const provider = selectVtuProvider(normalizeVtuProviderConfig(setting?.value), 'CABLE', network);
        const response = provider === 'billam'
            ? await validateBillamCable(String(network || ''), iucNum)
            : await inlomax.validateCable(iucNum, serviceID);

        if (response.status !== 'success') {
            return NextResponse.json({ error: response.message || 'Validation failed' }, { status: 400 });
        }

        return NextResponse.json({
            success: true,
            data: response.data || response // provider validation details
        });

    } catch (error: any) {
        console.error('Cable Validation Error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
