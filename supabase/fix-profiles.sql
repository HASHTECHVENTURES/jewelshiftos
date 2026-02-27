-- Run this in Supabase SQL Editor if login works but you get 500 when loading profile
-- It ensures every auth user has a row in profiles (fixes "trigger ran before table existed" or missing rows)

-- Backfill: insert profile for any auth user that doesn't have one
insert into public.profiles (id, email, role)
select u.id, u.email, coalesce(u.raw_user_meta_data->>'role', 'retailer')
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
on conflict (id) do nothing;

-- Set your wholesaler user (replace with the email you use to log in)
-- update public.profiles set role = 'wholesaler' where email = 'wholesaler@jewelshift.com';
