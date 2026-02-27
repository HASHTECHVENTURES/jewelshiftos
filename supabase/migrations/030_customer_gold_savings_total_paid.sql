-- Add total_paid column to customer_gold_savings
-- This tracks the cumulative amount paid by the customer

alter table public.customer_gold_savings
  add column if not exists total_paid numeric not null default 0 check (total_paid >= 0);

-- Backfill total_paid from existing transactions
update public.customer_gold_savings cgs
set total_paid = coalesce(
  (
    select sum(amount)
    from public.gold_savings_transactions
    where customer_gold_savings_id = cgs.id
      and status = 'completed'
  ),
  0
);

-- Add comment
comment on column public.customer_gold_savings.total_paid is 'Total amount paid by customer for this enrollment';
