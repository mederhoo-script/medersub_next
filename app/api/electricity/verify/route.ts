import { NextResponse } from 'next/server';
import { inlomax } from '@/lib/inlomax';
import { normalizeVtuProviderConfig, selectVtuProvider, validateBillamMeter } from '@/lib/vtu-providers';
import { supabaseAdmin } from '@/lib/supabase-admin';

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { serviceID, meterNum, meterType, network } = body;

        if (!serviceID || !meterNum || !meterType) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        const { data: setting } = await supabaseAdmin.from('system_settings').select('value').eq('key', 'vtu_provider_config').maybeSingle();
        const provider = selectVtuProvider(normalizeVtuProviderConfig(setting?.value), 'ELECTRICITY', network);
        const response = provider === 'billam'
            ? await validateBillamMeter(String(network || serviceID), meterNum, Number(meterType))
            : await inlomax.validateMeter(meterNum, serviceID, Number(meterType));

        if (response.status !== 'success') {
            return NextResponse.json({ error: response.message || 'Validation failed' }, { status: 400 });
        }

        return NextResponse.json({
            success: true,
            data: response.data || response // provider validation details
        });

    } catch (error: any) {
        console.error('Meter Validation Error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
