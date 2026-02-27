-- Allow anyone (including unauthenticated visitors) to read basic retailer profile info
-- so the "Choose a Store" screen can list active retailers without requiring login first.

DO $$ BEGIN
  -- Drop existing policy if present so we can recreate cleanly
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename  = 'profiles'
      AND policyname = 'Public can view active retailer profiles'
  ) THEN
    DROP POLICY "Public can view active retailer profiles" ON public.profiles;
  END IF;
END $$;

CREATE POLICY "Public can view active retailer profiles"
  ON public.profiles
  FOR SELECT
  USING (
    role = 'retailer'
    AND (account_status IS NULL OR account_status = 'active')
  );
