-- A.V.C. Study Materials Portal — Phase 2 Database Foundation
-- Run this migration in the Supabase SQL Editor for project: vhsqelxylapkmzhbodft
-- Idempotent, safe to re-run, enforces Row Level Security (RLS) on every table.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  code text not null unique check (char_length(trim(code)) between 2 and 20),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.semesters (
  id uuid primary key default gen_random_uuid(),
  semester_number integer not null unique check (semester_number between 1 and 8),
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name is null or char_length(trim(full_name)) between 2 and 120),
  email text not null unique,
  register_number text unique check (
    register_number is null or register_number ~ '^[A-Za-z0-9\-]{4,32}$'
  ),
  department_id uuid references public.departments (id) on delete set null,
  semester_id uuid references public.semesters (id) on delete set null,
  role text not null default 'student' check (role in ('student', 'admin')),
  approved boolean not null default true,
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments (id) on delete restrict,
  semester_id uuid not null references public.semesters (id) on delete restrict,
  subject_code text not null check (char_length(trim(subject_code)) between 2 and 24),
  subject_name text not null check (char_length(trim(subject_name)) between 2 and 160),
  regulation text not null default 'R2021',
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (department_id, semester_id, subject_code, regulation)
);

create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  unit_number integer not null check (unit_number between 1 and 10),
  unit_name text not null check (char_length(trim(unit_name)) between 2 and 160),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subject_id, unit_number)
);

create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects (id) on delete cascade,
  unit_id uuid references public.units (id) on delete set null,
  title text not null check (char_length(trim(title)) between 2 and 200),
  description text,
  category text not null default 'lecture_notes' check (
    category in (
      'syllabus',
      'lecture_notes',
      'question_paper',
      'important_questions',
      'lab_manual',
      'other'
    )
  ),
  file_path text,
  file_name text,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes > 0),
  page_count integer check (page_count is null or page_count > 0),
  allow_download boolean not null default true,
  published boolean not null default false,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Indexes
-- ---------------------------------------------------------------------------

create index if not exists idx_profiles_department_id on public.profiles (department_id);
create index if not exists idx_profiles_semester_id on public.profiles (semester_id);
create index if not exists idx_subjects_department_semester on public.subjects (department_id, semester_id);
create index if not exists idx_units_subject_id on public.units (subject_id);
create index if not exists idx_materials_subject_id on public.materials (subject_id);
create index if not exists idx_materials_unit_id on public.materials (unit_id);
create index if not exists idx_materials_published on public.materials (published);

-- ---------------------------------------------------------------------------
-- 3. Utility Triggers & Safe Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_departments_updated_at on public.departments;
create trigger trg_departments_updated_at
  before update on public.departments
  for each row execute function public.set_updated_at();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_subjects_updated_at on public.subjects;
create trigger trg_subjects_updated_at
  before update on public.subjects
  for each row execute function public.set_updated_at();

drop trigger if exists trg_units_updated_at on public.units;
create trigger trg_units_updated_at
  before update on public.units
  for each row execute function public.set_updated_at();

drop trigger if exists trg_materials_updated_at on public.materials;
create trigger trg_materials_updated_at
  before update on public.materials
  for each row execute function public.set_updated_at();

-- Helper to check admin role without causing RLS recursion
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
      and suspended = false
  );
$$;

-- Prevent students from modifying their own role / approval / suspension status
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    new.role = old.role;
    new.approved = old.approved;
    new.suspended = old.suspended;
    new.email = old.email;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_privileges on public.profiles;
create trigger trg_protect_profile_privileges
  before update on public.profiles
  for each row execute function public.protect_profile_privileges();

-- Auto-create student profile when a new auth user signs up (always role = 'student')
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, approved, suspended)
  values (
    new.id,
    new.email,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    'student',
    true,
    false
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 4. Row Level Security (RLS)
-- ---------------------------------------------------------------------------

alter table public.departments enable row level security;
alter table public.semesters enable row level security;
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.units enable row level security;
alter table public.materials enable row level security;

-- Departments: public read, admin write
drop policy if exists "departments_read_all" on public.departments;
create policy "departments_read_all" on public.departments
  for select using (true);

drop policy if exists "departments_admin_all" on public.departments;
create policy "departments_admin_all" on public.departments
  for all using (public.is_admin()) with check (public.is_admin());

-- Semesters: public read, admin write
drop policy if exists "semesters_read_all" on public.semesters;
create policy "semesters_read_all" on public.semesters
  for select using (true);

drop policy if exists "semesters_admin_all" on public.semesters;
create policy "semesters_admin_all" on public.semesters
  for all using (public.is_admin()) with check (public.is_admin());

-- Subjects: public read, admin write
drop policy if exists "subjects_read_all" on public.subjects;
create policy "subjects_read_all" on public.subjects
  for select using (true);

drop policy if exists "subjects_admin_all" on public.subjects;
create policy "subjects_admin_all" on public.subjects
  for all using (public.is_admin()) with check (public.is_admin());

-- Units: public read, admin write
drop policy if exists "units_read_all" on public.units;
create policy "units_read_all" on public.units
  for select using (true);

drop policy if exists "units_admin_all" on public.units;
create policy "units_admin_all" on public.units
  for all using (public.is_admin()) with check (public.is_admin());

-- Materials: public read published only, admin read/write all
drop policy if exists "materials_read_published" on public.materials;
create policy "materials_read_published" on public.materials
  for select using (published = true or public.is_admin());

drop policy if exists "materials_admin_all" on public.materials;
create policy "materials_admin_all" on public.materials
  for all using (public.is_admin()) with check (public.is_admin());

-- Profiles: users read/update own profile, admins read/manage all
drop policy if exists "profiles_read_own_or_admin" on public.profiles;
create policy "profiles_read_own_or_admin" on public.profiles
  for select using (auth.uid() = id or public.is_admin());

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin" on public.profiles
  for update using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

-- ---------------------------------------------------------------------------
-- 5. Reference Seed Data (Departments & Semesters)
-- ---------------------------------------------------------------------------

insert into public.departments (code, name, description) values
  ('ECE', 'Electronics & Communication Engineering', 'Analog and digital circuits, signal processing, communication systems, and VLSI.'),
  ('CSE', 'Computer Science & Engineering', 'Core computing, algorithms, databases, operating systems, and software engineering.'),
  ('EEE', 'Electrical & Electronics Engineering', 'Power systems, electrical machines, control engineering, and power electronics.'),
  ('MECH', 'Mechanical Engineering', 'Thermodynamics, fluid mechanics, manufacturing processes, and machine design.'),
  ('CIVIL', 'Civil Engineering', 'Structural analysis, geotechnical engineering, transportation, and hydrology.'),
  ('AI & DS', 'Artificial Intelligence & Data Science', 'Machine learning, statistical modeling, data engineering, and neural networks.')
on conflict (code) do nothing;

insert into public.semesters (semester_number) values
  (1), (2), (3), (4), (5), (6), (7), (8)
on conflict (semester_number) do nothing;
