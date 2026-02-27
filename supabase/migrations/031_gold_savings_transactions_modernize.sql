-- Modernize gold_savings_transactions schema
-- Add columns that the app expects: customer_gold_savings_id, amount, status, type

-- Add new columns
alter table public.gold_savings_transactions
  add column if not exists customer_gold_savings_id uuid references public.customer_gold_savings(id) on delete cascade,
  add column if not exists amount numeric check (amount >= 0),
  add column if not exists status text default 'completed' check (status in ('pending', 'completed', 'failed')),
  add column if not exists type text default 'deposit' check (type in ('deposit', 'withdrawal', 'bonus'));

-- Backfill customer_gold_savings_id from enrollment_id
update public.gold_savings_transactions
set customer_gold_savings_id = enrollment_id
where customer_gold_savings_id is null;

-- Backfill amount from amount_paid
update public.gold_savings_transactions
set amount = amount_paid
where amount is null;

-- Make customer_gold_savings_id and amount NOT NULL after backfill
alter table public.gold_savings_transactions
  alter column customer_gold_savings_id set not null,
  alter column amount set not null;

-- Create index on new column
create index if not exists gold_savings_transactions_customer_gold_savings_id 
  on public.gold_savings_transactions (customer_gold_savings_id);

-- Add comments
comment on column public.gold_savings_transactions.customer_gold_savings_id is 'Reference to customer gold savings enrollment';
comment on column public.gold_savings_transactions.amount is 'Transaction amount';
comment on column public.gold_savings_transactions.status is 'Transaction status: pending, completed, failed';
comment on column public.gold_savings_transactions.type is 'Transaction type: deposit, withdrawal, bonus';
