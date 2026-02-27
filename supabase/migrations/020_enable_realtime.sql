-- Enable Supabase Realtime for all key tables so all 4 portals get live updates.
-- Run in Supabase SQL Editor. Idempotent (safe to run multiple times).

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.gold_rate;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.retail_products;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_notifications;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.settlements;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.order_items;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.retail_order_items;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.customer_gold_savings;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.gold_savings_transactions;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.offers;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.gold_rate_history;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.wholesaler_clients;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.settlement_payments;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN OTHERS THEN RAISE NOTICE '%', SQLERRM; END $$;
