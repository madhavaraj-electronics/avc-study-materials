-- A.V.C. Study Materials Portal — Corrective Migration: Fix Admin Role Assignment
-- Safe, non-destructive, and idempotent. Preserves RLS, all accounts, and all existing data.
-- Run in Supabase Dashboard → SQL Editor.
--
-- ROOT CAUSE:
--   public.protect_profile_privileges() was SECURITY DEFINER and only checked `if not public.is_admin()`.
--   In the Supabase SQL Editor and Table Editor, auth.uid() is NULL, so public.is_admin() returned FALSE.
--   That caused trg_protect_profile_privileges to silently revert `new.role` back to `old.role` ('student')
--   even when executed by an authorized database administrator (`postgres` / `supabase_admin`).
--
-- FIX:
--   Change protect_profile_privileges() to SECURITY INVOKER so `current_user` reflects the real caller:
--     1. Allow privileged database/service contexts (`postgres`, `supabase_admin`, `service_role`)
--        ONLY when the caller does NOT carry an `anon` or `authenticated` end-user JWT role.
--     2. Allow verified active portal administrators (`public.is_admin() = true`).
--     3. For everyone else (including students updating their own profile via API or UI),
--        silently preserve id, role, approved, suspended, email, and created_at.

-- 1. Ensure minimal helper functions remain hardened and executable.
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

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

revoke all on function public.is_active_user() from public;
grant execute on function public.is_active_user() to anon, authenticated;

-- 2. Replace protect_profile_privileges() with SECURITY INVOKER caller check.
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_jwt_role text := auth.role();
begin
  -- Authorized DB admin contexts (Supabase SQL Editor / Table Editor) and server-side service_role.
  -- Explicitly excludes any request running with an `anon` or `authenticated` end-user JWT.
  if (
    current_user in ('postgres', 'supabase_admin', 'service_role')
    and coalesce(v_jwt_role, '') not in ('anon', 'authenticated')
  ) or v_jwt_role = 'service_role' then
    return new;
  end if;

  -- Active, approved, non-suspended portal administrators.
  if public.is_admin() then
    return new;
  end if;

  -- Students and all other non-admin callers cannot modify privileged or immutable fields.
  new.id = old.id;
  new.role = old.role;
  new.approved = old.approved;
  new.suspended = old.suspended;
  new.email = old.email;
  new.created_at = old.created_at;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_privileges on public.profiles;
create trigger trg_protect_profile_privileges
  before update on public.profiles
  for each row execute function public.protect_profile_privileges();

-- 3. Confirm RLS stays enabled and policies remain strictly enforced.
alter table public.profiles enable row level security;

drop policy if exists "profiles_read_own_or_admin" on public.profiles;
create policy "profiles_read_own_or_admin" on public.profiles
  for select using (auth.uid() = id or public.is_admin());

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin" on public.profiles
  for update
  using ((auth.uid() = id and public.is_active_user()) or public.is_admin())
  with check ((auth.uid() = id and public.is_active_user()) or public.is_admin());

-- 4. Ensure profile row exists for madhavarajece19@gmail.com (if already in auth.users),
--    then promote to administrator without affecting any other account.
insert into public.profiles (id, email, full_name, role, approved, suspended)
select
  u.id,
  lower(u.email),
  nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), ''),
  'student',
  true,
  false
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
  and lower(u.email) = lower('madhavarajece19@gmail.com')
on conflict (id) do nothing;

update public.profiles p
set role = 'admin',
    approved = true,
    suspended = false
from auth.users u
where u.id = p.id
  and lower(u.email) = lower('madhavarajece19@gmail.com');

-- 5. Verify the persisted administrator record immediately after running.
select
  p.id,
  p.email,
  p.full_name,
  p.role,
  p.approved,
  p.suspended,
  p.updated_at
from public.profiles p
where lower(p.email) = lower('madhavarajece19@gmail.com');
