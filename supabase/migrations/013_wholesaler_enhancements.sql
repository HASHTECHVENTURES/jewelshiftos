-- Wholesaler enhancements: Orders, Clients, Settlements, Settings upgrades

-- ========== 1. PRODUCTS: Add 14K karat option ==========
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_karat_check;
ALTER TABLE public.products ADD CONSTRAINT products_karat_check CHECK (karat IN ('14K', '18K', '22K', '24K'));

-- ========== 2. ORDERS: rejection reason, tracking number, notes ==========
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'rejection_reason') THEN
    ALTER TABLE public.orders ADD COLUMN rejection_reason text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'tracking_number') THEN
    ALTER TABLE public.orders ADD COLUMN tracking_number text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'carrier') THEN
    ALTER TABLE public.orders ADD COLUMN carrier text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'internal_notes') THEN
    ALTER TABLE public.orders ADD COLUMN internal_notes text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'shipped_at') THEN
    ALTER TABLE public.orders ADD COLUMN shipped_at timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'delivered_at') THEN
    ALTER TABLE public.orders ADD COLUMN delivered_at timestamptz;
  END IF;
END $$;

-- Add 'rejected' status to orders
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check CHECK (status IN ('new', 'accepted', 'rejected', 'in_production', 'shipped', 'delivered', 'cancelled'));

-- ========== 3. WHOLESALER_CLIENTS: credit limit, payment terms, notes ==========
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'wholesaler_clients' AND column_name = 'credit_limit') THEN
    ALTER TABLE public.wholesaler_clients ADD COLUMN credit_limit numeric DEFAULT 0 CHECK (credit_limit >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'wholesaler_clients' AND column_name = 'payment_terms') THEN
    ALTER TABLE public.wholesaler_clients ADD COLUMN payment_terms text DEFAULT 'cod' CHECK (payment_terms IN ('cod', 'net7', 'net15', 'net30', 'net60'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'wholesaler_clients' AND column_name = 'notes') THEN
    ALTER TABLE public.wholesaler_clients ADD COLUMN notes text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'wholesaler_clients' AND column_name = 'updated_at') THEN
    ALTER TABLE public.wholesaler_clients ADD COLUMN updated_at timestamptz DEFAULT now();
  END IF;
END $$;

-- ========== 4. SETTLEMENTS: partial payments, payment details ==========
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'settlements' AND column_name = 'amount_paid') THEN
    ALTER TABLE public.settlements ADD COLUMN amount_paid numeric DEFAULT 0 CHECK (amount_paid >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'settlements' AND column_name = 'payment_proof_url') THEN
    ALTER TABLE public.settlements ADD COLUMN payment_proof_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'settlements' AND column_name = 'notes') THEN
    ALTER TABLE public.settlements ADD COLUMN notes text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'settlements' AND column_name = 'reminder_sent_at') THEN
    ALTER TABLE public.settlements ADD COLUMN reminder_sent_at timestamptz;
  END IF;
END $$;

-- ========== 5. SETTLEMENT_PAYMENTS: track partial payments ==========
CREATE TABLE IF NOT EXISTS public.settlement_payments (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  settlement_id uuid NOT NULL REFERENCES public.settlements(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount > 0),
  method text NOT NULL CHECK (method IN ('bank_transfer', 'upi', 'cash', 'cheque', 'other')),
  reference text,
  proof_url text,
  notes text,
  paid_at timestamptz DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS settlement_payments_settlement_id ON public.settlement_payments (settlement_id);

ALTER TABLE public.settlement_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Wholesaler can manage own settlement payments" ON public.settlement_payments;
CREATE POLICY "Wholesaler can manage own settlement payments" ON public.settlement_payments
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.settlements s WHERE s.id = settlement_id AND s.wholesaler_id = auth.uid())
  );

-- ========== 6. OFFERS: client-specific, editable + fix category constraint ==========
-- Update offers category constraint to include all categories used by the app
ALTER TABLE public.offers DROP CONSTRAINT IF EXISTS offers_category_check;
ALTER TABLE public.offers ADD CONSTRAINT offers_category_check 
  CHECK (category IN ('All', 'Ring', 'Rings', 'Earrings', 'Necklace', 'Necklaces', 'Bracelet', 'Bangles', 'Bangle', 'Pendant', 'Pendants', 'Chain', 'Chains', 'Other'));

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'offers' AND column_name = 'client_tier') THEN
    ALTER TABLE public.offers ADD COLUMN client_tier text CHECK (client_tier IS NULL OR client_tier IN ('silver', 'gold', 'platinum'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'offers' AND column_name = 'is_active') THEN
    ALTER TABLE public.offers ADD COLUMN is_active boolean DEFAULT true;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'offers' AND column_name = 'updated_at') THEN
    ALTER TABLE public.offers ADD COLUMN updated_at timestamptz DEFAULT now();
  END IF;
