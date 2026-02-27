-- Retail products: optional GST % and delivery charge for retailer's customer-facing catalog

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'retail_products' AND column_name = 'gst_percent') THEN
    ALTER TABLE public.retail_products ADD COLUMN gst_percent numeric CHECK (gst_percent IS NULL OR (gst_percent >= 0 AND gst_percent <= 100));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'retail_products' AND column_name = 'delivery_charge') THEN
    ALTER TABLE public.retail_products ADD COLUMN delivery_charge numeric CHECK (delivery_charge IS NULL OR delivery_charge >= 0);
  END IF;
END $$;
