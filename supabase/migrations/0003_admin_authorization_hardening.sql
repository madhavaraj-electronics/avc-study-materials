-- A.V.C. Study Materials Portal — Phase 4 Admin Authorization Hardening
-- Safe, non-destructive, and idempotent. Preserves all existing records.
-- Run in Supabase Dashboard → SQL Editor AFTER 0001_initial_schema.sql and 0002_auth_profile_trigger.sql.

-- 1. Tighten is_admin() so only active, approved, non-suspended admins pass.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and approved = true
      and suspended = false
  );
$$;

-- 2. Helper to check whether the current user is an active, approved, non-suspended account.
create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and approved = true
      and suspended = false
  );
$$;

-- 3. Tighten profile update policy: suspended or unapproved users cannot edit profiles.
drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin" on public.profiles
  for update
  using ((auth.uid() = id and public.is_active_user()) or public.is_admin())
  with check ((auth.uid() = id and public.is_active_user()) or public.is_admin());

-- 4. Explicit defense-in-depth on privilege protection trigger.
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    new.id = old.id;
    new.role = old.role;
    new.approved = old.approved;
    new.suspended = old.suspended;
    new.email = old.email;
    new.created_at = old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_privileges on public.profiles;
create trigger trg_protect_profile_privileges
  before update on public.profiles
  for each row execute function public.protect_profile_privileges();

-- 5. Ensure function execution permissions are minimal and explicit.
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

revoke all on function public.is_active_user() from public;
grant execute on function public.is_active_user() to anon, authenticated;

-- 6. Materials read policy: published materials are viewable by non-suspended users or public visitors;
--    all drafts and unpublished rows require verified admin privileges.
drop policy if exists "materials_read_published" on public.materials;
create policy "materials_read_published" on public.materials
  for select using (
    (published = true and (auth.uid() is null or public.is_active_user()))
    or public.is_admin()
  );

-- ---------------------------------------------------------------------------
-- First Administrator Setup (run separately after creating the user in
-- Supabase Dashboard → Authentication → Users → Add user):
--
-- update public.profiles p
-- set role = 'admin',
--     approved = true,
--     suspended = false
-- from auth.users u
-- where u.id = p.id
--   and lower(u.email) = lower('your-admin-email@example.com');
-- ---------------------------------------------------------------------------
