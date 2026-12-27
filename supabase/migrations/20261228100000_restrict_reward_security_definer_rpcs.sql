-- These SECURITY DEFINER routines are server-side operations only.
-- Application routes call them with the service-role client after their own
-- authentication/authorization checks. Trigger functions remain attached to
-- their triggers; callers do not need EXECUTE to fire an existing trigger.

REVOKE EXECUTE ON FUNCTION public.apply_reward_referral(uuid, text, text, numeric) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.claim_reward_watch(uuid, text, numeric, integer, numeric) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_auth_user_id_by_email(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.request_reward_withdrawal(uuid, numeric, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.request_reward_withdrawal(uuid, numeric, numeric, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.review_reward_withdrawal(bigint, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.spend_reward_on_vtu(uuid, numeric, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_profile() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.seed_tenant_data() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.apply_reward_referral(uuid, text, text, numeric) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_reward_watch(uuid, text, numeric, integer, numeric) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_auth_user_id_by_email(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.request_reward_withdrawal(uuid, numeric, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.request_reward_withdrawal(uuid, numeric, numeric, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.review_reward_withdrawal(bigint, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.spend_reward_on_vtu(uuid, numeric, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.handle_new_profile() TO service_role;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;
GRANT EXECUTE ON FUNCTION public.seed_tenant_data() TO service_role;

-- This invoker function is used by tenant-scoped RLS policies. Keep it
-- available to signed-in clients, but not anonymous callers, and pin its path.
ALTER FUNCTION public.get_current_tenant() SET search_path TO pg_catalog, auth;
REVOKE EXECUTE ON FUNCTION public.get_current_tenant() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_current_tenant() TO authenticated, service_role;
