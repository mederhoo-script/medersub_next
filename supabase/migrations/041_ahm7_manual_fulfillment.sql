-- Manual AHM7 product fulfilment. Additive: preserve existing instant-order ledger.
ALTER TABLE public.ahm7_orders
  ADD COLUMN IF NOT EXISTS order_type text NOT NULL DEFAULT 'instant'
    CHECK (order_type IN ('instant','manual')),
  ADD COLUMN IF NOT EXISTS buyer_info text,
  ADD COLUMN IF NOT EXISTS fulfillment_status text NOT NULL DEFAULT 'not_required'
    CHECK (fulfillment_status IN ('not_required','awaiting_fulfillment','processing','delivered','cancelled'));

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
