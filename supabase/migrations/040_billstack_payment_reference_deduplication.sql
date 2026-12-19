-- BillStack's merchant-facing reference can repeat across separate payments.
-- Use Wiaxy's per-payment reference as the idempotency key instead.
CREATE OR REPLACE FUNCTION public.process_billstack_deposit(
  p_user_id uuid,
  p_amount numeric,
  p_transaction_reference text,
  p_account_reference text,
  p_currency text,
  p_payload jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  existing_id uuid;
  next_balance numeric;
  payment_reference text;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'BillStack deposit amount must be positive';
  END IF;
  IF upper(COALESCE(p_currency, 'NGN')) <> 'NGN' THEN
    RAISE EXCEPTION 'Unsupported BillStack deposit currency';
  END IF;
  IF COALESCE(trim(p_transaction_reference), '') = '' OR COALESCE(trim(p_account_reference), '') = '' THEN
    RAISE EXCEPTION 'BillStack references are required';
  END IF;

  -- wiaxy_ref identifies the individual payment. Keep the old reference as
  -- a fallback for older payloads that do not contain wiaxy_ref.
  payment_reference := COALESCE(
    NULLIF(trim(p_payload->>'wiaxy_ref'), ''),
    trim(p_transaction_reference)
  );

  PERFORM pg_advisory_xact_lock(hashtext('billstack:' || payment_reference));

  IF NOT EXISTS (
    SELECT 1 FROM public.virtual_accounts
    WHERE user_id = p_user_id
      AND provider = 'billstack'
      AND account_reference = p_account_reference
      AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'BillStack account reference does not belong to this user';
  END IF;

  SELECT id INTO existing_id
  FROM public.transactions
  WHERE provider = 'billstack'
    AND provider_ref = payment_reference
  LIMIT 1;

  IF existing_id IS NOT NULL THEN
    SELECT balance INTO next_balance FROM public.wallets WHERE user_id = p_user_id;
    RETURN jsonb_build_object('status', 'duplicate', 'credited', false, 'balance', COALESCE(next_balance, 0));
  END IF;

  INSERT INTO public.transactions (
    user_id, type, amount, charged_amount, status, reference, provider, provider_ref, meta
  ) VALUES (
    p_user_id, 'deposit', p_amount, p_amount, 'success',
    p_transaction_reference, 'billstack', payment_reference,
    jsonb_build_object(
      'provider', 'billstack',
      'provider_ref', payment_reference,
      'billstack_reference', p_transaction_reference,
      'account_reference', p_account_reference,
      'currency', upper(COALESCE(p_currency, 'NGN')),
      'source', 'virtual_bank_account',
      'payload', p_payload
    )
  );

  INSERT INTO public.wallets AS wallet_row (user_id, balance)
  VALUES (p_user_id, p_amount)
  ON CONFLICT (user_id) DO UPDATE
    SET balance = wallet_row.balance + EXCLUDED.balance
  RETURNING balance INTO next_balance;

  RETURN jsonb_build_object('status', 'credited', 'credited', true, 'balance', next_balance);
END;
$function$;

-- Migrate existing BillStack rows to their actual per-payment Wiaxy references.
-- This preserves duplicate protection for previously credited notifications.
UPDATE public.transactions
SET provider_ref = meta #>> '{payload,wiaxy_ref}'
WHERE provider = 'billstack'
  AND NULLIF(trim(meta #>> '{payload,wiaxy_ref}'), '') IS NOT NULL
  AND provider_ref IS DISTINCT FROM meta #>> '{payload,wiaxy_ref}';
