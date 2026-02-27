-- Add address column to profiles for retailer (and other) account address.
-- Fixes: "Could not find the 'address' column of 'profiles' in the schema cache"

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'address'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN address text;
    COMMENT ON COLUMN public.profiles.address IS 'Business or contact address (e.g. for retailer account profile).';
  END IF;
END $$;
