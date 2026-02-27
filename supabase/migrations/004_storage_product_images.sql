-- Product images bucket: public read, authenticated upload (wholesalers)
-- Run after 003. Idempotent.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Allow authenticated users to upload to product-images (path: user_id/filename)
drop policy if exists "Wholesalers can upload product images" on storage.objects;
create policy "Wholesalers can upload product images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'product-images'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow authenticated users to update/delete their own uploads
drop policy if exists "Wholesalers can update own product images" on storage.objects;
create policy "Wholesalers can update own product images"
on storage.objects for update to authenticated
using ( bucket_id = 'product-images' and (storage.foldername(name))[1] = auth.uid()::text );

drop policy if exists "Wholesalers can delete own product images" on storage.objects;
create policy "Wholesalers can delete own product images"
on storage.objects for delete to authenticated
using ( bucket_id = 'product-images' and (storage.foldername(name))[1] = auth.uid()::text );

-- Public read is handled by bucket public = true (no SELECT policy needed for public URLs).
