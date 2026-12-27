-- Keep sensitive profile and financial writes on trusted server-side code.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public.profiles, public.wallets, public.transactions
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.profiles, public.wallets, public.transactions
TO authenticated;

-- The mobile account screen edits only these two profile fields directly.
GRANT UPDATE (full_name, phone) ON TABLE public.profiles TO authenticated;

-- Replace broad ALL policies with explicit read policies.
DROP POLICY IF EXISTS "Tenant isolation for profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;

CREATE POLICY "Users can view own profile"
ON public.profiles FOR SELECT TO authenticated
USING (auth.uid() = id);

CREATE POLICY "Tenant admins can view tenant profiles"
ON public.profiles FOR SELECT TO authenticated
USING (
  tenant_id = public.get_current_tenant()
  AND EXISTS (
    SELECT 1 FROM public.tenant_users tu
    WHERE tu.tenant_id = public.profiles.tenant_id
      AND tu.user_id = auth.uid()
      AND tu.role IN ('OWNER', 'ADMIN')
  )
);

CREATE POLICY "Users can update own profile fields"
ON public.profiles FOR UPDATE TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Tenant isolation for wallets" ON public.wallets;
DROP POLICY IF EXISTS "Users can view own wallet" ON public.wallets;
DROP POLICY IF EXISTS "Users can view own wallet." ON public.wallets;

CREATE POLICY "Users can view own wallet"
ON public.wallets FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Tenant admins can view tenant wallets"
ON public.wallets FOR SELECT TO authenticated
USING (
  tenant_id = public.get_current_tenant()
  AND EXISTS (
    SELECT 1 FROM public.tenant_users tu
    WHERE tu.tenant_id = public.wallets.tenant_id
      AND tu.user_id = auth.uid()
      AND tu.role IN ('OWNER', 'ADMIN')
  )
);

DROP POLICY IF EXISTS "Tenant isolation for transactions" ON public.transactions;
DROP POLICY IF EXISTS "Users can view own transactions" ON public.transactions;

CREATE POLICY "Users can view own transactions"
ON public.transactions FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Tenant admins can view tenant transactions"
ON public.transactions FOR SELECT TO authenticated
USING (
  tenant_id = public.get_current_tenant()
  AND EXISTS (
    SELECT 1 FROM public.tenant_users tu
    WHERE tu.tenant_id = public.transactions.tenant_id
      AND tu.user_id = auth.uid()
      AND tu.role IN ('OWNER', 'ADMIN')
  )
);
