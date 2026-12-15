-- AHM7 order ledger and atomic wallet reservation/refund.
CREATE TABLE IF NOT EXISTS public.ahm7_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id text NOT NULL,
  product_name text NOT NULL,
  product_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  quantity integer NOT NULL CHECK (quantity > 0),
  supplier_order_id text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','success','failed')),
  supplier_status text,
  supplier_response jsonb,
  delivery_data jsonb,
  supplier_unit_usdt numeric(18,8) NOT NULL,
  supplier_cost_ngn numeric(18,2) NOT NULL,
  exchange_rate numeric(18,4) NOT NULL,
  markup_percent numeric(8,3) NOT NULL,
  charged_amount_ngn numeric(18,2) NOT NULL,
  profit_ngn numeric(18,2) NOT NULL,
  wallet_before numeric(18,2) NOT NULL,
  wallet_after numeric(18,2) NOT NULL,
  refunded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ahm7_orders_user_created_idx ON public.ahm7_orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ahm7_orders_status_idx ON public.ahm7_orders(status, created_at);
ALTER TABLE public.ahm7_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ahm7_orders FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.ahm7_orders TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_ahm7_order(
  p_reference text, p_user_id uuid, p_product_id text, p_product_name text,
  p_product_snapshot jsonb, p_quantity integer, p_supplier_unit_usdt numeric,
  p_supplier_cost_ngn numeric, p_exchange_rate numeric, p_markup_percent numeric,
  p_charged_amount_ngn numeric, p_profit_ngn numeric
) RETURNS public.ahm7_orders
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_wallet public.wallets%ROWTYPE; v_order public.ahm7_orders%ROWTYPE;
BEGIN
  SELECT * INTO v_wallet FROM public.wallets WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Wallet not found'; END IF;
  SELECT * INTO v_order FROM public.ahm7_orders WHERE reference = p_reference;
  IF FOUND THEN
    IF v_order.user_id <> p_user_id THEN RAISE EXCEPTION 'Reference already used'; END IF;
    RETURN v_order;
  END IF;
  IF v_wallet.balance < p_charged_amount_ngn THEN RAISE EXCEPTION 'Insufficient wallet balance'; END IF;
  UPDATE public.wallets SET balance = balance - p_charged_amount_ngn WHERE user_id = p_user_id;
  INSERT INTO public.ahm7_orders(
    reference,user_id,product_id,product_name,product_snapshot,quantity,
    supplier_unit_usdt,supplier_cost_ngn,exchange_rate,markup_percent,
    charged_amount_ngn,profit_ngn,wallet_before,wallet_after
  ) VALUES (
    p_reference,p_user_id,p_product_id,p_product_name,p_product_snapshot,p_quantity,
    p_supplier_unit_usdt,p_supplier_cost_ngn,p_exchange_rate,p_markup_percent,
    p_charged_amount_ngn,p_profit_ngn,v_wallet.balance,v_wallet.balance-p_charged_amount_ngn
  ) RETURNING * INTO v_order;
  RETURN v_order;
END; $$;

CREATE OR REPLACE FUNCTION public.refund_ahm7_order(p_reference text)
RETURNS public.ahm7_orders
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_order public.ahm7_orders%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM public.ahm7_orders WHERE reference = p_reference FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF v_order.refunded_at IS NOT NULL THEN RETURN v_order; END IF;
  IF v_order.status = 'success' THEN RAISE EXCEPTION 'Cannot refund a successful supplier order'; END IF;
  UPDATE public.wallets SET balance = balance + v_order.charged_amount_ngn WHERE user_id = v_order.user_id;
  UPDATE public.ahm7_orders SET status='failed', refunded_at=now(), updated_at=now()
    WHERE reference=p_reference RETURNING * INTO v_order;
  RETURN v_order;
END; $$;
REVOKE ALL ON FUNCTION public.reserve_ahm7_order(text,uuid,text,text,jsonb,integer,numeric,numeric,numeric,numeric,numeric,numeric) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refund_ahm7_order(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_ahm7_order(text,uuid,text,text,jsonb,integer,numeric,numeric,numeric,numeric,numeric,numeric) TO service_role;
GRANT EXECUTE ON FUNCTION public.refund_ahm7_order(text) TO service_role;
