-- BillStack supports multiple bank accounts per user. Keep one account per bank,
-- while preserving the existing provider/mode uniqueness for other providers.
ALTER TABLE public.virtual_accounts
  DROP CONSTRAINT IF EXISTS virtual_accounts_user_id_provider_account_mode_key;

DROP INDEX IF EXISTS public.virtual_accounts_user_provider_mode_unique;

CREATE UNIQUE INDEX IF NOT EXISTS virtual_accounts_billstack_user_bank_unique
  ON public.virtual_accounts (user_id, provider, bank_code)
  WHERE provider = 'billstack';

CREATE UNIQUE INDEX IF NOT EXISTS virtual_accounts_other_provider_mode_unique
  ON public.virtual_accounts (user_id, provider, account_mode)
  WHERE provider <> 'billstack';
