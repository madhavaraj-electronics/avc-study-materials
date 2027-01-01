import { supabase } from "./supabase";
import type {
  DepartmentRow,
  SemesterRow,
  SubjectRow,
  UnitRow,
} from "./database.types";

export type SubjectWithRelations = SubjectRow & {
  department?: Pick<DepartmentRow, "id" | "code" | "name"> | null;
  semester?: Pick<SemesterRow, "id" | "semester_number"> | null;
  unit_count?: number;
};

export type UnitWithRelations = UnitRow & {
  subject?: SubjectWithRelations | null;
};

export type AcademicCounts = {
  departments: number;
  semesters: number;
  subjects: number;
  units: number;
};

export type DepartmentInput = {
  code: string;
  name: string;
  description?: string | null;
};

export type SemesterInput = {
  semester_number: number;
};

export type SubjectInput = {
  department_id: string;
  semester_id: string;
  subject_code: string;
  subject_name: string;
  regulation: string;
  description?: string | null;
};

export type UnitInput = {
  subject_id: string;
  unit_number: number;
  unit_name: string;
  description?: string | null;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireClient() {
  if (!supabase) {
    throw new Error("Supabase client is not configured. Check your environment variables.");
  }
  return supabase;
}

function formatDbError(
  error: { code?: string; message?: string; details?: string } | null,
  entity: "department" | "semester" | "subject" | "unit",
  action: "load" | "save" | "delete",
): Error {
  const code = error?.code || "";
  if (code === "23505") {
    if (entity === "department") {
      return new Error("A department with that code already exists.");
    }
    if (entity === "semester") {
      return new Error("That semester number already exists.");
    }
    if (entity === "subject") {
      return new Error(
        "A subject with the same code and regulation already exists in this department and semester.",
      );
    }
    return new Error("That unit number already exists for the selected subject.");
  }
  if (code === "23503") {
    if (action === "delete") {
      if (entity === "department") {
        return new Error(
          "Cannot delete this department while subjects are still assigned to it. Delete or reassign those subjects first.",
        );
      }
      if (entity === "semester") {
        return new Error(
          "Cannot delete this semester while subjects are still assigned to it. Delete or reassign those subjects first.",
        );
      }
      return new Error("Cannot delete this record because related items still reference it.");
    }
    return new Error("A selected parent record no longer exists. Refresh and try again.");
  }
  if (code === "23514") {
    return new Error("One or more fields failed database validation. Please check your entries.");
  }
  if (code === "42501") {
    return new Error("Administrator permissions are required to modify academic records.");
  }
  return new Error(error?.message || `Unable to ${action} ${entity}.`);
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export async function listDepartments(): Promise<DepartmentRow[]> {
  const client = requireClient();
  const { data, error } = await client
    .from("departments")
    .select("*")
    .order("code", { ascending: true });
  if (error) throw formatDbError(error, "department", "load");
  return data || [];
}

export async function listSemesters(): Promise<SemesterRow[]> {
  const client = requireClient();
  const { data, error } = await client
    .from("semesters")
    .select("*")
    .order("semester_number", { ascending: true });
  if (error) throw formatDbError(error, "semester", "load");
  return data || [];
}

export async function listSubjects(filters?: {
  departmentId?: string;
  semesterId?: string;
  semesterNumber?: number;
  subjectId?: string;
  search?: string;
}): Promise<SubjectWithRelations[]> {
  const client = requireClient();

  const [deptRes, semRes, unitRes] = await Promise.all([
    client.from("departments").select("id, code, name"),
    client.from("semesters").select("id, semester_number"),
    client.from("units").select("subject_id"),
  ]);

  if (deptRes.error) throw formatDbError(deptRes.error, "department", "load");
  if (semRes.error) throw formatDbError(semRes.error, "semester", "load");
  if (unitRes.error) throw formatDbError(unitRes.error, "unit", "load");

  const deptById = new Map((deptRes.data || []).map((d) => [d.id, d]));
  const semById = new Map((semRes.data || []).map((s) => [s.id, s]));
  const unitCounts = new Map<string, number>();
  for (const row of unitRes.data || []) {
    unitCounts.set(row.subject_id, (unitCounts.get(row.subject_id) || 0) + 1);
  }

  let query = client
    .from("subjects")
    .select("*")
    .order("subject_code", { ascending: true });

  if (filters?.subjectId && UUID_RE.test(filters.subjectId)) {
    query = query.eq("id", filters.subjectId);
  }
  if (filters?.departmentId && UUID_RE.test(filters.departmentId)) {
    query = query.eq("department_id", filters.departmentId);
  }
  if (filters?.semesterId && UUID_RE.test(filters.semesterId)) {
    query = query.eq("semester_id", filters.semesterId);
  } else if (filters?.semesterNumber) {
    const matchedSem = (semRes.data || []).find(
      (s) => Number(s.semester_number) === Number(filters.semesterNumber),
    );
    if (!matchedSem) return [];
    query = query.eq("semester_id", matchedSem.id);
  }

  const { data, error } = await query;
  if (error) throw formatDbError(error, "subject", "load");

  let enriched: SubjectWithRelations[] = (data || []).map((s) => ({
    ...s,
    department: deptById.get(s.department_id) || null,
    semester: semById.get(s.semester_id) || null,
    unit_count: unitCounts.get(s.id) || 0,
  }));

  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    enriched = enriched.filter(
      (s) =>
        s.subject_code.toLowerCase().includes(q) ||
        s.subject_name.toLowerCase().includes(q) ||
        s.regulation.toLowerCase().includes(q) ||
        (s.description || "").toLowerCase().includes(q) ||
        (s.department?.code || "").toLowerCase().includes(q) ||
        (s.department?.name || "").toLowerCase().includes(q),
    );
  }

  return enriched;
}

export async function listUnits(filters?: {
  subjectId?: string;
  departmentId?: string;
  semesterId?: string;
  search?: string;
}): Promise<UnitWithRelations[]> {
  const client = requireClient();

  const subjects = await listSubjects({
    departmentId: filters?.departmentId,
    semesterId: filters?.semesterId,
    subjectId: filters?.subjectId,
  });

  if (!subjects.length) return [];

  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const subjectIds = subjects.map((s) => s.id);

  let query = client
    .from("units")
    .select("*")
    .in("subject_id", subjectIds)
    .order("unit_number", { ascending: true });

  const { data, error } = await query;
  if (error) throw formatDbError(error, "unit", "load");

  let enriched: UnitWithRelations[] = (data || []).map((u) => ({
    ...u,
    subject: subjectById.get(u.subject_id) || null,
  }));

  enriched.sort((a, b) => {
    const deptCmp = (a.subject?.department?.code || "").localeCompare(
      b.subject?.department?.code || "",
    );
    if (deptCmp !== 0) return deptCmp;
    const semCmp =
      (a.subject?.semester?.semester_number || 0) -
      (b.subject?.semester?.semester_number || 0);
    if (semCmp !== 0) return semCmp;
    const codeCmp = (a.subject?.subject_code || "").localeCompare(
      b.subject?.subject_code || "",
    );
    if (codeCmp !== 0) return codeCmp;
    return a.unit_number - b.unit_number;
  });

  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    enriched = enriched.filter(
      (u) =>
        u.unit_name.toLowerCase().includes(q) ||
        `unit ${u.unit_number}`.includes(q) ||
        (u.description || "").toLowerCase().includes(q) ||
        (u.subject?.subject_code || "").toLowerCase().includes(q) ||
        (u.subject?.subject_name || "").toLowerCase().includes(q),
    );
  }

  return enriched;
}

