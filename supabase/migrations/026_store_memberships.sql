-- store_memberships: tracks a customer's request to join a retailer's store.
-- A customer must be approved before they can browse/order from that store.

CREATE TABLE IF NOT EXISTS public.store_memberships (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  retailer_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status        text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'approved', 'rejected')),
  note          text,          -- optional message from customer on request
  retailer_note text,          -- optional message from retailer on approval/rejection
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT store_memberships_unique UNIQUE (customer_id, retailer_id)
);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.touch_store_memberships_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS store_memberships_updated_at ON public.store_memberships;
CREATE TRIGGER store_memberships_updated_at
  BEFORE UPDATE ON public.store_memberships
  FOR EACH ROW EXECUTE FUNCTION public.touch_store_memberships_updated_at();

-- RLS
ALTER TABLE public.store_memberships ENABLE ROW LEVEL SECURITY;

-- Customer: can create their own request and read their own rows
CREATE POLICY "Customer can insert own membership request"
  ON public.store_memberships FOR INSERT
  WITH CHECK (auth.uid() = customer_id);

CREATE POLICY "Customer can read own membership rows"
  ON public.store_memberships FOR SELECT
  USING (auth.uid() = customer_id);

-- Retailer: can read and update (approve/reject) requests for their store
CREATE POLICY "Retailer can read their store memberships"
  ON public.store_memberships FOR SELECT
  USING (auth.uid() = retailer_id);

CREATE POLICY "Retailer can update their store memberships"
  ON public.store_memberships FOR UPDATE
  USING (auth.uid() = retailer_id)
  WITH CHECK (auth.uid() = retailer_id);

-- Enable realtime so retailer sees requests live
ALTER PUBLICATION supabase_realtime ADD TABLE public.store_memberships;

-- Allow retailers to read profiles of customers who have a membership request for their store
CREATE OR REPLACE FUNCTION public.get_retailer_customer_ids()
RETURNS SETOF uuid
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
    SELECT customer_id FROM public.store_memberships WHERE retailer_id = auth.uid();
EXCEPTION WHEN OTHERS THEN
  RETURN;
END;
$$;

DROP POLICY IF EXISTS "Retailer can read profiles of store customers" ON public.profiles;
CREATE POLICY "Retailer can read profiles of store customers"
  ON public.profiles FOR SELECT
  USING (
    id IN (SELECT public.get_retailer_customer_ids())
  );