END $$;

-- ========== 7. WHOLESALER_PRICING_RULES: client tier pricing + fix category constraint ==========
-- First, drop the old category constraint and add one with more categories
ALTER TABLE public.wholesaler_pricing_rules DROP CONSTRAINT IF EXISTS wholesaler_pricing_rules_category_check;
ALTER TABLE public.wholesaler_pricing_rules ADD CONSTRAINT wholesaler_pricing_rules_category_check 
  CHECK (category IN ('Ring', 'Rings', 'Earrings', 'Necklace', 'Necklaces', 'Bracelet', 'Bangles', 'Bangle', 'Pendant', 'Pendants', 'Chain', 'Chains', 'Other'));

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'wholesaler_pricing_rules' AND column_name = 'tier_silver_discount') THEN
    ALTER TABLE public.wholesaler_pricing_rules ADD COLUMN tier_silver_discount numeric DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'wholesaler_pricing_rules' AND column_name = 'tier_gold_discount') THEN
    ALTER TABLE public.wholesaler_pricing_rules ADD COLUMN tier_gold_discount numeric DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'wholesaler_pricing_rules' AND column_name = 'tier_platinum_discount') THEN
    ALTER TABLE public.wholesaler_pricing_rules ADD COLUMN tier_platinum_discount numeric DEFAULT 0;
  END IF;
END $$;

-- ========== 8. PROFILES: business settings, logo, invoice config ==========
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'logo_url') THEN
    ALTER TABLE public.profiles ADD COLUMN logo_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'avatar_url') THEN
    ALTER TABLE public.profiles ADD COLUMN avatar_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'invoice_prefix') THEN
    ALTER TABLE public.profiles ADD COLUMN invoice_prefix text DEFAULT 'INV-';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'invoice_start_number') THEN
    ALTER TABLE public.profiles ADD COLUMN invoice_start_number int DEFAULT 1;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'invoice_footer') THEN
    ALTER TABLE public.profiles ADD COLUMN invoice_footer text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'bank_name') THEN
    ALTER TABLE public.profiles ADD COLUMN bank_name text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'bank_account_number') THEN
    ALTER TABLE public.profiles ADD COLUMN bank_account_number text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'bank_ifsc') THEN
    ALTER TABLE public.profiles ADD COLUMN bank_ifsc text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'upi_id') THEN
    ALTER TABLE public.profiles ADD COLUMN upi_id text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'default_gst_rate') THEN
    ALTER TABLE public.profiles ADD COLUMN default_gst_rate numeric DEFAULT 3;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'notify_new_order') THEN
    ALTER TABLE public.profiles ADD COLUMN notify_new_order boolean DEFAULT true;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'notify_payment_received') THEN
    ALTER TABLE public.profiles ADD COLUMN notify_payment_received boolean DEFAULT true;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'notify_low_stock') THEN
    ALTER TABLE public.profiles ADD COLUMN notify_low_stock boolean DEFAULT true;
  END IF;
END $$;

-- ========== 9. Storage bucket for logos and payment proofs ==========
-- Create the bucket (idempotent)
INSERT INTO storage.buckets (id, name, public) 
VALUES ('business-assets', 'business-assets', true) 
ON CONFLICT (id) DO NOTHING;

-- RLS policies for business-assets bucket
DROP POLICY IF EXISTS "Users can upload own business assets" ON storage.objects;
CREATE POLICY "Users can upload own business assets" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'business-assets' 
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users can update own business assets" ON storage.objects;
CREATE POLICY "Users can update own business assets" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'business-assets' 
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Users can delete own business assets" ON storage.objects;
CREATE POLICY "Users can delete own business assets" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'business-assets' 
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Public can read business assets" ON storage.objects;
CREATE POLICY "Public can read business assets" ON storage.objects
  FOR SELECT USING (bucket_id = 'business-assets');