export async function getSubjectWithUnits(subjectId: string): Promise<{
  subject: SubjectWithRelations | null;
  units: UnitRow[];
}> {
  const client = requireClient();
  if (!UUID_RE.test(subjectId)) return { subject: null, units: [] };

  const subjects = await listSubjects({ subjectId });
  if (!subjects.length) return { subject: null, units: [] };

  const { data: units, error } = await client
    .from("units")
    .select("*")
    .eq("subject_id", subjectId)
    .order("unit_number", { ascending: true });

  if (error) throw formatDbError(error, "unit", "load");
  return { subject: subjects[0], units: units || [] };
}

export async function getAcademicCounts(): Promise<AcademicCounts> {
  const client = requireClient();
  const [d, s, sub, u] = await Promise.all([
    client.from("departments").select("id", { count: "exact", head: true }),
    client.from("semesters").select("id", { count: "exact", head: true }),
    client.from("subjects").select("id", { count: "exact", head: true }),
    client.from("units").select("id", { count: "exact", head: true }),
  ]);

  if (d.error) throw formatDbError(d.error, "department", "load");
  if (s.error) throw formatDbError(s.error, "semester", "load");
  if (sub.error) throw formatDbError(sub.error, "subject", "load");
  if (u.error) throw formatDbError(u.error, "unit", "load");

  return {
    departments: d.count ?? 0,
    semesters: s.count ?? 0,
    subjects: sub.count ?? 0,
    units: u.count ?? 0,
  };
}

