-- BillStack multi-bank reserved accounts and atomic wallet crediting.
-- Existing KoraPay/Squad account records remain supported.

CREATE EXTENSION IF NOT EXISTS supabase_vault WITH SCHEMA vault;

ALTER TABLE public.virtual_accounts
  ADD COLUMN IF NOT EXISTS bank_id text;

-- The previous schema allowed only one account per user/provider.
ALTER TABLE public.virtual_accounts
  DROP CONSTRAINT IF EXISTS virtual_accounts_user_id_provider_key;

DROP INDEX IF EXISTS public.virtual_accounts_user_provider_unique;

-- Keep the existing Squad (user_id, provider, account_mode) index intact:
-- Squad intentionally supports both personal and default accounts per user.
CREATE UNIQUE INDEX IF NOT EXISTS virtual_accounts_non_billstack_user_provider_unique
  ON public.virtual_accounts(user_id, provider)
  WHERE provider <> 'billstack' AND provider <> 'squad';

CREATE UNIQUE INDEX IF NOT EXISTS virtual_accounts_billstack_user_bank_unique
  ON public.virtual_accounts(user_id, provider, bank_code)
  WHERE provider = 'billstack';

CREATE INDEX IF NOT EXISTS virtual_accounts_billstack_account_lookup
  ON public.virtual_accounts(account_reference)
  WHERE provider = 'billstack';

-- Store BillStack credentials in Supabase Vault, never in system_settings.
CREATE OR REPLACE FUNCTION public.set_billstack_secret(p_name text, p_secret text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
BEGIN
  IF p_name NOT IN ('api_key', 'webhook_secret') THEN
    RAISE EXCEPTION 'Unsupported BillStack secret name';
  END IF;
  IF p_secret IS NULL OR length(trim(p_secret)) = 0 THEN
    RAISE EXCEPTION 'Secret cannot be empty';
  END IF;
  PERFORM vault.create_secret(
    trim(p_secret),
    'medersub_billstack_' || p_name,
    'Medersub BillStack integration credential'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_billstack_secret(p_name text)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, vault
AS $$
  SELECT ds.decrypted_secret
  FROM vault.decrypted_secrets ds
  WHERE ds.name = 'medersub_billstack_' || p_name
    AND p_name IN ('api_key', 'webhook_secret')
  ORDER BY ds.created_at DESC
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.set_billstack_secret(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_billstack_secret(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_billstack_secret(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_billstack_secret(text) TO service_role;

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
SET search_path = public
AS $$
DECLARE
  existing_id uuid;
  next_balance numeric;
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

  PERFORM pg_advisory_xact_lock(hashtext('billstack:' || p_transaction_reference));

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
    AND provider_ref = p_transaction_reference
  LIMIT 1;

  IF existing_id IS NOT NULL THEN
    SELECT balance INTO next_balance FROM public.wallets WHERE user_id = p_user_id;
    RETURN jsonb_build_object('status', 'duplicate', 'credited', false, 'balance', COALESCE(next_balance, 0));
  END IF;

  INSERT INTO public.transactions (
    user_id, type, amount, charged_amount, status, reference, provider, provider_ref, meta
  ) VALUES (
    p_user_id, 'deposit', p_amount, p_amount, 'success',
    p_transaction_reference, 'billstack', p_transaction_reference,
    jsonb_build_object(
      'provider', 'billstack',
      'provider_ref', p_transaction_reference,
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
$$;

REVOKE ALL ON FUNCTION public.process_billstack_deposit(uuid, numeric, text, text, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_billstack_deposit(uuid, numeric, text, text, text, jsonb)
  TO service_role;
