-- Add RLS policy for customers to insert their own gold savings transactions
-- Currently only retailers can insert, but customers need to make payments too

drop policy if exists "Customer can insert own gold savings transactions" on public.gold_savings_transactions;
create policy "Customer can insert own gold savings transactions" 
  on public.gold_savings_transactions 
  for insert 
  with check (
    exists (
      select 1 
      from public.customer_gold_savings c 
      where c.id = enrollment_id 
        and c.customer_id = auth.uid()
    )
  );