// ---------------------------------------------------------------------------
// Department CRUD (Admin-enforced via Supabase RLS)
// ---------------------------------------------------------------------------

export async function saveDepartment(
  input: DepartmentInput,
  id?: string,
): Promise<DepartmentRow> {
  const client = requireClient();
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  const description = input.description?.trim() || null;

  if (code.length < 2 || code.length > 20) {
    throw new Error("Department code must be between 2 and 20 characters.");
  }
  if (name.length < 2 || name.length > 120) {
    throw new Error("Department name must be between 2 and 120 characters.");
  }

  // Case-insensitive duplicate check before writing
  const { data: existing, error: dupErr } = await client
    .from("departments")
    .select("id, code")
    .ilike("code", code);
  if (dupErr) throw formatDbError(dupErr, "department", "save");
  if ((existing || []).some((row) => row.id !== id)) {
    throw new Error(`Department code "${code}" already exists.`);
  }

  if (id) {
    const { data, error } = await client
      .from("departments")
      .update({ code, name, description })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw formatDbError(error, "department", "save");
    if (!data) throw new Error("Administrator permissions are required to update departments.");
    return data;
  }

  const { data, error } = await client
    .from("departments")
    .insert({ code, name, description })
    .select("*")
    .single();
  if (error) throw formatDbError(error, "department", "save");
  return data;
}

export async function deleteDepartment(id: string): Promise<void> {
  const client = requireClient();
  const { count, error: countErr } = await client
    .from("subjects")
    .select("id", { count: "exact", head: true })
    .eq("department_id", id);
  if (countErr) throw formatDbError(countErr, "department", "delete");
  if ((count ?? 0) > 0) {
    throw new Error(
      `Cannot delete this department because ${count} subject(s) are assigned to it. Delete or reassign those subjects first.`,
    );
  }

  const { data, error } = await client
    .from("departments")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) throw formatDbError(error, "department", "delete");
  if (!data || data.length === 0) {
    throw new Error("Department could not be deleted (it may already be removed or require administrator access).");
  }
}

// ---------------------------------------------------------------------------
// Semester CRUD (Admin-enforced via Supabase RLS)
// ---------------------------------------------------------------------------

export async function saveSemester(
  input: SemesterInput,
  id?: string,
): Promise<SemesterRow> {
  const client = requireClient();
  const num = Number(input.semester_number);

  if (!Number.isInteger(num) || num < 1 || num > 8) {
    throw new Error("Semester number must be a whole number between 1 and 8.");
  }

  const { data: existing, error: dupErr } = await client
    .from("semesters")
    .select("id, semester_number")
    .eq("semester_number", num);
  if (dupErr) throw formatDbError(dupErr, "semester", "save");
  if ((existing || []).some((row) => row.id !== id)) {
    throw new Error(`Semester ${num} already exists.`);
  }

  if (id) {
    const { data, error } = await client
      .from("semesters")
      .update({ semester_number: num })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw formatDbError(error, "semester", "save");
    if (!data) throw new Error("Administrator permissions are required to update semesters.");
    return data;
  }

  const { data, error } = await client
    .from("semesters")
    .insert({ semester_number: num })
    .select("*")
    .single();
  if (error) throw formatDbError(error, "semester", "save");
  return data;
}

export async function deleteSemester(id: string): Promise<void> {
  const client = requireClient();
  const { count, error: countErr } = await client
    .from("subjects")
    .select("id", { count: "exact", head: true })
    .eq("semester_id", id);
  if (countErr) throw formatDbError(countErr, "semester", "delete");
  if ((count ?? 0) > 0) {
    throw new Error(
      `Cannot delete this semester because ${count} subject(s) are assigned to it. Delete or reassign those subjects first.`,
    );
  }

  const { data, error } = await client
    .from("semesters")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) throw formatDbError(error, "semester", "delete");
  if (!data || data.length === 0) {
    throw new Error("Semester could not be deleted (it may already be removed or require administrator access).");
  }
}

// ---------------------------------------------------------------------------
// Subject CRUD (Admin-enforced via Supabase RLS)
// ---------------------------------------------------------------------------

