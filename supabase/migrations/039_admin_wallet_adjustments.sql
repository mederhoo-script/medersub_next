CREATE OR REPLACE FUNCTION public.process_admin_wallet_adjustment(
  p_user_id uuid,
  p_amount numeric,
  p_action text,
  p_reference text,
  p_admin_id uuid,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_balance numeric := 0;
  next_balance numeric := 0;
  transaction_type text;
  service_label text;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'A user is required';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount <> trunc(p_amount) THEN
    RAISE EXCEPTION 'Amount must be a positive whole number';
  END IF;
  IF p_action NOT IN ('credit', 'debit') THEN
    RAISE EXCEPTION 'Action must be credit or debit';
  END IF;
  IF COALESCE(trim(p_reference), '') = '' THEN
    RAISE EXCEPTION 'A transaction reference is required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('admin-wallet:' || p_user_id::text));

  SELECT balance INTO current_balance
  FROM public.wallets
  WHERE user_id = p_user_id
  FOR UPDATE;
  current_balance := COALESCE(current_balance, 0);

  IF p_action = 'credit' THEN
    transaction_type := 'deposit';
    service_label := 'ADMIN WALLET CREDIT';
    INSERT INTO public.wallets AS wallet_row (user_id, balance)
    VALUES (p_user_id, p_amount)
    ON CONFLICT (user_id) DO UPDATE
      SET balance = wallet_row.balance + EXCLUDED.balance
    RETURNING balance INTO next_balance;
  ELSE
    transaction_type := 'debit';
    service_label := 'ADMIN WALLET DEBIT';
    UPDATE public.wallets
       SET balance = balance - p_amount,
           updated_at = now()
     WHERE user_id = p_user_id
       AND balance >= p_amount
    RETURNING balance INTO next_balance;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Insufficient wallet balance';
    END IF;
  END IF;

  INSERT INTO public.transactions (
    user_id, type, amount, charged_amount, status, reference,
    provider, provider_ref, service_type, meta
  ) VALUES (
    p_user_id, transaction_type, p_amount::bigint, p_amount, 'success',
    p_reference, 'admin', p_reference, service_label,
    jsonb_build_object(
      'admin_action', true,
      'admin_adjustment', p_action,
      'admin_id', p_admin_id,
      'note', NULLIF(trim(COALESCE(p_note, '')), ''),
      'balance_before', current_balance,
      'balance_after', next_balance
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'action', p_action,
    'balance_before', current_balance,
    'balance_after', next_balance,
    'reference', p_reference
  );
END;
$$;

REVOKE ALL ON FUNCTION public.process_admin_wallet_adjustment(uuid, numeric, text, text, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.process_admin_wallet_adjustment(uuid, numeric, text, text, uuid, text) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_admin_wallet_adjustment(uuid, numeric, text, text, uuid, text) TO service_role;
