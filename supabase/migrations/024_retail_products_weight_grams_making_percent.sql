-- Add weight_grams and making_charge_percent to retail_products (used by retailer + customer app)

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'retail_products' AND column_name = 'weight_grams') THEN
    ALTER TABLE public.retail_products ADD COLUMN weight_grams numeric CHECK (weight_grams IS NULL OR weight_grams > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'retail_products' AND column_name = 'making_charge_percent') THEN
    ALTER TABLE public.retail_products ADD COLUMN making_charge_percent numeric CHECK (making_charge_percent IS NULL OR (making_charge_percent >= 0 AND making_charge_percent <= 100));
  END IF;
END $$;

-- Backfill from existing columns if present
UPDATE public.retail_products
SET weight_grams = net_weight_gm
WHERE weight_grams IS NULL AND net_weight_gm IS NOT NULL;
