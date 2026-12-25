CREATE OR REPLACE FUNCTION public.admin_delete_user_owned_data(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target record;
  affected integer;
  total_affected integer;
  remaining integer;
  pass_count integer := 0;
  deleted jsonb := '{}'::jsonb;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'User ID is required';
  END IF;

  LOOP
    total_affected := 0;
    pass_count := pass_count + 1;

    FOR target IN
      SELECT DISTINCT c.table_schema, c.table_name
      FROM information_schema.columns c
      JOIN information_schema.tables t
        ON t.table_schema = c.table_schema AND t.table_name = c.table_name
      WHERE c.table_schema = 'public'
        AND c.column_name = 'user_id'
        AND c.data_type = 'uuid'
        AND t.table_type = 'BASE TABLE'
        AND c.table_name <> 'profiles'
      ORDER BY c.table_name
    LOOP
      BEGIN
        EXECUTE format('DELETE FROM %I.%I WHERE user_id = $1', target.table_schema, target.table_name)
          USING p_user_id;
        GET DIAGNOSTICS affected = ROW_COUNT;
        IF affected > 0 THEN
          total_affected := total_affected + affected;
          deleted := deleted || jsonb_build_object(target.table_name,
            coalesce((deleted->>target.table_name)::integer, 0) + affected);
        END IF;
      EXCEPTION WHEN foreign_key_violation THEN
        NULL;
      END;
    END LOOP;

    EXIT WHEN total_affected = 0;
    IF pass_count > 20 THEN
      RAISE EXCEPTION 'Could not safely delete all user-owned records because of unresolved foreign-key dependencies';
    END IF;
  END LOOP;

  FOR target IN
    SELECT DISTINCT c.table_schema, c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'public'
      AND c.column_name = 'user_id'
      AND c.data_type = 'uuid'
      AND t.table_type = 'BASE TABLE'
      AND c.table_name <> 'profiles'
  LOOP
    EXECUTE format('SELECT count(*) FROM %I.%I WHERE user_id = $1', target.table_schema, target.table_name)
      INTO remaining USING p_user_id;
    IF remaining > 0 THEN
      RAISE EXCEPTION 'User data remains in %.% (% rows); cleanup cancelled',
        target.table_schema, target.table_name, remaining;
    END IF;
  END LOOP;

  RETURN deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_user_owned_data(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_user_owned_data(uuid) TO service_role;
