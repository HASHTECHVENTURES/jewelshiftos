-- Fix: "infinite recursion detected in policy for relation 'orders'"
-- Cause: SELECT on orders used "Wholesaler can read orders with their products" which queried
-- order_items; order_items RLS then queried orders again → recursion.
-- Fix: Use a SECURITY DEFINER function so the wholesaler check does not re-enter orders RLS.
-- Also add INSERT + SELECT for buyer (user_id) so retailer/customer can place and read own order.

-- ========== 1. SECURITY DEFINER helper: wholesaler can see order (no read of orders table) ==========
CREATE OR REPLACE FUNCTION public.wholesaler_can_see_order(ord_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.order_items oi
    JOIN public.products pr ON pr.id = oi.product_id
    WHERE oi.order_id = ord_id AND pr.wholesaler_id = auth.uid()
  );
$$;

-- ========== 2. Replace Wholesaler policy to use the function (breaks recursion) ==========
DROP POLICY IF EXISTS "Wholesaler can read orders with their products" ON public.orders;
CREATE POLICY "Wholesaler can read orders with their products" ON public.orders
  FOR SELECT USING (public.wholesaler_can_see_order(id));

-- ========== 3. Buyer can INSERT and SELECT own orders (user_id = auth.uid()) ==========
DROP POLICY IF EXISTS "User can insert own orders" ON public.orders;
CREATE POLICY "User can insert own orders" ON public.orders
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "User can read own orders" ON public.orders;
CREATE POLICY "User can read own orders" ON public.orders
  FOR SELECT USING (user_id = auth.uid());