export async function saveSubject(
  input: SubjectInput,
  id?: string,
): Promise<SubjectRow> {
  const client = requireClient();
  const department_id = input.department_id.trim();
  const semester_id = input.semester_id.trim();
  const subject_code = input.subject_code.trim().toUpperCase();
  const subject_name = input.subject_name.trim();
  const regulation = (input.regulation || "R2021").trim().toUpperCase();
  const description = input.description?.trim() || null;

  if (!UUID_RE.test(department_id)) {
    throw new Error("Please select a valid department.");
  }
  if (!UUID_RE.test(semester_id)) {
    throw new Error("Please select a valid semester.");
  }
  if (subject_code.length < 2 || subject_code.length > 24) {
    throw new Error("Subject code must be between 2 and 24 characters.");
  }
  if (subject_name.length < 2 || subject_name.length > 160) {
    throw new Error("Subject name must be between 2 and 160 characters.");
  }
  if (!regulation) {
    throw new Error("Regulation is required (e.g., R2021).");
  }

  const { data: existing, error: dupErr } = await client
    .from("subjects")
    .select("id, subject_code, regulation")
    .eq("department_id", department_id)
    .eq("semester_id", semester_id)
    .ilike("subject_code", subject_code)
    .ilike("regulation", regulation);
  if (dupErr) throw formatDbError(dupErr, "subject", "save");
  if ((existing || []).some((row) => row.id !== id)) {
    throw new Error(
      `Subject "${subject_code}" (${regulation}) already exists in this department and semester.`,
    );
  }

  if (id) {
    const { data, error } = await client
      .from("subjects")
      .update({
        department_id,
        semester_id,
        subject_code,
        subject_name,
        regulation,
        description,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw formatDbError(error, "subject", "save");
    if (!data) throw new Error("Administrator permissions are required to update subjects.");
    return data;
  }

  const { data, error } = await client
    .from("subjects")
    .insert({
      department_id,
      semester_id,
      subject_code,
      subject_name,
      regulation,
      description,
    })
    .select("*")
    .single();
  if (error) throw formatDbError(error, "subject", "save");
  return data;
}

export async function deleteSubject(id: string): Promise<void> {
  const client = requireClient();
  const { data, error } = await client
    .from("subjects")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) throw formatDbError(error, "subject", "delete");
  if (!data || data.length === 0) {
    throw new Error("Subject could not be deleted (it may already be removed or require administrator access).");
  }
}

// ---------------------------------------------------------------------------
// Unit CRUD (Admin-enforced via Supabase RLS)
// ---------------------------------------------------------------------------

export async function saveUnit(
  input: UnitInput,
  id?: string,
): Promise<UnitRow> {
  const client = requireClient();
  const subject_id = input.subject_id.trim();
  const unit_number = Number(input.unit_number);
  const unit_name = input.unit_name.trim();
  const description = input.description?.trim() || null;

  if (!UUID_RE.test(subject_id)) {
    throw new Error("Please select a valid subject.");
  }
  if (!Number.isInteger(unit_number) || unit_number < 1 || unit_number > 10) {
    throw new Error("Unit number must be a whole number between 1 and 10.");
  }
  if (unit_name.length < 2 || unit_name.length > 160) {
    throw new Error("Unit name must be between 2 and 160 characters.");
  }

  const { data: existing, error: dupErr } = await client
    .from("units")
    .select("id, unit_number")
    .eq("subject_id", subject_id)
    .eq("unit_number", unit_number);
  if (dupErr) throw formatDbError(dupErr, "unit", "save");
  if ((existing || []).some((row) => row.id !== id)) {
    throw new Error(`Unit ${unit_number} already exists for the selected subject.`);
  }

  if (id) {
    const { data, error } = await client
      .from("units")
      .update({ subject_id, unit_number, unit_name, description })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw formatDbError(error, "unit", "save");
    if (!data) throw new Error("Administrator permissions are required to update units.");
    return data;
  }

  const { data, error } = await client
    .from("units")
    .insert({ subject_id, unit_number, unit_name, description })
    .select("*")
    .single();
  if (error) throw formatDbError(error, "unit", "save");
  return data;
}

export async function deleteUnit(id: string): Promise<void> {
  const client = requireClient();
  const { data, error } = await client
    .from("units")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) throw formatDbError(error, "unit", "delete");
  if (!data || data.length === 0) {
    throw new Error("Unit could not be deleted (it may already be removed or require administrator access).");
  }
}
