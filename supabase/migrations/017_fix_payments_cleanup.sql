-- Fix payments table (missing) + cleanup unused tables
-- Run after 016. Idempotent.

-- ========== 1. DROP unused tables first ==========
DROP TABLE IF EXISTS public.notifications CASCADE;
DROP TABLE IF EXISTS public.retail_product_images CASCADE;

-- ========== 2. PAYMENTS table - drop and recreate to fix schema ==========
DROP TABLE IF EXISTS public.payments CASCADE;

CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  customer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  amount numeric NOT NULL,
  payment_method text,
  payment_status text DEFAULT 'pending' CHECK (payment_status IN ('pending', 'completed', 'failed', 'refunded')),
  transaction_id text,
  gateway_response jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX payments_order_id ON public.payments (order_id);
CREATE INDEX payments_customer_id ON public.payments (customer_id);
CREATE INDEX payments_created_at ON public.payments (created_at DESC);

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin can read all payments" ON public.payments
  FOR SELECT USING (public.get_my_role() = 'admin');

CREATE POLICY "Users can read own payments" ON public.payments
  FOR SELECT USING (customer_id = auth.uid());

CREATE POLICY "System can insert payments" ON public.payments
  FOR INSERT WITH CHECK (true);

-- ========== 3. Fix gold_rate effective_date column ==========
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_rate' AND column_name = 'effective_date') THEN
    ALTER TABLE public.gold_rate ADD COLUMN effective_date date DEFAULT CURRENT_DATE;
  END IF;
EXCEPTION WHEN undefined_table THEN NULL;
END $$;

-- ========== 4. Ensure orders has all required status values ==========
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;

DO $$ BEGIN
  ALTER TABLE public.orders ADD CONSTRAINT orders_status_check 
    CHECK (status IN ('new', 'accepted', 'rejected', 'in_production', 'shipped', 'delivered', 'cancelled'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ========== 5. Fix gold_rate_history effective_from column ==========
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_rate_history' AND column_name = 'effective_from') THEN
    ALTER TABLE public.gold_rate_history ADD COLUMN effective_from timestamptz DEFAULT now();
  END IF;
EXCEPTION WHEN undefined_table THEN NULL;
END $$;
