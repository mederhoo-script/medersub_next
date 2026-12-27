-- Isolated wallet reservation support for public API v1.
-- Existing website/app purchase routes and wallet functions are not modified.

create unique index if not exists transactions_public_api_request_unique
    on public.transactions (user_id, (meta ->> 'api_request_id'))
    where meta ->> 'source' = 'public_api'
      and nullif(meta ->> 'api_request_id', '') is not null;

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
begin
    if p_user_id is null
       or p_request_id is null
       or length(btrim(p_request_id)) = 0
       or length(p_request_id) > 160
       or p_amount is null
       or p_amount <= 0 then
        raise exception 'Invalid public API reservation input';
    end if;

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
            round(p_amount)::bigint,
            p_amount,
            p_service_type,
            'processing',
            v_reference,
            p_provider,
            coalesce(p_meta, '{}'::jsonb) || jsonb_build_object(
                'source', 'public_api',
                'api_request_id', p_request_id,
                'wallet_reserved', true,
                'balance_after', v_balance
            )
        )
        returning id into v_transaction_id;
    exception
        when unique_violation then
            -- The competing request won the idempotency race. The wallet update
            -- in this exception block is rolled back with the failed insert.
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

create or replace function public.public_api_finalize_purchase(
    p_user_id uuid,
    p_request_id text,
    p_outcome text,
    p_provider_ref text default null,
    p_meta jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
    v_transaction public.transactions%rowtype;
    v_balance numeric;
begin
    if p_user_id is null
       or p_request_id is null
       or p_outcome not in ('success', 'failed', 'processing') then
        raise exception 'Invalid public API finalization input';
    end if;

    select t.*
      into v_transaction
      from public.transactions t
     where t.user_id = p_user_id
       and t.meta ->> 'source' = 'public_api'
       and t.meta ->> 'api_request_id' = p_request_id
     limit 1
     for update;

    if not found then
        return jsonb_build_object('status', 'not_found');
    end if;

    if v_transaction.status in ('success', 'failed') then
        select w.balance into v_balance
          from public.wallets w
         where w.user_id = p_user_id;

        return jsonb_build_object(
            'status', 'already_finalized',
            'transaction_status', v_transaction.status,
            'reference', v_transaction.reference,
            'balance', coalesce(v_balance, 0)
        );
    end if;

    if p_outcome = 'failed' then
        update public.wallets w
           set balance = w.balance + coalesce(v_transaction.charged_amount, v_transaction.amount::numeric),
               updated_at = now()
         where w.user_id = p_user_id
        returning w.balance into v_balance;

        if not found then
            raise exception 'Wallet missing while refunding public API purchase';
        end if;

        update public.transactions t
           set status = 'failed',
               provider_ref = coalesce(p_provider_ref, t.provider_ref),
               meta = coalesce(t.meta, '{}'::jsonb)
                    || coalesce(p_meta, '{}'::jsonb)
                    || jsonb_build_object('wallet_refunded', true, 'balance_after', v_balance),
               updated_at = now()
         where t.id = v_transaction.id;
    elsif p_outcome = 'success' then
        update public.transactions t
           set status = 'success',
               provider_ref = coalesce(p_provider_ref, t.provider_ref),
               meta = coalesce(t.meta, '{}'::jsonb)
                    || coalesce(p_meta, '{}'::jsonb)
                    || jsonb_build_object('wallet_refunded', false),
               updated_at = now()
         where t.id = v_transaction.id;

        select w.balance into v_balance
          from public.wallets w
         where w.user_id = p_user_id;
    else
        update public.transactions t
           set status = 'processing',
               provider_ref = coalesce(p_provider_ref, t.provider_ref),
               meta = coalesce(t.meta, '{}'::jsonb) || coalesce(p_meta, '{}'::jsonb),
               updated_at = now()
         where t.id = v_transaction.id;

        select w.balance into v_balance
          from public.wallets w
         where w.user_id = p_user_id;
    end if;

    return jsonb_build_object(
        'status', p_outcome,
        'reference', v_transaction.reference,
        'balance', coalesce(v_balance, 0)
    );
end;
$$;

revoke all on function public.public_api_reserve_purchase(uuid, text, numeric, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.public_api_finalize_purchase(uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.public_api_reserve_purchase(uuid, text, numeric, text, text, jsonb) to service_role;
grant execute on function public.public_api_finalize_purchase(uuid, text, text, text, jsonb) to service_role;
