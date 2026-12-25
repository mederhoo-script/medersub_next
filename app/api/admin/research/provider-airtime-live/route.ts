import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function fetchJson(url: string, headers: Record<string, string>) {
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
    });
    const text = await response.text();
    let body: unknown;
    try { body = JSON.parse(text); } catch { body = text.slice(0, 12000); }
    return { http_status: response.status, body };
  } catch (error) {
    return { http_status: 0, error: error instanceof Error ? error.message : 'Request failed' };
  }
}

/**
 * Temporary, admin-only diagnostic. Fetches provider-owned endpoints directly.
 * It never returns credentials and never sends purchase requests.
 */
export async function GET(request: Request) {
  const suppliedToken = request.headers.get('authorization')?.replace(/^Bearer\\s+/i, '') || new URL(request.url).searchParams.get('token');
  const researchToken = process.env.TEMP_PROVIDER_RESEARCH_TOKEN;
  const tokenAuthorized = Boolean(researchToken && suppliedToken && suppliedToken === researchToken);
  if (!tokenAuthorized && !await requireAdmin()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const inlomaxKey = process.env.INLOMAX_API_KEY;
  const smeapiKey = process.env.SMEAPI_API_KEY;

  const { data: credentialRows, error: credentialError } =
    await supabaseAdmin.rpc('supplier_provider_credentials');

  const billamConfig = Array.isArray(credentialRows)
    ? credentialRows.find((row: any) => row?.provider_id === 'billam' && row?.enabled === true)
    : null;
  const billamKey = billamConfig?.secrets?.api_key;

  const [inlomax, smeAirtimeGet, smeDataPlans, billamAirtime] = await Promise.all([
    inlomaxKey
      ? fetchJson('https://inlomax.com/api/services', {
          Authorization: `Token ${inlomaxKey}`,
          Accept: 'application/json',
        })
      : Promise.resolve({ http_status: 0, error: 'INLOMAX_API_KEY is not configured' }),
    smeapiKey
      ? fetchJson('https://smeapi.com.ng/api/airtime/', {
          Authorization: `Token ${smeapiKey}`,
          Accept: 'application/json',
        })
      : Promise.resolve({ http_status: 0, error: 'SMEAPI_API_KEY is not configured' }),
    smeapiKey
      ? fetchJson('https://smeapi.com.ng/api/dataplans/', {
          Authorization: `Token ${smeapiKey}`,
          Accept: 'application/json',
        })
      : Promise.resolve({ http_status: 0, error: 'SMEAPI_API_KEY is not configured' }),
    billamKey
      ? fetchJson('https://billam.com.ng/api/reseller-airtime-networks.php', {
          Authorization: `Bearer ${billamKey}`,
          Accept: 'application/json',
        })
      : Promise.resolve({
          http_status: 0,
          error: credentialError
            ? 'Could not read Billam credentials from the supplier credential store'
            : 'No enabled Billam API key is configured in the supplier credential store',
        }),
  ]);

  return NextResponse.json({
    fetched_at: new Date().toISOString(),
    source: 'Direct provider APIs; no MederSub catalogue/proxy endpoints',
    purchase_requests_sent: false,
    providers: {
      inlomax: { endpoint: 'GET https://inlomax.com/api/services', ...inlomax },
      smeapi_airtime: { endpoint: 'GET https://smeapi.com.ng/api/airtime/', ...smeAirtimeGet },
      smeapi_data_catalogue: { endpoint: 'GET https://smeapi.com.ng/api/dataplans/', ...smeDataPlans },
      billam_airtime: { endpoint: 'GET https://billam.com.ng/api/reseller-airtime-networks.php', ...billamAirtime },
    },
  }, {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
    },
  });
}
