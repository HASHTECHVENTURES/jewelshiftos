-- Set profile name and company from signup metadata (retailer store name)
-- Ensures handle_new_user inserts name and company when present in raw_user_meta_data.

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'company') then
    alter table public.profiles add column company text;
  end if;
end $$;

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, role, name, company)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'role', 'retailer'),
    new.raw_user_meta_data->>'name',
    new.raw_user_meta_data->>'company'
  );
  return new;
end;
$$ language plpgsql security definer;
