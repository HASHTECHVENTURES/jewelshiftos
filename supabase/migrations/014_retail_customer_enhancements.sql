-- Retail & Customer portal enhancements: wishlists, notifications, retail product images, 14K karat

-- ========== 1. WISHLISTS ==========
CREATE TABLE IF NOT EXISTS public.wishlists (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  retail_product_id uuid NOT NULL REFERENCES public.retail_products(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, retail_product_id)
);

CREATE INDEX IF NOT EXISTS wishlists_user_id ON public.wishlists (user_id);

ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own wishlists" ON public.wishlists;
CREATE POLICY "Users can manage own wishlists" ON public.wishlists
  FOR ALL USING (user_id = auth.uid());

-- ========== 2. NOTIFICATIONS ==========
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('order_status', 'payment', 'gold_savings', 'offer', 'system')),
  title text NOT NULL,
  message text,
  data jsonb,
  is_read boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_user_id_unread ON public.notifications (user_id, is_read, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own notifications" ON public.notifications;
CREATE POLICY "Users can read own notifications" ON public.notifications
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Users can update own notifications" ON public.notifications
  FOR UPDATE USING (user_id = auth.uid());

-- ========== 3. RETAIL_PRODUCT_IMAGES (multiple images per retail product) ==========
CREATE TABLE IF NOT EXISTS public.retail_product_images (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  retail_product_id uuid NOT NULL REFERENCES public.retail_products(id) ON DELETE CASCADE,
  image_url text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS retail_product_images_product_id ON public.retail_product_images (retail_product_id, sort_order);

ALTER TABLE public.retail_product_images ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Retailer can manage own retail product images" ON public.retail_product_images;
CREATE POLICY "Retailer can manage own retail product images" ON public.retail_product_images
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.retail_products rp WHERE rp.id = retail_product_id AND rp.retailer_id = auth.uid())
  );

DROP POLICY IF EXISTS "Anyone can read published retail product images" ON public.retail_product_images;
CREATE POLICY "Anyone can read published retail product images" ON public.retail_product_images
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.retail_products rp WHERE rp.id = retail_product_id AND rp.status = 'published')
  );

-- ========== 4. RETAIL_PRODUCTS: add 14K karat, stock_quantity ==========
ALTER TABLE public.retail_products DROP CONSTRAINT IF EXISTS retail_products_karat_check;
ALTER TABLE public.retail_products ADD CONSTRAINT retail_products_karat_check 
  CHECK (karat IN ('14K', '18K', '22K', '24K'));

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'retail_products' AND column_name = 'stock_quantity') THEN
    ALTER TABLE public.retail_products ADD COLUMN stock_quantity int CHECK (stock_quantity IS NULL OR stock_quantity >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'retail_products' AND column_name = 'sku') THEN
    ALTER TABLE public.retail_products ADD COLUMN sku text;
  END IF;
END $$;

-- ========== 5. PROFILES: store settings for retailers ==========
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'store_description') THEN
    ALTER TABLE public.profiles ADD COLUMN store_description text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'store_banner_url') THEN
    ALTER TABLE public.profiles ADD COLUMN store_banner_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'store_contact_phone') THEN
    ALTER TABLE public.profiles ADD COLUMN store_contact_phone text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'store_contact_email') THEN
    ALTER TABLE public.profiles ADD COLUMN store_contact_email text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'store_address') THEN
    ALTER TABLE public.profiles ADD COLUMN store_address text;
  END IF;
END $$;

-- ========== 6. ORDERS: add notes, po_number for B2B checkout ==========
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'delivery_notes') THEN
    ALTER TABLE public.orders ADD COLUMN delivery_notes text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'po_number') THEN
    ALTER TABLE public.orders ADD COLUMN po_number text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'shipping_address') THEN
    ALTER TABLE public.orders ADD COLUMN shipping_address jsonb;
  END IF;
END $$;

-- ========== 7. Storage bucket for retail product images ==========
INSERT INTO storage.buckets (id, name, public) 
VALUES ('retail-products', 'retail-products', true) 
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Retailer can upload retail product images" ON storage.objects;
CREATE POLICY "Retailer can upload retail product images" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'retail-products' 
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Retailer can update retail product images" ON storage.objects;
CREATE POLICY "Retailer can update retail product images" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'retail-products' 
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Retailer can delete retail product images" ON storage.objects;
CREATE POLICY "Retailer can delete retail product images" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'retail-products' 
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Public can read retail product images" ON storage.objects;
CREATE POLICY "Public can read retail product images" ON storage.objects
  FOR SELECT USING (bucket_id = 'retail-products');

-- ========== 8. RLS: Retailer insert for notifications (for order updates) ==========
DROP POLICY IF EXISTS "Retailer can insert notifications for customers" ON public.notifications;
CREATE POLICY "Retailer can insert notifications for customers" ON public.notifications
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o 
      WHERE o.retailer_id = auth.uid() 
      AND o.user_id = notifications.user_id
    )
  );
