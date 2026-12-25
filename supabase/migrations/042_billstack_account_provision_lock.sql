-- Serialize BillStack virtual-account provisioning per user and bank.
-- A lease is used because the BillStack API call happens outside a database transaction.

CREATE TABLE IF NOT EXISTS public.billstack_account_provision_locks (
  user_id uuid NOT NULL,
  bank_code text NOT NULL,
  lock_token uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, bank_code)
);

ALTER TABLE public.billstack_account_provision_locks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.billstack_account_provision_locks FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.acquire_billstack_account_provision_lock(
  p_user_id uuid,
  p_bank_code text,
  p_lock_token uuid,
  p_lease_seconds integer DEFAULT 90
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  acquired boolean := false;
BEGIN
  INSERT INTO public.billstack_account_provision_locks
    (user_id, bank_code, lock_token, expires_at, updated_at)
  VALUES
    (p_user_id, upper(trim(p_bank_code)), p_lock_token,
     now() + make_interval(secs => greatest(30, least(coalesce(p_lease_seconds, 90), 300))),
     now())
  ON CONFLICT (user_id, bank_code) DO UPDATE
    SET lock_token = EXCLUDED.lock_token,
        expires_at = EXCLUDED.expires_at,
        updated_at = now()
    WHERE public.billstack_account_provision_locks.expires_at <= now()
       OR public.billstack_account_provision_locks.lock_token = EXCLUDED.lock_token
  RETURNING true INTO acquired;

  RETURN coalesce(acquired, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.release_billstack_account_provision_lock(
  p_user_id uuid,
  p_bank_code text,
  p_lock_token uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  released boolean := false;
BEGIN
  DELETE FROM public.billstack_account_provision_locks
  WHERE user_id = p_user_id
    AND bank_code = upper(trim(p_bank_code))
    AND lock_token = p_lock_token
  RETURNING true INTO released;

  RETURN coalesce(released, false);
END;
$$;

REVOKE ALL ON FUNCTION public.acquire_billstack_account_provision_lock(uuid, text, uuid, integer)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_billstack_account_provision_lock(uuid, text, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acquire_billstack_account_provision_lock(uuid, text, uuid, integer)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.release_billstack_account_provision_lock(uuid, text, uuid)
  TO service_role;
