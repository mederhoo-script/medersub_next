import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { ahm7Request, getAhm7Config, getAhm7Key } from '@/lib/ahm7';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!await requireAdmin()) return NextResponse.json({error:'Forbidden'}, {status:403});
  const config = await getAhm7Config();
  return NextResponse.json({...config, key_configured: Boolean(await getAhm7Key())});
}

export async function POST(req: Request) {
  if (!await requireAdmin()) return NextResponse.json({error:'Forbidden'}, {status:403});
  try {
    const body = await req.json();
    const exchangeRate = Number(body.exchange_rate);
    const markup = Number(body.markup_percent);
    if (!Number.isFinite(exchangeRate) || exchangeRate <= 0 || exchangeRate > 10000000) {
      return NextResponse.json({error:'Enter a valid USDT to NGN exchange rate.'},{status:400});
    }
    if (!Number.isFinite(markup) || markup < 0 || markup > 500) {
      return NextResponse.json({error:'Markup must be between 0 and 500%.'},{status:400});
    }
    const config = {enabled:body.enabled === true, exchange_rate:exchangeRate, markup_percent:markup, currency:'usdt'};
    const {error:saveError} = await supabaseAdmin.from('system_settings').upsert(
      {key:'ahm7_config',value:config,updated_at:new Date().toISOString()},{onConflict:'key'}
    );
    if (saveError) throw saveError;
    if (typeof body.api_key === 'string' && body.api_key.trim()) {
      const {error:keyError} = await supabaseAdmin.rpc('set_ahm7_secret',{p_secret:body.api_key.trim()});
      if (keyError) throw keyError;
    }
    return NextResponse.json({ok:true, key_configured:Boolean(await getAhm7Key())});
  } catch(error) {
    console.error('[AHM7 admin settings]',error);
    return NextResponse.json({error:error instanceof Error ? error.message : 'Unable to save AHM7 settings.'},{status:500});
  }
}

export async function PUT() {
  if (!await requireAdmin()) return NextResponse.json({error:'Forbidden'},{status:403});
  try {
    const [health,wallet] = await Promise.all([
      ahm7Request<{ok:boolean;version?:string}>('/health'),
      ahm7Request<{ok:boolean;balances?:{crypto?:number}}>('/wallet',{},true),
    ]);
    return NextResponse.json({ok:true,health,wallet});
  } catch(error) {
    return NextResponse.json({ok:false,error:error instanceof Error ? error.message : 'Connection test failed.'},{status:502});
  }
}
