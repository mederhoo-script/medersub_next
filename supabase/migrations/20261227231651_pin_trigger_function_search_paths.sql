-- Pin the search path for SECURITY DEFINER trigger functions.
-- This prevents object-shadowing while preserving their existing trigger behavior.
ALTER FUNCTION public.handle_new_profile() SET search_path TO pg_catalog, public, pg_temp;
ALTER FUNCTION public.handle_new_user() SET search_path TO pg_catalog, public, pg_temp;
ALTER FUNCTION public.seed_tenant_data() SET search_path TO pg_catalog, public, pg_temp;
