-- Migration 035: Store customer charges with kobo precision.
--
-- Airtime discounts can produce fractional naira values (for example,
-- ₦50 less a 1% discount = ₦49.50). Older production databases may have
-- created charged_amount as BIGINT before migration 023 attempted to add it
-- as NUMERIC. ADD COLUMN IF NOT EXISTS does not change an existing type.
--
-- Convert the existing column safely while preserving stored values.
ALTER TABLE public.transactions
  ALTER COLUMN charged_amount TYPE numeric(14, 2)
  USING charged_amount::numeric(14, 2);
