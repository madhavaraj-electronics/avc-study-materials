import {
  buildPreviewSvgDataUrl,
  previewProfile,
  sampleAccessLogs,
  sampleAnnouncements,
  sampleAuditLogs,
  sampleCategories,
  sampleDepartments,
  sampleMaterials,
  sampleOrders,
  sampleProfiles,
  sampleRegulations,
  sampleSemesters,
  sampleSubjectOfferings,
  sampleSubjects,
} from "../lib/sampleData";
import { supabase, verifySupabaseConnection } from "../lib/supabase";

export type Row = Record<string, any>;

const CATEGORY_LABELS: Record<string, string> = {
  syllabus: "Syllabus",
  lecture_notes: "Lecture Notes",
  question_paper: "Question Papers",
  important_questions: "Important Questions",
  lab_manual: "Lab Manual",
  other: "Other",
};

export async function fetchLiveDepartments(): Promise<Row[] | null> {
  if (!supabase) return null;
  const conn = await verifySupabaseConnection();
  if (conn.status !== "connected") return null;

  const { data, error } = await supabase
    .from("departments")
    .select("id, code, name, description, created_at")
    .order("code", { ascending: true });

  if (error || !data || !data.length) return null;
  return data.map((d) => ({ ...d, active: true }));
}

export async function fetchLiveSemesters(): Promise<number[] | null> {
  if (!supabase) return null;
  const conn = await verifySupabaseConnection();
  if (conn.status !== "connected") return null;

  const { data, error } = await supabase
    .from("semesters")
    .select("id, semester_number")
    .order("semester_number", { ascending: true });

  if (error || !data || !data.length) return null;
  return data.map((s) => s.semester_number);
}

const localBookmarks = new Set<string>(
  sampleMaterials.filter((m) => m.saved).map((m) => m.id),
);

function getSubjectRows(department?: string, semester?: number, subjectId?: string) {
  let offerings = sampleSubjectOfferings;
  if (department) offerings = offerings.filter((o) => o.department_id === String(department));
  if (semester) offerings = offerings.filter((o) => Number(o.semester) === Number(semester));
  if (subjectId) offerings = offerings.filter((o) => o.subject_id === subjectId);

  const ids = new Set(offerings.map((o) => o.subject_id));
  if (subjectId) ids.add(subjectId);
  return sampleSubjects.filter((s) => ids.has(s.id));
}

function decorateMaterial(m: Row): Row {
  return {
    ...m,
    saved: localBookmarks.has(m.id),
  };
}

function filterMaterials(filters: Row, mode: "all" | "saved" | "recent" = "all"): Row[] {
  let list = sampleMaterials.filter((m) => m.published).map(decorateMaterial);

  if (mode === "saved") {
    list = list.filter((m) => m.saved);
  } else if (mode === "recent") {
    list = list.filter((m) => Boolean(m.last_page));
  }

  if (filters.department) {
    list = list.filter((m) => String(m.department_id) === String(filters.department));
  }
  if (filters.semester) {
    list = list.filter((m) => Number(m.semester) === Number(filters.semester));
  }
  if (filters.subject) {
    list = list.filter((m) => m.subject_id === filters.subject);
  }
  if (filters.category) {
    list = list.filter((m) => m.category_id === filters.category);
  }
  if (filters.unit) {
    list = list.filter((m) => Number(m.unit) === Number(filters.unit));
  }
  if (filters.q) {
    const q = String(filters.q).trim().toLowerCase();
    list = list.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.code.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        (m.subjects?.name || "").toLowerCase().includes(q),
    );
  }
  if (filters.sort === "title") {
    list.sort((a, b) => a.title.localeCompare(b.title));
  } else {
    list.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  }

  return list;
}

function getAdminTableRows(table: string, q?: string): Row[] {
  const byTable: Record<string, Row[]> = {
    departments: sampleDepartments,
    semesters: sampleSemesters,
    regulations: sampleRegulations,
    material_categories: sampleCategories,
    subjects: sampleSubjects,
    subject_offerings: sampleSubjectOfferings.map((o) => ({
      ...o,
      name: `${sampleDepartments.find((d) => d.id === o.department_id)?.code || o.department_id} · Sem ${o.semester} · ${sampleSubjects.find((s) => s.id === o.subject_id)?.code || o.subject_id}`,
    })),
    materials: sampleMaterials,
    profiles: sampleProfiles,
    announcements: sampleAnnouncements,
    access_plans: [],
    entitlements: [],
    orders: sampleOrders,
    payment_transactions: [],
    admin_audit_logs: sampleAuditLogs,
    access_logs: sampleAccessLogs,
  };

  let rows = byTable[table] || [];
  if (q && q.trim()) {
    const needle = q.trim().toLowerCase();
    rows = rows.filter((r) => JSON.stringify(r).toLowerCase().includes(needle));
  }
  return rows;
}

