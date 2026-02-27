-- Admin activity log for audit trail (who did what, when)
-- Run after 010. Idempotent.

create table if not exists public.admin_activity_log (
  id uuid primary key default uuid_generate_v4(),
  action text not null,
  entity_type text not null check (entity_type in ('order', 'user', 'gold_rate', 'other')),
  entity_id text,
  done_by uuid references auth.users(id) on delete set null,
  details jsonb default '{}',
  created_at timestamptz default now()
);

create index if not exists admin_activity_log_created_at on public.admin_activity_log (created_at desc);
create index if not exists admin_activity_log_entity on public.admin_activity_log (entity_type, entity_id);

alter table public.admin_activity_log enable row level security;

drop policy if exists "Admin can insert activity log" on public.admin_activity_log;
create policy "Admin can insert activity log" on public.admin_activity_log
  for insert with check (public.get_my_role() = 'admin');

drop policy if exists "Admin can read activity log" on public.admin_activity_log;
create policy "Admin can read activity log" on public.admin_activity_log
  for select using (public.get_my_role() = 'admin');
