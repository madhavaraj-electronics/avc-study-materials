import { supabase } from "./supabase";
import type {
  AdminAuditLogRow,
  AnnouncementRow,
  DepartmentRow,
  ProfileRow,
  SemesterRow,
} from "./database.types";
import { listMaterials, type MaterialWithRelations } from "./materials";

export type StudentWithRelations = ProfileRow & {
  department?: Pick<DepartmentRow, "id" | "code" | "name"> | null;
  semester?: Pick<SemesterRow, "id" | "semester_number"> | null;
};

export type StudentStats = {
  total: number;
  active: number;
  pending: number;
  suspended: number;
};

export type AnnouncementWithRelations = AnnouncementRow & {
  department?: Pick<DepartmentRow, "id" | "code" | "name"> | null;
  semester?: Pick<SemesterRow, "id" | "semester_number"> | null;
};

export type AnnouncementInput = {
  title: string;
  body: string;
  department_id?: string | null;
  semester_id?: string | null;
  published: boolean;
};

function requireClient() {
  if (!supabase) {
    throw new Error("Supabase client is not configured. Check your environment variables.");
  }
  return supabase;
}

function formatCommunityError(
  error: { code?: string; message?: string } | null,
  entity: "students" | "bookmarks" | "announcements" | "audit logs",
  action: "load" | "save" | "delete",
): Error {
  const msg = error?.message || "";
  const code = error?.code || "";

  if (
    code === "PGRST205" ||
    code === "42P01" ||
    msg.includes("Could not find the table") ||
    msg.includes("does not exist")
  ) {
    return new Error(
      `Database migration required: please run 0006_phase7_students_bookmarks_announcements.sql in Supabase SQL Editor to enable ${entity}.`,
    );
  }
  if (code === "42501" || msg.toLowerCase().includes("row-level security")) {
    return new Error(`You do not have permission to ${action} ${entity}.`);
  }
  if (code === "23505") {
    return new Error("This record already exists.");
  }
  if (code === "23514") {
    return new Error("One or more fields failed database validation.");
  }
  return new Error(msg || `Unable to ${action} ${entity}.`);
}

// ---------------------------------------------------------------------------
// Admin Audit Logs (append-only, admin-enforced via RLS)
// ---------------------------------------------------------------------------

export async function logAdminAction(params: {
  actor?: Pick<ProfileRow, "id" | "email" | "full_name"> | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  targetLabel?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from("admin_audit_logs").insert({
      actor_id: params.actor?.id || null,
      actor_email: params.actor?.email || null,
      actor_name: params.actor?.full_name || null,
      action: params.action,
      target_type: params.targetType,
      target_id: params.targetId || null,
      target_label: params.targetLabel || null,
      details: params.details || {},
    });
  } catch {
    // Non-blocking: never break primary admin action if logging table is not yet migrated.
  }
}

export async function listAuditLogs(limit = 100): Promise<AdminAuditLogRow[]> {
  const client = requireClient();
  const { data, error } = await client
    .from("admin_audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw formatCommunityError(error, "audit logs", "load");
  return data || [];
}

// ---------------------------------------------------------------------------
// Student Management (Admin-enforced via RLS on public.profiles)
// ---------------------------------------------------------------------------

export async function listStudents(): Promise<StudentWithRelations[]> {
  const client = requireClient();
  const [profRes, deptRes, semRes] = await Promise.all([
    client
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false }),
    client.from("departments").select("id, code, name"),
    client.from("semesters").select("id, semester_number"),
  ]);

  if (profRes.error) throw formatCommunityError(profRes.error, "students", "load");

  const deptById = new Map((deptRes.data || []).map((d) => [d.id, d]));
  const semById = new Map((semRes.data || []).map((s) => [s.id, s]));

  return (profRes.data || []).map((p) => ({
    ...p,
    department: p.department_id ? deptById.get(p.department_id) || null : null,
    semester: p.semester_id ? semById.get(p.semester_id) || null : null,
  }));
}

