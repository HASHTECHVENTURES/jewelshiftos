-- Add per-karat gold rates + platform_settings table
-- Run after 015. Idempotent.

-- ========== 1. GOLD_RATE: add per-karat columns ==========
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_rate' AND column_name = 'rate_24k') THEN
    ALTER TABLE public.gold_rate ADD COLUMN rate_24k numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_rate' AND column_name = 'rate_22k') THEN
    ALTER TABLE public.gold_rate ADD COLUMN rate_22k numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_rate' AND column_name = 'rate_18k') THEN
    ALTER TABLE public.gold_rate ADD COLUMN rate_18k numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_rate' AND column_name = 'rate_14k') THEN
    ALTER TABLE public.gold_rate ADD COLUMN rate_14k numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_rate' AND column_name = 'effective_date') THEN
    ALTER TABLE public.gold_rate ADD COLUMN effective_date date DEFAULT CURRENT_DATE;
  END IF;
END $$;

-- Set initial values based on rate_per_gm (assumed to be 24K rate) if NULL
UPDATE public.gold_rate
SET 
  rate_24k = COALESCE(rate_24k, rate_per_gm),
  rate_22k = COALESCE(rate_22k, rate_per_gm * 0.916),
  rate_18k = COALESCE(rate_18k, rate_per_gm * 0.75),
  rate_14k = COALESCE(rate_14k, rate_per_gm * 0.585)
WHERE rate_24k IS NULL;

-- ========== 2. GOLD_RATE_HISTORY: add per-karat columns ==========
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_rate_history' AND column_name = 'rate_24k') THEN
    ALTER TABLE public.gold_rate_history ADD COLUMN rate_24k numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_rate_history' AND column_name = 'rate_22k') THEN
    ALTER TABLE public.gold_rate_history ADD COLUMN rate_22k numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_rate_history' AND column_name = 'rate_18k') THEN
    ALTER TABLE public.gold_rate_history ADD COLUMN rate_18k numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_rate_history' AND column_name = 'rate_14k') THEN
    ALTER TABLE public.gold_rate_history ADD COLUMN rate_14k numeric;
  END IF;
END $$;

-- ========== 3. Update gold_rate_audit trigger to include karat rates ==========
CREATE OR REPLACE FUNCTION public.gold_rate_audit()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.gold_rate_history (rate_per_gm, rate_24k, rate_22k, rate_18k, rate_14k, updated_by)
  VALUES (NEW.rate_per_gm, NEW.rate_24k, NEW.rate_22k, NEW.rate_18k, NEW.rate_14k, NEW.updated_by);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ========== 4. PLATFORM_SETTINGS: global config for admin ==========
CREATE TABLE IF NOT EXISTS public.platform_settings (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  setting_key text NOT NULL UNIQUE,
  setting_value jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read platform settings" ON public.platform_settings;
CREATE POLICY "Anyone can read platform settings" ON public.platform_settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin can manage platform settings" ON public.platform_settings;
CREATE POLICY "Admin can manage platform settings" ON public.platform_settings
  FOR ALL USING (public.get_my_role() = 'admin');

-- Insert default settings if not exist
INSERT INTO public.platform_settings (setting_key, setting_value) VALUES
  ('commission', '{"wholesaler_percent": 0, "retailer_percent": 0}'),
  ('gst', '{"default_rate": 3, "jewelry_rate": 3}'),
  ('shipping', '{"default_fee": 0, "free_above": 0}'),
  ('branding', '{"platform_name": "JewelShift", "support_email": "", "support_phone": ""}')
ON CONFLICT (setting_key) DO NOTHING;

-- ========== 5. PROFILES: add account_status for approval workflow ==========
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'account_status') THEN
    ALTER TABLE public.profiles ADD COLUMN account_status text DEFAULT 'active' CHECK (account_status IN ('pending', 'active', 'suspended'));
  END IF;
END $$;

-- ========== 6. PRODUCTS: add moderation fields ==========
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'is_flagged') THEN
    ALTER TABLE public.products ADD COLUMN is_flagged boolean DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'flag_reason') THEN
    ALTER TABLE public.products ADD COLUMN flag_reason text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'admin_notes') THEN
    ALTER TABLE public.products ADD COLUMN admin_notes text;
  END IF;
END $$;

-- Same for retail_products
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'retail_products' AND column_name = 'is_flagged') THEN
    ALTER TABLE public.retail_products ADD COLUMN is_flagged boolean DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'retail_products' AND column_name = 'flag_reason') THEN
    ALTER TABLE public.retail_products ADD COLUMN flag_reason text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'retail_products' AND column_name = 'admin_notes') THEN
    ALTER TABLE public.retail_products ADD COLUMN admin_notes text;
  END IF;
END $$;

-- ========== 7. ORDERS: add refund fields ==========
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'refund_status') THEN
    ALTER TABLE public.orders ADD COLUMN refund_status text CHECK (refund_status IN ('none', 'requested', 'processing', 'completed', 'rejected'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'refund_amount') THEN
    ALTER TABLE public.orders ADD COLUMN refund_amount numeric;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'refund_reason') THEN
    ALTER TABLE public.orders ADD COLUMN refund_reason text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'refunded_at') THEN
    ALTER TABLE public.orders ADD COLUMN refunded_at timestamptz;
  END IF;
END $$;

-- ========== 8. ADMIN_NOTIFICATIONS table ==========
CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  type text NOT NULL CHECK (type IN ('new_signup', 'failed_payment', 'refund_request', 'low_stock', 'flagged_product', 'system')),
  title text NOT NULL,
  message text,
  data jsonb,
  is_read boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_notifications_unread ON public.admin_notifications (is_read, created_at DESC);

ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin can read admin notifications" ON public.admin_notifications;
CREATE POLICY "Admin can read admin notifications" ON public.admin_notifications
  FOR SELECT USING (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS "Admin can update admin notifications" ON public.admin_notifications;
CREATE POLICY "Admin can update admin notifications" ON public.admin_notifications
  FOR UPDATE USING (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS "System can insert admin notifications" ON public.admin_notifications;
CREATE POLICY "System can insert admin notifications" ON public.admin_notifications
  FOR INSERT WITH CHECK (true);

-- ========== 9. ADMIN_ACTIVITY_LOG: create if not exists + update constraint ==========
CREATE TABLE IF NOT EXISTS public.admin_activity_log (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  done_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  details jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_activity_log_created_at ON public.admin_activity_log (created_at DESC);
CREATE INDEX IF NOT EXISTS admin_activity_log_entity ON public.admin_activity_log (entity_type, entity_id);

ALTER TABLE public.admin_activity_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admin can insert activity log" ON public.admin_activity_log;
CREATE POLICY "Admin can insert activity log" ON public.admin_activity_log
  FOR INSERT WITH CHECK (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS "Admin can read activity log" ON public.admin_activity_log;
CREATE POLICY "Admin can read activity log" ON public.admin_activity_log
  FOR SELECT USING (public.get_my_role() = 'admin');

ALTER TABLE public.admin_activity_log DROP CONSTRAINT IF EXISTS admin_activity_log_entity_type_check;
ALTER TABLE public.admin_activity_log ADD CONSTRAINT admin_activity_log_entity_type_check 
  CHECK (entity_type IN ('order', 'user', 'gold_rate', 'product', 'settlement', 'settings', 'other'));
