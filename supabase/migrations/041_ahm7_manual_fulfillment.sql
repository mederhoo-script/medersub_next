-- Manual AHM7 product fulfilment. Additive: preserve existing instant-order ledger.
ALTER TABLE public.ahm7_orders
  ADD COLUMN IF NOT EXISTS order_type text NOT NULL DEFAULT 'instant'
    CHECK (order_type IN ('instant','manual')),
  ADD COLUMN IF NOT EXISTS buyer_info text,
  ADD COLUMN IF NOT EXISTS fulfillment_status text NOT NULL DEFAULT 'not_required'
    CHECK (fulfillment_status IN ('not_required','awaiting_fulfillment','processing','delivered','cancelled'));

-- Reserve and classify manual orders in one database transaction. This prevents
-- a timed-out request from leaving a manual order looking like an instant order.
CREATE OR REPLACE FUNCTION public.reserve_ahm7_manual_order(
  p_reference text, p_user_id uuid, p_product_id text, p_product_name text,
  p_product_snapshot jsonb, p_quantity integer, p_supplier_unit_usdt numeric,
  p_supplier_cost_ngn numeric, p_exchange_rate numeric, p_markup_percent numeric,
  p_charged_amount_ngn numeric, p_profit_ngn numeric, p_buyer_info text
) RETURNS public.ahm7_orders
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $manual_reserve$
DECLARE v_wallet public.wallets%ROWTYPE; v_order public.ahm7_orders%ROWTYPE;
BEGIN
  SELECT * INTO v_wallet FROM public.wallets WHERE user_id=p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wallet not found'; END IF;
  SELECT * INTO v_order FROM public.ahm7_orders WHERE reference=p_reference;
  IF FOUND THEN
    IF v_order.user_id<>p_user_id THEN RAISE EXCEPTION 'Reference already used'; END IF;
    IF v_order.order_type<>'manual' THEN RAISE EXCEPTION 'Reference already used for another order type'; END IF;
    RETURN v_order;
  END IF;
  IF v_wallet.balance<p_charged_amount_ngn THEN RAISE EXCEPTION 'Insufficient wallet balance'; END IF;
  UPDATE public.wallets SET balance=balance-p_charged_amount_ngn WHERE user_id=p_user_id;
  INSERT INTO public.ahm7_orders(
    reference,user_id,product_id,product_name,product_snapshot,quantity,
    supplier_unit_usdt,supplier_cost_ngn,exchange_rate,markup_percent,
    charged_amount_ngn,profit_ngn,wallet_before,wallet_after,
    order_type,buyer_info,fulfillment_status,supplier_status
  ) VALUES (
    p_reference,p_user_id,p_product_id,p_product_name,p_product_snapshot,p_quantity,
    p_supplier_unit_usdt,p_supplier_cost_ngn,p_exchange_rate,p_markup_percent,
    p_charged_amount_ngn,p_profit_ngn,v_wallet.balance,v_wallet.balance-p_charged_amount_ngn,
    'manual',NULLIF(trim(p_buyer_info),''),'awaiting_fulfillment','awaiting_admin'
  ) RETURNING * INTO v_order;
  RETURN v_order;
END; $manual_reserve$;
REVOKE ALL ON FUNCTION public.reserve_ahm7_manual_order(text,uuid,text,text,jsonb,integer,numeric,numeric,numeric,numeric,numeric,numeric,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_ahm7_manual_order(text,uuid,text,text,jsonb,integer,numeric,numeric,numeric,numeric,numeric,numeric,text) TO service_role;

CREATE INDEX IF NOT EXISTS ahm7_manual_queue_idx
  ON public.ahm7_orders(fulfillment_status, created_at DESC)
  WHERE order_type = 'manual';

CREATE OR REPLACE FUNCTION public.fulfill_manual_ahm7_order(p_reference text, p_delivery_data jsonb)
RETURNS public.ahm7_orders
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_order public.ahm7_orders%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM public.ahm7_orders WHERE reference=p_reference FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF v_order.order_type <> 'manual' THEN RAISE EXCEPTION 'This is not a manual order'; END IF;
  IF v_order.status <> 'pending' OR v_order.fulfillment_status IN ('delivered','cancelled') THEN
    RAISE EXCEPTION 'Order is no longer awaiting fulfilment';
  END IF;
  IF p_delivery_data IS NULL OR p_delivery_data = 'null'::jsonb OR length(trim(p_delivery_data::text)) < 3 THEN
    RAISE EXCEPTION 'Delivery details are required';
  END IF;
  UPDATE public.ahm7_orders
    SET status='success', fulfillment_status='delivered', delivery_data=p_delivery_data,
        supplier_status='admin_delivered', updated_at=now()
    WHERE reference=p_reference RETURNING * INTO v_order;
  RETURN v_order;
END; $$;

CREATE OR REPLACE FUNCTION public.cancel_manual_ahm7_order(p_reference text)
RETURNS public.ahm7_orders
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_order public.ahm7_orders%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM public.ahm7_orders WHERE reference=p_reference FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF v_order.order_type <> 'manual' THEN RAISE EXCEPTION 'This is not a manual order'; END IF;
  IF v_order.status <> 'pending' OR v_order.refunded_at IS NOT NULL THEN
    RAISE EXCEPTION 'Only unpaid-back pending manual orders can be cancelled';
  END IF;
  UPDATE public.wallets SET balance=balance+v_order.charged_amount_ngn WHERE user_id=v_order.user_id;
  UPDATE public.ahm7_orders
    SET status='failed', fulfillment_status='cancelled', refunded_at=now(),
        supplier_status='admin_cancelled', updated_at=now()
    WHERE reference=p_reference RETURNING * INTO v_order;
  RETURN v_order;
END; $$;

REVOKE ALL ON FUNCTION public.fulfill_manual_ahm7_order(text,jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_manual_ahm7_order(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fulfill_manual_ahm7_order(text,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.cancel_manual_ahm7_order(text) TO service_role;