export async function getStudentStats(): Promise<StudentStats> {
  const client = requireClient();
  const { data, error } = await client
    .from("profiles")
    .select("role, approved, suspended")
    .eq("role", "student");

  if (error) throw formatCommunityError(error, "students", "load");

  let active = 0;
  let pending = 0;
  let suspended = 0;
  for (const row of data || []) {
    if (row.suspended) suspended += 1;
    else if (!row.approved) pending += 1;
    else active += 1;
  }

  return {
    total: (data || []).length,
    active,
    pending,
    suspended,
  };
}

export async function updateStudentAccountStatus(
  student: StudentWithRelations,
  next: { approved: boolean; suspended: boolean },
  actor: Pick<ProfileRow, "id" | "email" | "full_name"> | null,
  actionLabel: string,
): Promise<ProfileRow> {
  const client = requireClient();
  if (student.role === "admin") {
    throw new Error("Administrator accounts cannot be modified from Student Management.");
  }

  const { data, error } = await client
    .from("profiles")
    .update({
      approved: next.approved,
      suspended: next.suspended,
    })
    .eq("id", student.id)
    .select("*")
    .single();

  if (error) throw formatCommunityError(error, "students", "save");
  if (!data) {
    throw new Error("Administrator permissions are required to update student accounts.");
  }

  await logAdminAction({
    actor,
    action: actionLabel,
    targetType: "student",
    targetId: student.id,
    targetLabel: student.email,
    details: {
      previous_approved: student.approved,
      previous_suspended: student.suspended,
      approved: next.approved,
      suspended: next.suspended,
    },
  });

  return data;
}

// ---------------------------------------------------------------------------
// Bookmarks (permanent per-student saved study materials)
// ---------------------------------------------------------------------------

export async function listUserBookmarkIds(userId: string): Promise<Set<string>> {
  const client = requireClient();
  const { data, error } = await client
    .from("bookmarks")
    .select("material_id")
    .eq("user_id", userId);

  if (error) throw formatCommunityError(error, "bookmarks", "load");
  return new Set((data || []).map((r) => r.material_id));
}

