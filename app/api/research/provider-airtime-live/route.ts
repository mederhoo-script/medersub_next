import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function fetchJson(url: string, headers: Record<string, string>) {
  try {
    const response = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(20000) });
    const raw = await response.text();
    let body: unknown;
    try { body = JSON.parse(raw); } catch { body = raw.slice(0, 12000); }
    return { http_status: response.status, body };
  } catch (error) {
    return { http_status: 0, error: error instanceof Error ? error.message : 'Request failed' };
  }
}

export async function GET(request: Request) {
  const suppliedToken = new URL(request.url).searchParams.get('token');
  const expectedToken = process.env.TEMP_PROVIDER_RESEARCH_TOKEN;
  if (!expectedToken || !suppliedToken || suppliedToken !== expectedToken) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data: credentials, error: credentialError } = await supabaseAdmin.rpc('supplier_provider_credentials');
  const billam = Array.isArray(credentials)
    ? credentials.find((row: any) => row?.provider_id === 'billam' && row?.enabled === true)
    : null;
  const billamKey = billam?.secrets?.api_key;
  const inlomaxKey = process.env.INLOMAX_API_KEY;
  const smeapiKey = process.env.SMEAPI_API_KEY;

  const [inlomax, smeAirtimeGet, smeDataPlans, billamAirtime] = await Promise.all([
    inlomaxKey ? fetchJson('https://inlomax.com/api/services', { Authorization: `Token ${inlomaxKey}`, Accept: 'application/json' }) : Promise.resolve({ http_status: 0, error: 'Inlomax key missing' }),
    smeapiKey ? fetchJson('https://smeapi.com.ng/api/airtime/', { Authorization: `Token ${smeapiKey}`, Accept: 'application/json' }) : Promise.resolve({ http_status: 0, error: 'SMEAPI key missing' }),
    smeapiKey ? fetchJson('https://smeapi.com.ng/api/dataplans/', { Authorization: `Token ${smeapiKey}`, Accept: 'application/json' }) : Promise.resolve({ http_status: 0, error: 'SMEAPI key missing' }),
    billamKey ? fetchJson('https://billam.com.ng/api/reseller-airtime-networks.php', { Authorization: `Bearer ${billamKey}`, Accept: 'application/json' }) : Promise.resolve({ http_status: 0, error: credentialError ? 'Supplier credential lookup failed' : 'Enabled Billam key not found' }),
  ]);

  return NextResponse.json({
    fetched_at: new Date().toISOString(),
    source: 'Direct provider endpoints',
    purchase_requests_sent: false,
    providers: {
      inlomax: { endpoint: 'GET https://inlomax.com/api/services', ...inlomax },
      smeapi_airtime: { endpoint: 'GET https://smeapi.com.ng/api/airtime/', ...smeAirtimeGet },
      smeapi_data_catalogue: { endpoint: 'GET https://smeapi.com.ng/api/dataplans/', ...smeDataPlans },
      billam_airtime: { endpoint: 'GET https://billam.com.ng/api/reseller-airtime-networks.php', ...billamAirtime },
    },
  }, { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate', Pragma: 'no-cache' } });
}
