-- A.V.C. Study Materials Portal — Phase 7: Student Management, Bookmarks, Announcements & Audit Logs
-- Safe, non-destructive, and idempotent. Preserves all existing records and security policies.
-- Run in Supabase Dashboard → SQL Editor AFTER migrations 0001–0005.

-- ---------------------------------------------------------------------------
-- 1. Bookmarks (permanent per-student saved study materials)
-- ---------------------------------------------------------------------------
create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  material_id uuid not null references public.materials (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, material_id)
);

create index if not exists idx_bookmarks_user_created on public.bookmarks (user_id, created_at desc);
create index if not exists idx_bookmarks_material_id on public.bookmarks (material_id);

alter table public.bookmarks enable row level security;

drop policy if exists "bookmarks_select_own" on public.bookmarks;
create policy "bookmarks_select_own" on public.bookmarks
  for select using (
    (auth.uid() = user_id and public.is_active_user())
    or public.is_admin()
  );

drop policy if exists "bookmarks_insert_own" on public.bookmarks;
create policy "bookmarks_insert_own" on public.bookmarks
  for insert with check (
    (
      auth.uid() = user_id
      and public.is_active_user()
      and exists (
        select 1 from public.materials m
        where m.id = bookmarks.material_id
          and m.published = true
      )
    )
    or (auth.uid() = user_id and public.is_admin())
  );

drop policy if exists "bookmarks_delete_own" on public.bookmarks;
create policy "bookmarks_delete_own" on public.bookmarks
  for delete using (
    auth.uid() = user_id or public.is_admin()
  );

-- ---------------------------------------------------------------------------
-- 2. Announcements (college-wide, department-specific, or semester-specific)
-- ---------------------------------------------------------------------------
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 2 and 160),
  body text not null check (char_length(trim(body)) between 2 and 4000),
  department_id uuid references public.departments (id) on delete set null,
  semester_id uuid references public.semesters (id) on delete set null,
  published boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_announcements_published_created on public.announcements (published, created_at desc);
create index if not exists idx_announcements_department on public.announcements (department_id);
create index if not exists idx_announcements_semester on public.announcements (semester_id);

drop trigger if exists trg_announcements_updated_at on public.announcements;
create trigger trg_announcements_updated_at
  before update on public.announcements
  for each row execute function public.set_updated_at();

alter table public.announcements enable row level security;

drop policy if exists "announcements_read_relevant" on public.announcements;
create policy "announcements_read_relevant" on public.announcements
  for select using (
    public.is_admin()
    or (
      published = true
      and (
        -- Public visitors see college-wide announcements only
        (auth.uid() is null and department_id is null and semester_id is null)
        or (
          -- Active students see college-wide + announcements matching their dept / semester
          public.is_active_user()
          and (
            department_id is null
            or department_id = (select p.department_id from public.profiles p where p.id = auth.uid())
          )
          and (
            semester_id is null
            or semester_id = (select p.semester_id from public.profiles p where p.id = auth.uid())
          )
        )
      )
    )
  );

drop policy if exists "announcements_admin_all" on public.announcements;
create policy "announcements_admin_all" on public.announcements
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- 3. Admin Audit Logs (append-only, admin-only visibility)
-- ---------------------------------------------------------------------------
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  actor_email text,
  actor_name text,
  action text not null check (char_length(trim(action)) between 2 and 120),
  target_type text not null,
  target_id text,
  target_label text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_created on public.admin_audit_logs (created_at desc);
create index if not exists idx_admin_audit_logs_target on public.admin_audit_logs (target_type, target_id);

alter table public.admin_audit_logs enable row level security;

drop policy if exists "audit_logs_admin_select" on public.admin_audit_logs;
create policy "audit_logs_admin_select" on public.admin_audit_logs
  for select using (public.is_admin());

drop policy if exists "audit_logs_admin_insert" on public.admin_audit_logs;
create policy "audit_logs_admin_insert" on public.admin_audit_logs
  for insert with check (
    public.is_admin() and (actor_id is null or actor_id = auth.uid())
  );

-- No UPDATE or DELETE policies are defined on admin_audit_logs (append-only).

-- ---------------------------------------------------------------------------
-- 4. Verify Phase 7 tables exist
-- ---------------------------------------------------------------------------
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in ('bookmarks', 'announcements', 'admin_audit_logs')
order by table_name;
