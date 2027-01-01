-- A.V.C. Study Materials Portal — Phase 3 Student Auth Profile Trigger
-- Execution order:
--   1. Run supabase/migrations/0001_initial_schema.sql FIRST
--   2. Run supabase/migrations/0002_auth_profile_trigger.sql SECOND
--
-- Non-destructive and idempotent: preserves all existing rows and avoids duplicate triggers.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_register_number text;
  v_raw_department text;
  v_department_id uuid;
  v_raw_semester text;
  v_semester_id uuid;
  v_semester_number integer;
begin
  -- Treat all signup metadata as untrusted input.
  v_full_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  if v_full_name is not null and (char_length(v_full_name) < 2 or char_length(v_full_name) > 120) then
    v_full_name := null;
  end if;

  -- Validate register number format and avoid hard failure on duplicate values.
  v_register_number := nullif(upper(trim(coalesce(new.raw_user_meta_data ->> 'register_number', ''))), '');
  if v_register_number is not null then
    if v_register_number !~ '^[A-Za-z0-9\-]{4,32}$' then
      v_register_number := null;
    elsif exists (
      select 1 from public.profiles where register_number = v_register_number
    ) then
      v_register_number := null;
    end if;
  end if;

  -- Validate department reference against public.departments.
  v_raw_department := nullif(trim(coalesce(new.raw_user_meta_data ->> 'department_id', '')), '');
  if v_raw_department is not null and v_raw_department ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select id into v_department_id
    from public.departments
    where id = v_raw_department::uuid
    limit 1;
  end if;

  -- Validate semester reference by UUID or semester_number (1..8).
  v_raw_semester := nullif(trim(coalesce(new.raw_user_meta_data ->> 'semester_id', '')), '');
  if v_raw_semester is not null and v_raw_semester ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select id into v_semester_id
    from public.semesters
    where id = v_raw_semester::uuid
    limit 1;
  end if;

  if v_semester_id is null then
    v_raw_semester := nullif(trim(coalesce(new.raw_user_meta_data ->> 'semester_number', new.raw_user_meta_data ->> 'semester', '')), '');
    if v_raw_semester is not null and v_raw_semester ~ '^[1-8]$' then
      v_semester_number := v_raw_semester::integer;
      select id into v_semester_id
      from public.semesters
      where semester_number = v_semester_number
      limit 1;
    end if;
  end if;

  -- Always enforce student role at the database level; never trust role/admin/approved/suspended metadata.
  insert into public.profiles (
    id,
    full_name,
    email,
    register_number,
    department_id,
    semester_id,
    role,
    approved,
    suspended
  )
  values (
    new.id,
    v_full_name,
    lower(new.email),
    v_register_number,
    v_department_id,
    v_semester_id,
    'student',
    true,
    false
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- Replace the single trigger safely without creating duplicates.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Ensure students can only update permitted columns on their own profile (safe defense-in-depth).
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

-- Backfill any pre-existing auth.users rows missing a profile (non-destructive).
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
on conflict (id) do nothing;
