-- Quick Fix: Run this SQL in Supabase Dashboard SQL Editor
-- Go to: https://supabase.com/dashboard/project/vdhetzrsijxajuhuetqe/sql/new

-- This allows customers to make payments to their own gold savings enrollments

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
