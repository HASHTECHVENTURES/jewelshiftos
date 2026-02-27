-- Wholesaler: price lock duration (minutes) + optional selling price per product

-- 1. Profiles: price_lock_minutes (wholesaler sets how long price is locked at retailer checkout)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'price_lock_minutes'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN price_lock_minutes int DEFAULT 10;
    COMMENT ON COLUMN public.profiles.price_lock_minutes IS 'Minutes the price is locked at retailer checkout; used when cart contains this wholesaler''s products.';
  END IF;
END $$;

-- 2. Products: optional selling_price (when set, retailer sees this instead of formula)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'selling_price'
  ) THEN
    ALTER TABLE public.products ADD COLUMN selling_price numeric CHECK (selling_price IS NULL OR selling_price >= 0);
    COMMENT ON COLUMN public.products.selling_price IS 'Optional fixed price (₹) for retailer; when set, overrides gold+making formula.';
  END IF;
END $$;
