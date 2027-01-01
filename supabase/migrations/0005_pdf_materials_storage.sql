-- A.V.C. Study Materials Portal — PDF Materials Management & Storage
-- Safe, non-destructive, and idempotent. Preserves all existing records and security policies.
-- Run in Supabase Dashboard → SQL Editor.

-- 1. Add pricing and analytics columns to existing public.materials table (if missing).
alter table public.materials
  add column if not exists download_price_paise integer not null default 0 check (download_price_paise >= 0),
  add column if not exists view_count integer not null default 0 check (view_count >= 0),
  add column if not exists download_count integer not null default 0 check (download_count >= 0);

-- Helpful indexes for filtering & sorting.
create index if not exists idx_materials_category on public.materials (category);
create index if not exists idx_materials_created_at on public.materials (created_at desc);
create index if not exists idx_materials_file_path on public.materials (file_path) where file_path is not null;

-- 2. Create/configure private Supabase Storage bucket for PDFs (max 4 MB, PDF only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'study-materials',
  'study-materials',
  false,
  4194304,
  array['application/pdf']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 4194304,
  allowed_mime_types = array['application/pdf'];

-- 3. Harden Storage RLS policies on storage.objects for bucket 'study-materials'.
--    Existing policies on other buckets are not touched.
drop policy if exists "study_materials_admin_select" on storage.objects;
create policy "study_materials_admin_select" on storage.objects
  for select using (
    bucket_id = 'study-materials' and public.is_admin()
  );

drop policy if exists "study_materials_admin_insert" on storage.objects;
create policy "study_materials_admin_insert" on storage.objects
  for insert with check (
    bucket_id = 'study-materials' and public.is_admin()
  );

drop policy if exists "study_materials_admin_update" on storage.objects;
create policy "study_materials_admin_update" on storage.objects
  for update using (
    bucket_id = 'study-materials' and public.is_admin()
  )
  with check (
    bucket_id = 'study-materials' and public.is_admin()
  );

drop policy if exists "study_materials_admin_delete" on storage.objects;
create policy "study_materials_admin_delete" on storage.objects
  for delete using (
    bucket_id = 'study-materials' and public.is_admin()
  );

-- Authorized, active (approved & non-suspended) students can read published PDFs online for free.
-- Unpublished drafts and suspended users are strictly blocked.
drop policy if exists "study_materials_student_read_published" on storage.objects;
create policy "study_materials_student_read_published" on storage.objects
  for select using (
    bucket_id = 'study-materials'
    and public.is_active_user()
    and exists (
      select 1
      from public.materials m
      where m.file_path = storage.objects.name
        and m.published = true
    )
  );

-- 4. Keep public.materials RLS strictly enforced (admins full CRUD; active students/public read published only).
alter table public.materials enable row level security;

drop policy if exists "materials_read_published" on public.materials;
create policy "materials_read_published" on public.materials
  for select using (
    (published = true and (auth.uid() is null or public.is_active_user()))
    or public.is_admin()
  );

drop policy if exists "materials_admin_all" on public.materials;
create policy "materials_admin_all" on public.materials
  for all using (public.is_admin()) with check (public.is_admin());

-- 5. Safe atomic view & download counter RPCs (never grant UPDATE on materials to students).
create or replace function public.increment_material_view(p_material_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.materials
  set view_count = view_count + 1
  where id = p_material_id
    and (
      public.is_admin()
      or (published = true and public.is_active_user())
    );
end;
$$;

create or replace function public.increment_material_download(p_material_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.materials
  set download_count = download_count + 1
  where id = p_material_id
    and (
      public.is_admin()
      or (
        published = true
        and public.is_active_user()
        and allow_download = true
        and download_price_paise = 0
      )
    );
end;
$$;

revoke all on function public.increment_material_view(uuid) from public;
grant execute on function public.increment_material_view(uuid) to authenticated;

revoke all on function public.increment_material_download(uuid) from public;
grant execute on function public.increment_material_download(uuid) to authenticated;
