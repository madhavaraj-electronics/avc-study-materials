import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { Button } from "./ui/button";
import type {
  AdminAuditLogRow,
  DepartmentRow,
  ProfileRow,
  SemesterRow,
} from "../lib/database.types";
import { listDepartments, listSemesters } from "../lib/academics";
import {
  deleteAnnouncement,
  describeAnnouncementScope,
  listAnnouncements,
  listAuditLogs,
  listStudents,
  saveAnnouncement,
  setAnnouncementPublished,
  updateStudentAccountStatus,
  type AnnouncementWithRelations,
  type StudentWithRelations,
} from "../lib/community";

function ConfirmActionModal({
  title,
  message,
  confirmLabel = "Confirm",
  danger = true,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card stack">
        <div className="row gap-2">
          <AlertTriangle className={danger ? "text-red-500 shrink-0" : "accent shrink-0"} size={22} />
          <h3>{title}</h3>
        </div>
        <p className="text-sm">{message}</p>
        <div className="row justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            className={danger ? "bg-red-600 hover:bg-red-700 text-white" : ""}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? "Processing…" : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Student Management (/admin/students)
// ---------------------------------------------------------------------------

export function StudentsAdmin({
  adminProfile,
  onToast,
}: {
  adminProfile?: ProfileRow | null;
  onToast: (msg: string, tone: "success" | "error") => void;
}) {
  const [students, setStudents] = useState<StudentWithRelations[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [semesters, setSemesters] = useState<SemesterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [filterDept, setFilterDept] = useState("");
  const [filterSem, setFilterSem] = useState("");
  const [filterStatus, setFilterStatus] = useState<"all" | "active" | "pending" | "suspended">("all");
  const [searchText, setSearchText] = useState("");

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [sRows, dRows, semRows] = await Promise.all([
        listStudents(),
        listDepartments(),
        listSemesters(),
      ]);
      setStudents(sRows);
      setDepartments(dRows);
      setSemesters(semRows);
    } catch (e) {
      setLoadError((e as Error).message || "Unable to load registered students.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const counts = useMemo(() => {
    let active = 0;
    let pending = 0;
    let suspended = 0;
    let totalStudents = 0;
    for (const s of students) {
      if (s.role !== "student") continue;
      totalStudents += 1;
      if (s.suspended) suspended += 1;
      else if (!s.approved) pending += 1;
      else active += 1;
    }
    return { totalStudents, active, pending, suspended };
  }, [students]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return students.filter((s) => {
      if (filterDept && s.department_id !== filterDept) return false;
      if (filterSem && s.semester_id !== filterSem) return false;
      if (filterStatus === "active" && (s.suspended || !s.approved)) return false;
      if (filterStatus === "pending" && (s.suspended || s.approved)) return false;
      if (filterStatus === "suspended" && !s.suspended) return false;
      if (!q) return true;
      return (
        (s.full_name || "").toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.register_number || "").toLowerCase().includes(q) ||
        (s.department?.code || "").toLowerCase().includes(q)
      );
    });
  }, [students, filterDept, filterSem, filterStatus, searchText]);

  async function applyStatus(
    student: StudentWithRelations,
    next: { approved: boolean; suspended: boolean },
    actionLabel: string,
    toastMessage: string,
  ) {
    setBusyId(student.id);
    try {
      await updateStudentAccountStatus(student, next, adminProfile || null, actionLabel);
      onToast(toastMessage, "success");
      await loadAll();
    } catch (e) {
      onToast((e as Error).message, "error");
    } finally {
      setBusyId(null);
    }
  }

  async function runConfirm() {
    if (!confirmState || confirmBusy) return;
    setConfirmBusy(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2>Students</h2>
          <p className="text-sm">
            Manage registered student accounts, filter by department/semester/status, and approve, suspend, or reactivate access.
          </p>
        </div>
        <Button variant="outline" disabled={loading} onClick={() => void loadAll()}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="text-xs font-semibold uppercase tracking-wide muted">Total Students</span>
          <div className="stat-value">{loading ? "…" : counts.totalStudents}</div>
        </div>
        <div className="stat-card">
          <span className="text-xs font-semibold uppercase tracking-wide muted">Active</span>
          <div className="stat-value">{loading ? "…" : counts.active}</div>
        </div>
        <div className="stat-card">
          <span className="text-xs font-semibold uppercase tracking-wide muted">Pending Approval</span>
          <div className="stat-value">{loading ? "…" : counts.pending}</div>
        </div>
        <div className="stat-card">
          <span className="text-xs font-semibold uppercase tracking-wide muted">Suspended</span>
          <div className="stat-value">{loading ? "…" : counts.suspended}</div>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200 row justify-between flex-wrap gap-2"
        >
          <span>{loadError}</span>
          <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => void loadAll()}>
            Retry
          </Button>
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <select
          className="field"
          aria-label="Filter by department"
          value={filterDept}
          onChange={(e) => setFilterDept(e.target.value)}
        >
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>

        <select
          className="field"
          aria-label="Filter by semester"
          value={filterSem}
          onChange={(e) => setFilterSem(e.target.value)}
        >
          <option value="">All semesters</option>
          {semesters.map((s) => (
            <option key={s.id} value={s.id}>
              Semester {s.semester_number}
            </option>
          ))}
        </select>

        <select
          className="field"
          aria-label="Filter by status"
          value={filterStatus}
          onChange={(e) =>
            setFilterStatus(e.target.value as "all" | "active" | "pending" | "suspended")
          }
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="pending">Pending approval</option>
          <option value="suspended">Suspended</option>
        </select>

        <div className="relative">
          <Search size={16} className="muted absolute left-3 top-3" />
          <input
            className="field pl-9"
            placeholder="Search name, email, register no…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="panel">
          <p role="status">Loading registered accounts from Supabase…</p>
        </div>
      ) : !filtered.length ? (
        <div className="panel">
          <p>No accounts match your current filters.</p>
        </div>
      ) : (
        <div className="stack gap-3">
          {filtered.map((s) => {
            const isBusy = busyId === s.id;
            const statusBadge = s.suspended
              ? { text: "Suspended", cls: "badge-red" }
              : !s.approved
                ? { text: "Pending approval", cls: "badge-amber" }
                : { text: "Active", cls: "badge-green" };

            return (
              <div key={s.id} className="panel stack gap-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base inline-flex items-center gap-2">
                      <Users size={16} className="accent shrink-0" />
                      {s.full_name || "Unnamed account"}
                      {s.register_number ? ` · ${s.register_number}` : ""}
                    </h3>
                    <p className="text-sm mt-0.5">{s.email}</p>
                    <p className="text-xs muted mt-1">
                      {s.department ? `${s.department.code} — ${s.department.name}` : "Department not set"}
                      {" · "}
                      {s.semester ? `Semester ${s.semester.semester_number}` : "Semester not set"}
                      {" · Registered "}
                      {new Date(s.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={"badge " + (s.role === "admin" ? "badge-blue" : "badge-blue")}>
                      {s.role === "admin" ? "Admin" : "Student"}
                    </span>
                    <span className={"badge " + statusBadge.cls}>{statusBadge.text}</span>
                  </div>
                </div>

                {s.role === "student" && (
                  <div className="row flex-wrap gap-2">
                    {!s.approved && !s.suspended && (
                      <Button
                        disabled={isBusy}
                        className="h-9 px-3 text-xs"
                        onClick={() =>
                          void applyStatus(
                            s,
                            { approved: true, suspended: false },
                            "Approved student account",
                            `Approved ${s.email}.`,
                          )
                        }
                      >
                        <CheckCircle2 size={14} /> Approve
                      </Button>
                    )}

                    {!s.suspended ? (
                      <Button
                        variant="outline"
                        disabled={isBusy}
                        className="h-9 px-3 text-xs text-red-600"
                        onClick={() =>
                          setConfirmState({
                            title: "Suspend student account?",
                            message: `Suspend ${s.email}? They will be blocked from signing in and accessing protected study materials until reactivated.`,
                            confirmLabel: "Suspend",
                            danger: true,
                            onConfirm: () =>
                              applyStatus(
                                s,
                                { approved: s.approved, suspended: true },
                                "Suspended student account",
                                `Suspended ${s.email}.`,
                              ),
                          })
                        }
                      >
                        <Ban size={14} /> Suspend
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        disabled={isBusy}
                        className="h-9 px-3 text-xs"
                        onClick={() =>
                          setConfirmState({
                            title: "Reactivate student account?",
                            message: `Restore access for ${s.email} so they can log in and browse study materials again?`,
                            confirmLabel: "Reactivate",
                            danger: false,
                            onConfirm: () =>
                              applyStatus(
                                s,
                                { approved: true, suspended: false },
                                "Reactivated student account",
                                `Reactivated ${s.email}.`,
                              ),
                          })
                        }
                      >
                        <RefreshCw size={14} /> Reactivate
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {confirmState && (
        <ConfirmActionModal
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          danger={confirmState.danger}
          busy={confirmBusy}
          onCancel={() => !confirmBusy && setConfirmState(null)}
          onConfirm={() => void runConfirm()}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Announcements Management (/admin/announcements)
// ---------------------------------------------------------------------------

export function AnnouncementsAdmin({
  adminProfile,
  onToast,
}: {
  adminProfile?: ProfileRow | null;
  onToast: (msg: string, tone: "success" | "error") => void;
}) {
  const [announcements, setAnnouncements] = useState<AnnouncementWithRelations[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [semesters, setSemesters] = useState<SemesterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({
    title: "",
    body: "",
    department_id: "",
    semester_id: "",
    published: true,
  });

  const [deleteTarget, setDeleteTarget] = useState<AnnouncementWithRelations | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [aRows, dRows, sRows] = await Promise.all([
        listAnnouncements(),
        listDepartments(),
        listSemesters(),
      ]);
      setAnnouncements(aRows);
      setDepartments(dRows);
      setSemesters(sRows);
    } catch (e) {
      setLoadError((e as Error).message || "Unable to load announcements.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function openCreate() {
    setEditId(undefined);
    setFormError("");
    setForm({ title: "", body: "", department_id: "", semester_id: "", published: true });
    setEditing(true);
    window.scrollTo(0, 0);
  }

  function openEdit(a: AnnouncementWithRelations) {
    setEditId(a.id);
    setFormError("");
    setForm({
      title: a.title,
      body: a.body,
      department_id: a.department_id || "",
      semester_id: a.semester_id || "",
      published: a.published,
    });
    setEditing(true);
    window.scrollTo(0, 0);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFormError("");
    try {
      await saveAnnouncement(form, adminProfile || null, editId);
      onToast(
        editId ? "Announcement updated in Supabase." : "Announcement saved in Supabase.",
        "success",
      );
      setEditing(false);
      setEditId(undefined);
      await loadAll();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePublish(a: AnnouncementWithRelations) {
    setBusyId(a.id);
    try {
      await setAnnouncementPublished(a, !a.published, adminProfile || null);
      onToast(!a.published ? "Announcement published." : "Announcement moved to draft.", "success");
      await loadAll();
    } catch (e) {
      onToast((e as Error).message, "error");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteAnnouncement(deleteTarget, adminProfile || null);
      onToast(`Deleted announcement "${deleteTarget.title}".`, "success");
      setDeleteTarget(null);
      await loadAll();
    } catch (e) {
      onToast((e as Error).message, "error");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="stack">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2>Announcements</h2>
          <p className="text-sm">
            Create college-wide, department-specific, or semester-specific notices shown on student dashboards.
          </p>
        </div>
        <div className="row flex-wrap gap-2">
          <Button variant="outline" disabled={loading} onClick={() => void loadAll()}>
            <RefreshCw size={15} /> Refresh
          </Button>
          {!editing && (
            <Button onClick={openCreate}>
              <Plus size={16} /> New Announcement
            </Button>
          )}
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200 row justify-between flex-wrap gap-2"
        >
          <span>{loadError}</span>
          <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => void loadAll()}>
            Retry
          </Button>
        </div>
      )}

      {editing ? (
        <form className="panel stack max-w-2xl" onSubmit={handleSave}>
          <h3>{editId ? "Edit Announcement" : "New Announcement"}</h3>
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
            >
              {formError}
            </div>
          )}

          <label>
            <span>Title</span>
            <input
              className="field"
              required
              minLength={2}
              maxLength={160}
              placeholder="e.g. Internal Assessment Schedule"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </label>

          <label>
            <span>Message</span>
            <textarea
              className="field"
              rows={4}
              required
              minLength={2}
              maxLength={4000}
              placeholder="Enter notice details for students"
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
          </label>

          <div className="grid sm:grid-cols-2 gap-3">
            <label>
              <span>Target Department <small className="font-normal muted">(leave blank for all)</small></span>
              <select
                className="field"
                value={form.department_id}
                onChange={(e) => setForm({ ...form, department_id: e.target.value })}
              >
                <option value="">All departments (college-wide)</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Target Semester <small className="font-normal muted">(leave blank for all)</small></span>
              <select
                className="field"
                value={form.semester_id}
                onChange={(e) => setForm({ ...form, semester_id: e.target.value })}
              >
                <option value="">All semesters</option>
                {semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    Semester {s.semester_number}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="row gap-2 text-sm font-medium">
            <input
              type="checkbox"
              className="size-4"
              checked={form.published}
              onChange={(e) => setForm({ ...form, published: e.target.checked })}
            />
            <span>Published (visible to targeted students)</span>
          </label>

          <div className="row gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : editId ? "Save Changes" : "Create Announcement"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => {
                setEditing(false);
                setEditId(undefined);
                setFormError("");
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : loading ? (
        <div className="panel">
          <p role="status">Loading announcements from Supabase…</p>
        </div>
      ) : !announcements.length ? (
        <div className="panel">
          <p>No announcements yet. Click <strong>New Announcement</strong> to post one.</p>
        </div>
      ) : (
        <div className="stack gap-3">
          {announcements.map((a) => {
            const isBusy = busyId === a.id;
            return (
              <div key={a.id} className="panel stack gap-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base inline-flex items-center gap-2">
                      <Megaphone size={16} className="accent shrink-0" />
                      {a.title}
                    </h3>
                    <p className="text-xs muted mt-0.5">
                      Posted {new Date(a.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="badge badge-blue">{describeAnnouncementScope(a)}</span>
                    <span className={"badge " + (a.published ? "badge-green" : "badge-amber")}>
                      {a.published ? "Published" : "Draft"}
                    </span>
                  </div>
                </div>
                <p className="text-sm whitespace-pre-wrap">{a.body}</p>
                <div className="row flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={isBusy}
                    className="h-9 px-3 text-xs"
                    onClick={() => void handleTogglePublish(a)}
                  >
                    {a.published ? <XCircle size={14} /> : <CheckCircle2 size={14} />}
                    {a.published ? "Unpublish" : "Publish"}
                  </Button>
                  <Button
                    disabled={isBusy}
                    className="h-9 px-3 text-xs"
                    onClick={() => openEdit(a)}
                  >
                    <Edit3 size={14} /> Edit
                  </Button>
                  <Button
                    variant="outline"
                    disabled={isBusy}
                    className="h-9 px-3 text-xs text-red-600"
                    onClick={() => setDeleteTarget(a)}
                  >
                    <Trash2 size={14} /> Delete
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {deleteTarget && (
        <ConfirmActionModal
          title={`Delete announcement?`}
          message={`Permanently delete "${deleteTarget.title}" from Supabase?`}
          confirmLabel="Delete"
          danger
          busy={deleting}
          onCancel={() => !deleting && setDeleteTarget(null)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Admin Audit Logs (/admin/audit-logs)
// ---------------------------------------------------------------------------

export function AuditLogsAdmin() {
  const [logs, setLogs] = useState<AdminAuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [searchText, setSearchText] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const rows = await listAuditLogs(150);
      setLogs(rows);
    } catch (e) {
      setLoadError((e as Error).message || "Unable to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return logs.filter((l) => {
      if (filterType !== "all" && l.target_type !== filterType) return false;
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        (l.actor_name || "").toLowerCase().includes(q) ||
        (l.actor_email || "").toLowerCase().includes(q) ||
        (l.target_label || "").toLowerCase().includes(q) ||
        l.target_type.toLowerCase().includes(q)
      );
    });
  }, [logs, filterType, searchText]);

  return (
    <div className="stack">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2>Audit Logs</h2>
          <p className="text-sm">
            Append-only history of administrative actions recorded in Supabase.
          </p>
        </div>
        <Button variant="outline" disabled={loading} onClick={() => void loadAll()}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200 row justify-between flex-wrap gap-2"
        >
          <span>{loadError}</span>
          <Button variant="outline" className="h-8 px-3 text-xs" onClick={() => void loadAll()}>
            Retry
          </Button>
        </div>
      )}

      <div className="grid sm:grid-cols-3 gap-3">
        <select
          className="field"
          aria-label="Filter by target type"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
        >
          <option value="all">All action types</option>
          <option value="student">Student accounts</option>
          <option value="announcement">Announcements</option>
          <option value="material">PDF materials</option>
          <option value="department">Departments</option>
          <option value="semester">Semesters</option>
          <option value="subject">Subjects</option>
          <option value="unit">Units</option>
        </select>

        <div className="relative sm:col-span-2">
          <Search size={16} className="muted absolute left-3 top-3" />
          <input
            className="field pl-9"
            placeholder="Search admin, action, or target…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="panel">
          <p role="status">Loading audit logs from Supabase…</p>
        </div>
      ) : !filtered.length ? (
        <div className="panel">
          <p>No administrative actions logged yet.</p>
        </div>
      ) : (
        <div className="stack gap-2">
          {filtered.map((l) => (
            <div key={l.id} className="panel flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="flex items-start gap-2.5">
                <ClipboardList size={16} className="accent shrink-0 mt-0.5" />
                <div>
                  <div>
                    <strong>{l.actor_name || l.actor_email || "Admin"}</strong>{" "}
                    <span className="muted">{l.action}</span>
                    {l.target_label ? (
                      <>
                        {" "}
                        · <code className="text-xs">{l.target_label}</code>
                      </>
                    ) : null}
                  </div>
                  <div className="text-xs muted mt-0.5">
                    Target type: {l.target_type}
                  </div>
                </div>
              </div>
              <small className="muted">{new Date(l.created_at).toLocaleString()}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
