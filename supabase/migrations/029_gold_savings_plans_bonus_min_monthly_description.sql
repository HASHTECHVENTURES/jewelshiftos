-- Add columns expected by retailer/customer Gold Savings UI.
-- Fixes: "Could not find the 'bonus_percent' column of 'gold_savings_plans' in the schema cache"

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_savings_plans' AND column_name = 'bonus_percent') THEN
    ALTER TABLE public.gold_savings_plans ADD COLUMN bonus_percent numeric CHECK (bonus_percent IS NULL OR (bonus_percent >= 0 AND bonus_percent <= 100));
    COMMENT ON COLUMN public.gold_savings_plans.bonus_percent IS 'Bonus % on plan completion (e.g. 8 for 8% extra gold value).';
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_savings_plans' AND column_name = 'min_monthly_amount') THEN
    ALTER TABLE public.gold_savings_plans ADD COLUMN min_monthly_amount numeric CHECK (min_monthly_amount IS NULL OR min_monthly_amount > 0);
    COMMENT ON COLUMN public.gold_savings_plans.min_monthly_amount IS 'Minimum monthly payment (₹).';
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'gold_savings_plans' AND column_name = 'description') THEN
    ALTER TABLE public.gold_savings_plans ADD COLUMN description text;
  END IF;
END $$;

-- Backfill from existing columns so existing plans work in the app
UPDATE public.gold_savings_plans
SET bonus_percent = bonus_pct
WHERE bonus_percent IS NULL AND bonus_pct IS NOT NULL;

UPDATE public.gold_savings_plans
SET min_monthly_amount = installment_amount
WHERE min_monthly_amount IS NULL AND installment_amount IS NOT NULL;
