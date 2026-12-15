-- AHM7 digital products integration settings and private credential storage.
CREATE EXTENSION IF NOT EXISTS supabase_vault WITH SCHEMA vault;

CREATE OR REPLACE FUNCTION public.set_ahm7_secret(p_secret text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, vault AS $$
BEGIN
  IF p_secret IS NULL OR length(trim(p_secret)) = 0 THEN
    RAISE EXCEPTION 'AHM7 API key cannot be empty';
  END IF;
  PERFORM vault.create_secret(trim(p_secret), 'medersub_ahm7_api_key', 'Medersub AHM7 supplier API key');
END;
$$;

CREATE OR REPLACE FUNCTION public.get_ahm7_secret()
RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path = public, vault AS $$
  SELECT decrypted_secret FROM vault.decrypted_secrets
  WHERE name = 'medersub_ahm7_api_key'
  ORDER BY created_at DESC LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.set_ahm7_secret(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_ahm7_secret() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_ahm7_secret(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_ahm7_secret() TO service_role;

INSERT INTO public.system_settings(key, value)
VALUES ('ahm7_config', '{"enabled":false,"exchange_rate":1500,"markup_percent":15,"currency":"usdt"}'::jsonb)
ON CONFLICT (key) DO NOTHING;