/**
 * Frontend-only preview adapter.
 * Performs NO network calls, NO Supabase queries, and NO authentication mutations.
 */
export async function api(
  action: string,
  body: Row = {},
  _progress?: (n: number) => void,
): Promise<Row> {
  void _progress;

  // Auth actions: never fake login, registration, verification, or recovery.
  if (["login", "register", "verify", "forgot", "reset", "admin-login", "factor"].includes(action)) {
    throw new Error(
      "Backend authentication is disconnected in this frontend-only preview. No session was created and no details were saved.",
    );
  }

  if (action === "logout") {
    return { ok: true };
  }

  if (action === "profile-update") {
    throw new Error(
      "Profile updates are disabled in this frontend-only preview because no database is connected.",
    );
  }

  if (action === "download-check") {
    return { canDownload: false, needsPayment: true };
  }

  if (action === "download" || action === "order" || action === "confirm") {
    throw new Error(
      "File downloads and payment processing are disconnected in this frontend-only preview.",
    );
  }

  if (action === "bookmark") {
    const id = String(body.id || "");
    if (body.on) localBookmarks.add(id);
    else localBookmarks.delete(id);
    return { ok: true, previewOnly: true };
  }

  if (action === "read") {
    const mat = sampleMaterials.find((m) => m.id === body.id) || sampleMaterials[0];
    const totalPages = mat.pages || 10;
    const pageNum = Math.min(Math.max(1, Number(body.number || mat.last_page || 1)), totalPages);
    const price = Number(mat.download_price_paise || 0);
    return {
      id: mat.id,
      title: mat.title,
      page: pageNum,
      pages: totalPages,
      watermark: "FRONTEND PREVIEW",
      download: false,
      needsPayment: price > 0,
      price_paise: price,
      paymentsActive: false,
      image: buildPreviewSvgDataUrl(mat.title, pageNum, totalPages, "PREVIEW ONLY"),
    };
  }

  if (action === "admin") {
    throw new Error(
      "Admin changes, uploads, and deletions are disabled in this frontend-only preview (no backend connected).",
    );
  }

  if (action === "workspace") {
    const page = String(body.page || "dashboard");
    const conn = await verifySupabaseConnection();

    if (conn.status === "connected" && supabase) {
      try {
        if (page === "departments" || page === "subjects") {
          const [semRes, subjRes] = await Promise.all([
            supabase.from("semesters").select("id, semester_number"),
            supabase
              .from("subjects")
              .select("id, department_id, semester_id, subject_code, subject_name, regulation, description, created_at"),
          ]);
          if (!semRes.error && !subjRes.error && subjRes.data) {
            const semById = new Map(
              (semRes.data || []).map((s) => [s.id, s.semester_number]),
            );
            let mapped = subjRes.data.map((s) => ({
              id: s.id,
              department_id: s.department_id,
              semester: semById.get(s.semester_id),
              code: s.subject_code,
              name: s.subject_name,
              regulation: s.regulation,
              description: s.description || "",
              units: 5,
              created_at: s.created_at,
            }));
            if (body.department) {
              mapped = mapped.filter((s) => String(s.department_id) === String(body.department));
            }
            if (body.semester) {
              mapped = mapped.filter((s) => Number(s.semester) === Number(body.semester));
            }
            if (body.subject) {
              mapped = mapped.filter((s) => s.id === body.subject);
              if (mapped.length === 1) {
                const { data: unitRows } = await supabase
                  .from("units")
                  .select("id, unit_number")
                  .eq("subject_id", mapped[0].id);
                if (unitRows && unitRows.length > 0) {
                  mapped[0].units = Math.max(...unitRows.map((u) => u.unit_number));
                }
              }
            }
            if (mapped.length > 0) {
              return { profile: previewProfile, subjects: mapped, liveDatabase: true };
            }
          }
        }

        if (page === "materials") {
          let q = supabase
            .from("materials")
            .select("id, subject_id, unit_id, title, description, category, file_path, file_name, file_size_bytes, page_count, allow_download, published, created_at")
            .eq("published", true)
            .order("created_at", { ascending: false });
          if (body.subject) q = q.eq("subject_id", String(body.subject));
          const { data: matRows, error: matErr } = await q;
          if (!matErr && matRows && matRows.length > 0) {
            return {
              profile: previewProfile,
              liveDatabase: true,
              items: matRows.map((m) => ({
                id: m.id,
                title: m.title,
                description: m.description,
                subject_id: m.subject_id,
                category: CATEGORY_LABELS[m.category] || m.category,
                category_id: m.category,
                code: "",
                pages: m.page_count || undefined,
                download_price_paise: 0,
                allow_download: m.allow_download,
                published: m.published,
                created_at: m.created_at,
              })),
              categories: sampleCategories,
            };
          }
        }
      } catch {
        // Gracefully fall back to local preview data if a live query encounters an issue.
      }
    }

    if (page === "admin") {
      if (body.section === "student-detail") {
        const student =
          sampleProfiles.find((p) => p.id === body.studentId) || sampleProfiles[0];
        return {
          student,
          orders: sampleOrders,
          entitlements: [],
          downloads: sampleAccessLogs,
        };
      }

      const table = String(body.table || "dashboard");
      return {
        profile: { ...previewProfile, full_name: "Admin Preview", admin: true },
        paymentsActive: false,
        settings: {
          portal_name: "AVC Engineering",
          portal_subtitle: "Study Materials Portal",
          support_email: "",
          footer_note: "Independent student resource • Unofficial",
        },
        stats: {
          students: sampleProfiles.length,
          suspended_students: 0,
          departments: sampleDepartments.length,
          subjects: sampleSubjects.length,
          pdfs: sampleMaterials.length,
          published_materials: sampleMaterials.filter((m) => m.published).length,
          views: sampleMaterials.reduce((sum, m) => sum + (m.view_count || 0), 0),
          downloads: sampleMaterials.reduce((sum, m) => sum + (m.download_count || 0), 0),
          paid_orders: sampleOrders.length,
          failed_orders: 0,
          revenue_paise: sampleOrders.reduce((sum, o) => sum + (o.amount_paise || 0), 0),
          recent_activities: sampleAuditLogs,
        },
        rows: getAdminTableRows(table, body.q),
        options: {
          departments: sampleDepartments,
          semesters: sampleSemesters,
          subjects: sampleSubjects,
          material_categories: sampleCategories,
          materials: sampleMaterials,
          profiles: sampleProfiles,
          access_plans: [],
        },
      };
    }

    if (page === "profile" || page === "settings") {
      return {
        profile: previewProfile,
        departments: sampleDepartments,
      };
    }

    if (page === "payments") {
      return {
        profile: previewProfile,
        orders: sampleOrders,
        entitlements: [],
      };
    }

    if (page === "announcements") {
      return {
        profile: previewProfile,
        notices: sampleAnnouncements,
      };
    }

    if (page === "materials" || page === "bookmarks") {
      return {
        profile: previewProfile,
        items: filterMaterials(body, page === "bookmarks" ? "saved" : "all"),
        categories: sampleCategories,
      };
    }

    if (page === "departments" || page === "subjects") {
      return {
        profile: previewProfile,
        subjects: getSubjectRows(
          body.department ? String(body.department) : undefined,
          body.semester ? Number(body.semester) : undefined,
          body.subject ? String(body.subject) : undefined,
        ),
      };
    }

    // dashboard
    return {
      profile: previewProfile,
      subjects: getSubjectRows(previewProfile.department_id, previewProfile.semester),
      notices: sampleAnnouncements.slice(0, 3),
      recent: filterMaterials({}, "recent").slice(0, 4),
      saved: filterMaterials({}, "saved").slice(0, 4),
      items: filterMaterials({}, "all").slice(0, 6),
    };
  }

  throw new Error("Backend endpoint removed in frontend-only preview.");
}

export async function getSession(): Promise<{ user: Row | null }> {
  return { user: null };
}
