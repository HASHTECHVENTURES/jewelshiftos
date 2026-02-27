-- Add retailer account profile columns expected by retailer app (Account + Store Settings).
-- Fixes: "Could not find the 'business_name' column of 'profiles' in the schema cache"

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'business_name') THEN
    ALTER TABLE public.profiles ADD COLUMN business_name text;
    COMMENT ON COLUMN public.profiles.business_name IS 'Retailer/store business name (e.g. Dream Jewels).';
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'full_name') THEN
    ALTER TABLE public.profiles ADD COLUMN full_name text;
    COMMENT ON COLUMN public.profiles.full_name IS 'Display name / full name for the user.';
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'gstin') THEN
    ALTER TABLE public.profiles ADD COLUMN gstin text;
    COMMENT ON COLUMN public.profiles.gstin IS 'GST Identification Number (e.g. for retailer).';
  END IF;
END $$;
