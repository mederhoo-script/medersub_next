import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { verifyBillStackWebhook } from '@/lib/billstack';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ status: 'ok', provider: 'billstack', endpoint: 'webhook' }, { status: 200 });
}

export async function HEAD() {
  return new Response(null, { status: 200 });
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const timestamp = req.headers.get('x-wiaxy-timestamp') || '';
  const signature = req.headers.get('x-wiaxy-signature-256') || '';

  if (!await verifyBillStackWebhook(rawBody, timestamp, signature)) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 401 });
  }

  let payload: any;
  try { payload = JSON.parse(rawBody); } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const event = String(payload?.event || '').toUpperCase();
  const data = payload?.data || {};
  if (!['PAYMENT_NOTIFICATION', 'PAYMENT_NOTIFIFICATION'].includes(event)) {
    return NextResponse.json({ received: true, ignored: true }, { status: 200 });
  }
  if (String(data.type || '').toUpperCase() !== 'RESERVED_ACCOUNT_TRANSACTION') {
    return NextResponse.json({ received: true, ignored: true }, { status: 200 });
  }

  const transactionReference = String(data.reference || '').trim();
  const accountReference = String(data.merchant_reference || '').trim();
  const amount = Number(data.amount);
  if (!transactionReference || !accountReference || !Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: 'Missing or invalid payment details.' }, { status: 400 });
  }

  const { data: account, error: accountError } = await supabaseAdmin.from('virtual_accounts')
    .select('user_id,account_reference,account_number,status,bank_code')
    .eq('provider', 'billstack').eq('account_reference', accountReference).maybeSingle();
  if (accountError) {
    console.error('[billstack-webhook] Virtual account lookup failed:', accountError.message, { accountReference, transactionReference });
    return NextResponse.json({ error: 'Unable to resolve virtual account.' }, { status: 500 });
  }
  if (!account) {
    // Do not acknowledge a payment we cannot map to a Medersub user.
    // BillStack retries non-2xx webhook deliveries, allowing temporary account-sync issues to recover.
    console.error('[billstack-webhook] Payment references an unknown virtual account:', { accountReference, transactionReference });
    return NextResponse.json({ error: 'Virtual account not found. Please retry this notification.' }, { status: 503 });
  }
  if (account.status !== 'active') {
    console.error('[billstack-webhook] Payment references an inactive virtual account:', { accountReference, transactionReference, accountStatus: account.status });
    return NextResponse.json({ error: 'Virtual account is not active. Please retry this notification.' }, { status: 503 });
  }

  const notifiedAccountNumber = String(data?.account?.account_number || '').trim();
  if (notifiedAccountNumber && notifiedAccountNumber !== String(account.account_number)) {
    return NextResponse.json({ error: 'Account number mismatch.' }, { status: 400 });
  }

  const { data: result, error: creditError } = await supabaseAdmin.rpc('process_billstack_deposit', {
    p_user_id: account.user_id,
    p_amount: amount,
    p_transaction_reference: transactionReference,
    p_account_reference: accountReference,
    p_currency: 'NGN',
    p_payload: {
      event,
      type: data.type,
      reference: transactionReference,
      merchant_reference: accountReference,
      wiaxy_ref: data.wiaxy_ref || null,
      amount,
      created_at: data.created_at || null,
      account: { account_number: notifiedAccountNumber || null, bank_name: data?.account?.bank_name || null },
    },
  });
  if (creditError) {
    console.error('[billstack-webhook] Atomic wallet credit failed:', creditError.message);
    return NextResponse.json({ error: 'Unable to process payment.' }, { status: 500 });
  }
  return NextResponse.json({ received: true, ...(result || {}) }, { status: 200 });
}
