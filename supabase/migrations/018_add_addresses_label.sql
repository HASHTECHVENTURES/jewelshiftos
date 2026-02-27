-- Add label column to addresses (used by retailer checkout)
-- Run after 017. Idempotent.

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'addresses' AND column_name = 'label'
  ) THEN
    ALTER TABLE public.addresses ADD COLUMN label text DEFAULT 'Address';
  END IF;
END $$;