export async function listBookmarkedMaterials(
  userId: string,
): Promise<MaterialWithRelations[]> {
  const client = requireClient();
  const { data: rows, error } = await client
    .from("bookmarks")
    .select("material_id, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw formatCommunityError(error, "bookmarks", "load");
  if (!rows || !rows.length) return [];

  const allMaterials = await listMaterials({ publishedOnly: true });
  const byId = new Map(allMaterials.map((m) => [m.id, m]));

  return rows
    .map((r) => byId.get(r.material_id))
    .filter((m): m is MaterialWithRelations => Boolean(m));
}

export async function toggleBookmark(
  userId: string,
  materialId: string,
  save: boolean,
): Promise<void> {
  const client = requireClient();
  if (save) {
    const { error } = await client
      .from("bookmarks")
      .upsert(
        { user_id: userId, material_id: materialId },
        { onConflict: "user_id,material_id", ignoreDuplicates: true },
      );
    if (error) throw formatCommunityError(error, "bookmarks", "save");
    return;
  }

  const { error } = await client
    .from("bookmarks")
    .delete()
    .eq("user_id", userId)
    .eq("material_id", materialId);
  if (error) throw formatCommunityError(error, "bookmarks", "delete");
}

// ---------------------------------------------------------------------------
// Announcements (college-wide, department-specific, semester-specific)
// ---------------------------------------------------------------------------

export async function listAnnouncements(options?: {
  publishedOnly?: boolean;
  limit?: number;
}): Promise<AnnouncementWithRelations[]> {
  const client = requireClient();
  const [deptRes, semRes] = await Promise.all([
    client.from("departments").select("id, code, name"),
    client.from("semesters").select("id, semester_number"),
  ]);

  let query = client
    .from("announcements")
    .select("*")
    .order("created_at", { ascending: false });

  if (options?.publishedOnly) {
    query = query.eq("published", true);
  }
  if (options?.limit) {
    query = query.limit(options.limit);
  }

  const { data, error } = await query;
  if (error) throw formatCommunityError(error, "announcements", "load");

  const deptById = new Map((deptRes.data || []).map((d) => [d.id, d]));
  const semById = new Map((semRes.data || []).map((s) => [s.id, s]));

  return (data || []).map((a) => ({
    ...a,
    department: a.department_id ? deptById.get(a.department_id) || null : null,
    semester: a.semester_id ? semById.get(a.semester_id) || null : null,
  }));
}

export async function saveAnnouncement(
  input: AnnouncementInput,
  actor: Pick<ProfileRow, "id" | "email" | "full_name"> | null,
  id?: string,
): Promise<AnnouncementRow> {
  const client = requireClient();
  const title = input.title.trim();
  const body = input.body.trim();
  const department_id = input.department_id?.trim() || null;
  const semester_id = input.semester_id?.trim() || null;
  const published = Boolean(input.published);

  if (title.length < 2 || title.length > 160) {
    throw new Error("Announcement title must be between 2 and 160 characters.");
  }
  if (body.length < 2 || body.length > 4000) {
    throw new Error("Announcement message must be between 2 and 4000 characters.");
  }

  if (id) {
    const { data, error } = await client
      .from("announcements")
      .update({ title, body, department_id, semester_id, published })
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw formatCommunityError(error, "announcements", "save");
    if (!data) throw new Error("Administrator permissions are required to update announcements.");

    await logAdminAction({
      actor,
      action: "Updated announcement",
      targetType: "announcement",
      targetId: data.id,
      targetLabel: title,
      details: { department_id, semester_id, published },
    });
    return data;
  }

  const { data, error } = await client
    .from("announcements")
    .insert({
      title,
      body,
      department_id,
      semester_id,
      published,
      created_by: actor?.id || null,
    })
    .select("*")
    .single();

  if (error) throw formatCommunityError(error, "announcements", "save");

  await logAdminAction({
    actor,
    action: published ? "Published announcement" : "Created draft announcement",
    targetType: "announcement",
    targetId: data.id,
    targetLabel: title,
    details: { department_id, semester_id, published },
  });

  return data;
}

export async function setAnnouncementPublished(
  announcement: AnnouncementWithRelations,
  published: boolean,
  actor: Pick<ProfileRow, "id" | "email" | "full_name"> | null,
): Promise<AnnouncementRow> {
  const client = requireClient();
  const { data, error } = await client
    .from("announcements")
    .update({ published })
    .eq("id", announcement.id)
    .select("*")
    .single();

  if (error) throw formatCommunityError(error, "announcements", "save");
  if (!data) {
    throw new Error("Administrator permissions are required to update announcements.");
  }

  await logAdminAction({
    actor,
    action: published ? "Published announcement" : "Unpublished announcement",
    targetType: "announcement",
    targetId: data.id,
    targetLabel: announcement.title,
  });

  return data;
}

export async function deleteAnnouncement(
  announcement: Pick<AnnouncementRow, "id" | "title">,
  actor: Pick<ProfileRow, "id" | "email" | "full_name"> | null,
): Promise<void> {
  const client = requireClient();
  const { data, error } = await client
    .from("announcements")
    .delete()
    .eq("id", announcement.id)
    .select("id");

  if (error) throw formatCommunityError(error, "announcements", "delete");
  if (!data || data.length === 0) {
    throw new Error("Announcement could not be deleted (may require administrator access).");
  }

  await logAdminAction({
    actor,
    action: "Deleted announcement",
    targetType: "announcement",
    targetId: announcement.id,
    targetLabel: announcement.title,
  });
}

export function describeAnnouncementScope(a: AnnouncementWithRelations): string {
  if (!a.department && !a.semester) return "College-wide";
  const parts: string[] = [];
  if (a.department) parts.push(a.department.code);
  if (a.semester) parts.push(`Semester ${a.semester.semester_number}`);
  return parts.join(" · ");
}
