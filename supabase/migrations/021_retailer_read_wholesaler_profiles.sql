-- Allow retailers to read wholesaler profiles so they can show company name on product cards and detail.
-- Run after 020. Idempotent.

DROP POLICY IF EXISTS "Retailer can read wholesaler profiles for catalog" ON public.profiles;
CREATE POLICY "Retailer can read wholesaler profiles for catalog" ON public.profiles
  FOR SELECT USING (
    public.get_my_role() = 'retailer' AND role = 'wholesaler'
  );
