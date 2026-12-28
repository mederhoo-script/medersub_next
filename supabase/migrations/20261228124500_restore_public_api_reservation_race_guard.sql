-- Preserve the concurrent idempotency recheck while keeping dashboard-compatible API receipts.

create or replace function public.public_api_reserve_purchase(
    p_user_id uuid,
    p_request_id text,
    p_amount numeric,
    p_service_type text,
    p_provider text,
    p_meta jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
    v_balance numeric;
    v_transaction_id uuid;
    v_reference text;
    v_existing_status text;
    v_existing_reference text;
    v_purchase_amount numeric;
begin
    if p_user_id is null
       or p_request_id is null
       or length(btrim(p_request_id)) = 0
       or length(p_request_id) > 160
       or p_amount is null
       or p_amount <= 0 then
        raise exception 'Invalid public API reservation input';
    end if;

    v_purchase_amount := coalesce(nullif(p_meta->>'purchase_amount', '')::numeric, p_amount);

    select t.id, t.status, t.reference
      into v_transaction_id, v_existing_status, v_existing_reference
      from public.transactions t
     where t.user_id = p_user_id
       and t.meta ->> 'source' = 'public_api'
       and t.meta ->> 'api_request_id' = p_request_id
     limit 1
     for update;

    if found then
        select w.balance into v_balance
          from public.wallets w
         where w.user_id = p_user_id;
        return jsonb_build_object(
            'status', 'duplicate',
            'transaction_id', v_transaction_id,
            'transaction_status', v_existing_status,
            'reference', v_existing_reference,
            'balance', coalesce(v_balance, 0)
        );
    end if;

    v_reference := 'API-' || upper(substr(md5(p_user_id::text || ':' || p_request_id), 1, 24));

    begin
        update public.wallets w
           set balance = w.balance - p_amount,
               updated_at = now()
         where w.user_id = p_user_id
           and w.balance >= p_amount
        returning w.balance into v_balance;

        if not found then
            -- A concurrent request using the same key may have committed while
            -- this request waited for the wallet row lock. Return that order as
            -- a duplicate instead of reporting insufficient balance.
            select t.id, t.status, t.reference
              into v_transaction_id, v_existing_status, v_existing_reference
              from public.transactions t
             where t.user_id = p_user_id
               and t.meta ->> 'source' = 'public_api'
               and t.meta ->> 'api_request_id' = p_request_id
             limit 1
             for update;

            if found then
                select w.balance into v_balance
                  from public.wallets w
                 where w.user_id = p_user_id;
                return jsonb_build_object(
                    'status', 'duplicate',
                    'transaction_id', v_transaction_id,
                    'transaction_status', v_existing_status,
                    'reference', v_existing_reference,
                    'balance', coalesce(v_balance, 0)
                );
            end if;

            select w.balance into v_balance
              from public.wallets w
             where w.user_id = p_user_id;

            if not found then
                return jsonb_build_object('status', 'wallet_not_found', 'balance', 0);
            end if;

            return jsonb_build_object(
                'status', 'insufficient_balance',
                'balance', coalesce(v_balance, 0),
                'required', p_amount
            );
        end if;

        insert into public.transactions (
            user_id,
            type,
            amount,
            charged_amount,
            service_type,
            status,
            reference,
            provider,
            meta
        )
        values (
            p_user_id,
            'purchase',
            round(v_purchase_amount)::bigint,
            p_amount,
            p_service_type,
            'processing',
            v_reference,
            p_provider,
            coalesce(p_meta, '{}'::jsonb) || jsonb_build_object(
                'source', 'public_api',
                'api_request_id', p_request_id,
                'wallet_reserved', true,
                'service_type', coalesce(p_meta->>'service_type', p_service_type),
                'service_id', coalesce(p_meta->>'service_id', p_meta->>'api_service_id'),
                'provider_service_id', p_meta->>'provider_service_id',
                'mobile', coalesce(p_meta->>'mobile', p_meta->>'mobile_number', p_meta->>'iuc_number', p_meta->>'meter_number'),
                'provider', p_provider,
                'payment_source', 'wallet',
                'balance_before', v_balance + p_amount,
                'balance_after', v_balance
            )
        )
        returning id into v_transaction_id;
    exception
        when unique_violation then
            select t.id, t.status, t.reference
              into v_transaction_id, v_existing_status, v_existing_reference
              from public.transactions t
             where t.user_id = p_user_id
               and t.meta ->> 'source' = 'public_api'
               and t.meta ->> 'api_request_id' = p_request_id
             limit 1;

            select w.balance into v_balance
              from public.wallets w
             where w.user_id = p_user_id;

            return jsonb_build_object(
                'status', 'duplicate',
                'transaction_id', v_transaction_id,
                'transaction_status', v_existing_status,
                'reference', v_existing_reference,
                'balance', coalesce(v_balance, 0)
            );
    end;

    return jsonb_build_object(
        'status', 'reserved',
        'transaction_id', v_transaction_id,
        'reference', v_reference,
        'balance', v_balance
    );
end;
$$;

revoke all on function public.public_api_reserve_purchase(uuid, text, numeric, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.public_api_reserve_purchase(uuid, text, numeric, text, text, jsonb) to service_role;
