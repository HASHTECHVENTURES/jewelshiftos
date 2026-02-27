-- Admin can read all settlement_payments (for Settlements page)
-- Run after 013. Idempotent.

DROP POLICY IF EXISTS "Admin can read all settlement payments" ON public.settlement_payments;
CREATE POLICY "Admin can read all settlement payments" ON public.settlement_payments
  FOR SELECT USING (public.get_my_role() = 'admin');
