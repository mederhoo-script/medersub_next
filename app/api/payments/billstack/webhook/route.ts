import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { verifyBillStackWebhook } from '@/lib/billstack';

export const dynamic = 'force-dynamic';

function maskAccountNumber(value: unknown) {
  const accountNumber = String(value || '');
  return accountNumber.length > 4 ? `******${accountNumber.slice(-4)}` : accountNumber || null;
}

function webhookLog(level: 'info' | 'warn' | 'error', requestId: string, message: string, details: Record<string, unknown> = {}) {
  const entry = { tag: 'BILLSTACK_WEBHOOK', requestId, message, ...details };
  if (level === 'error') console.error('[BILLSTACK_WEBHOOK]', entry);
  else if (level === 'warn') console.warn('[BILLSTACK_WEBHOOK]', entry);
  else console.info('[BILLSTACK_WEBHOOK]', entry);
}

function webhookResponse(requestId: string, status: number, body: Record<string, unknown>) {
  webhookLog(status >= 500 || status === 401 || status === 400 ? 'error' : 'info', requestId, 'Outgoing webhook HTTP response', {
    httpStatus: status,
    responseBody: body,
  });
  return NextResponse.json({ ...body, request_id: requestId }, { status });
}

export async function GET() {
  return NextResponse.json({ status: 'ok', provider: 'billstack', endpoint: 'webhook' }, { status: 200 });
}

export async function HEAD() {
  return new Response(null, { status: 200 });
}

export async function POST(req: Request) {
  const requestId = randomUUID();
  const startedAt = Date.now();
  const rawBody = await req.text();
  const timestamp = req.headers.get('x-wiaxy-timestamp') || '';
  const signature = req.headers.get('x-wiaxy-signature-256') || '';

  webhookLog('info', requestId, 'Incoming webhook request', {
    method: 'POST',
    contentType: req.headers.get('content-type'),
    bodyLength: rawBody.length,
    timestampHeaderPresent: Boolean(timestamp),
    signatureHeaderPresent: Boolean(signature),
  });

  let signatureValid = false;
  try {
    signatureValid = await verifyBillStackWebhook(rawBody, timestamp, signature);
  } catch (error) {
    webhookLog('error', requestId, 'Webhook signature verification threw an error', {
      error: error instanceof Error ? error.message : String(error),
    });
    return webhookResponse(requestId, 500, { error: 'Unable to verify webhook signature.' });
  }

  if (!signatureValid) {
    webhookLog('warn', requestId, 'Webhook rejected because signature verification failed');
    return webhookResponse(requestId, 401, { error: 'Invalid webhook signature.' });
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch (error) {
    webhookLog('error', requestId, 'Webhook body is not valid JSON', {
      error: error instanceof Error ? error.message : String(error),
      rawBodyPreview: rawBody.slice(0, 1000),
    });
    return webhookResponse(requestId, 400, { error: 'Invalid JSON payload.' });
  }

  const event = String(payload?.event || '').toUpperCase();
  const data = payload?.data || {};
  const transactionReference = String(data.reference || '').trim();
  const accountReference = String(data.merchant_reference || '').trim();
  const amount = Number(data.amount);

  webhookLog('info', requestId, 'Webhook payload parsed', {
    event,
    transactionType: String(data.type || ''),
    transactionReference,
    accountReference,
    amount: Number.isFinite(amount) ? amount : null,
    currency: data.currency || payload.currency || null,
    providerReference: data.wiaxy_ref || null,
    createdAt: data.created_at || null,
    accountNumber: maskAccountNumber(data?.account?.account_number),
    bankName: data?.account?.bank_name || null,
    payloadTopLevelKeys: Object.keys(payload || {}),
    dataKeys: Object.keys(data || {}),
  });

  if (!['PAYMENT_NOTIFICATION', 'PAYMENT_NOTIFIFICATION'].includes(event)) {
    webhookLog('warn', requestId, 'Webhook acknowledged but ignored: unsupported event', { event });
    return webhookResponse(requestId, 200, { received: true, ignored: true, reason: 'unsupported_event' });
  }
  if (String(data.type || '').toUpperCase() !== 'RESERVED_ACCOUNT_TRANSACTION') {
    webhookLog('warn', requestId, 'Webhook acknowledged but ignored: unsupported transaction type', {
      transactionType: String(data.type || ''),
    });
    return webhookResponse(requestId, 200, { received: true, ignored: true, reason: 'unsupported_transaction_type' });
  }

  if (!transactionReference || !accountReference || !Number.isFinite(amount) || amount <= 0) {
    webhookLog('error', requestId, 'Webhook rejected: required payment fields are missing or invalid', {
      hasTransactionReference: Boolean(transactionReference),
      hasAccountReference: Boolean(accountReference),
      amount: Number.isFinite(amount) ? amount : null,
    });
    return webhookResponse(requestId, 400, { error: 'Missing or invalid payment details.' });
  }

  const { data: account, error: accountError } = await supabaseAdmin.from('virtual_accounts')
    .select('user_id,account_reference,account_number,status,bank_code')
    .eq('provider', 'billstack').eq('account_reference', accountReference).maybeSingle();

  if (accountError) {
    webhookLog('error', requestId, 'Virtual account lookup failed', {
      error: accountError.message,
      accountReference,
      transactionReference,
    });
    return webhookResponse(requestId, 500, { error: 'Unable to resolve virtual account.' });
  }
  if (!account) {
    webhookLog('error', requestId, 'Payment references an unknown virtual account', {
      accountReference,
      transactionReference,
    });
    return webhookResponse(requestId, 503, { error: 'Virtual account not found. Please retry this notification.' });
  }
  if (account.status !== 'active') {
    webhookLog('error', requestId, 'Payment references an inactive virtual account', {
      accountReference,
      transactionReference,
      accountStatus: account.status,
    });
    return webhookResponse(requestId, 503, { error: 'Virtual account is not active. Please retry this notification.' });
  }

  const notifiedAccountNumber = String(data?.account?.account_number || '').trim();
  if (notifiedAccountNumber && notifiedAccountNumber !== String(account.account_number)) {
    webhookLog('error', requestId, 'Account number mismatch', {
      accountReference,
      transactionReference,
      notifiedAccountNumber: maskAccountNumber(notifiedAccountNumber),
      storedAccountNumber: maskAccountNumber(account.account_number),
    });
    return webhookResponse(requestId, 400, { error: 'Account number mismatch.' });
  }

  webhookLog('info', requestId, 'Virtual account matched; calling atomic wallet-credit function', {
    userId: account.user_id,
    accountReference,
    transactionReference,
    amount,
  });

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
    webhookLog('error', requestId, 'Atomic wallet credit function failed', {
      error: creditError.message,
      code: creditError.code || null,
      details: creditError.details || null,
      hint: creditError.hint || null,
      transactionReference,
      accountReference,
      amount,
    });
    return webhookResponse(requestId, 500, { error: 'Unable to process payment.' });
  }

  webhookLog('info', requestId, 'Atomic wallet-credit function returned', {
    transactionReference,
    accountReference,
    amount,
    rpcResult: result || null,
    durationMs: Date.now() - startedAt,
  });

  return webhookResponse(requestId, 200, { received: true, ...(result || {}) });
}
