import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Ban,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileText,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import { Link } from "./Link";
import { forms, formatRupees, label } from "../lib/forms";
import { Button } from "./ui/button";
import { api, type Row } from "./api";
import { AcademicAdmin } from "./AcademicAdmin";
import { MaterialsAdmin } from "./MaterialsAdmin";
import { useAuth } from "./authContext";
import { getAcademicCounts, type AcademicCounts } from "../lib/academics";
import { getMaterialStats, type MaterialStats } from "../lib/materials";
import type { ProfileRow } from "../lib/database.types";

const ADMIN_SECTIONS = [
  { key: "dashboard", label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
  { key: "departments", label: "Departments & Terms", href: "/admin/departments", icon: Building2 },
  { key: "subjects", label: "Subjects & Units", href: "/admin/subjects", icon: BookOpen },
  { key: "materials", label: "PDF Materials", href: "/admin/materials", icon: FileText },
  { key: "students", label: "Students", href: "/admin/students", icon: Users },
  { key: "payments", label: "Payments", href: "/admin/payments", icon: CreditCard },
  { key: "settings", label: "Settings", href: "/admin/settings", icon: Settings },
  { key: "audit-logs", label: "Audit Logs", href: "/admin/audit-logs", icon: ClipboardList },
];

function describe(r: Row) {
  return (
    [r.register_number, r.full_name, r.code, r.name, r.regulation, r.title]
      .filter(Boolean)
      .join(" · ") || r.id
  );
}

function formatBytes(bytes?: number) {
  if (!bytes) return "";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function ConfirmDialog({
  title,
  message,
  confirmLabel = "Confirm",
  danger = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <div className="modal-card stack">
        <div className="row gap-2">
          <AlertTriangle className={danger ? "text-red-500" : "accent"} size={22} />
          <h3 id="confirm-title">{title}</h3>
        </div>
        <p>{message}</p>
        <div className="row justify-end gap-2">
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            className={danger ? "bg-red-600 hover:bg-red-700 text-white" : ""}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PdfDropUploader({
  hasFile,
  onError,
}: {
  materialId: string;
  hasFile: boolean;
  onError: (msg: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleFile(file: File | null | undefined) {
    if (!file) return;
    if (file.type !== "application/pdf") {
      onError("Only PDF files (.pdf) are allowed.");
      return;
    }
    if (file.size === 0 || file.size > 4000000) {
      onError("PDF file must be smaller than 4 MB.");
      return;
    }
    onError(
      `Validated "${file.name}" (${formatBytes(file.size)}) locally. PDF uploads will be enabled in Phase 5.`,
    );
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div
      className={"dropzone " + (dragging ? "drag" : "")}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFile(e.dataTransfer.files?.[0]);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <div className="stack gap-2 items-center">
        <Upload size={18} className="accent" />
        <p className="text-xs">
          {hasFile
            ? "Drag & drop a replacement PDF (max 4 MB) — preview only"
            : "Drag & drop a PDF here (max 4 MB) — preview only"}
        </p>
        <Button
          type="button"
          variant="outline"
          className="h-9 px-3 text-xs"
          onClick={() => inputRef.current?.click()}
        >
          {hasFile ? "Replace PDF" : "Choose PDF"}
        </Button>
      </div>
    </div>
  );
}

function DashboardView({
  data,
  adminProfile,
}: {
  data: Row;
  adminProfile?: ProfileRow | null;
}) {
  const [counts, setCounts] = useState<AcademicCounts | null>(null);
  const [matStats, setMatStats] = useState<MaterialStats | null>(null);

  useEffect(() => {
    let active = true;
    getAcademicCounts()
      .then((c) => {
        if (active) setCounts(c);
      })
      .catch(() => {
        // Leave counts unset if unavailable.
      });
    getMaterialStats()
      .then((ms) => {
        if (active) setMatStats(ms);
      })
      .catch(() => {
        // Leave material stats unset if migration 0005 isn't applied yet.
      });
    return () => {
      active = false;
    };
  }, []);

  const s = data.stats || {};
  const cards = [
    { label: "Departments", value: counts ? counts.departments : "…", icon: Building2, sub: "Live in Supabase" },
    { label: "Semesters", value: counts ? counts.semesters : "…", icon: LayoutDashboard, sub: "Live in Supabase" },
    { label: "Subjects", value: counts ? counts.subjects : "…", icon: BookOpen, sub: "Live in Supabase" },
    { label: "Units", value: counts ? counts.units : "…", icon: ClipboardList, sub: "Live in Supabase" },
    { label: "Uploaded PDFs", value: matStats ? matStats.withPdf : "…", icon: FileText, sub: matStats ? `${matStats.published} published` : "Live in Supabase" },
    { label: "Total PDF Views", value: matStats ? matStats.totalViews : "…", icon: Eye, sub: "Live in Supabase" },
    { label: "Total Downloads", value: matStats ? matStats.totalDownloads : "…", icon: Download, sub: "Live in Supabase" },
    { label: "Total Revenue", value: formatRupees(s.revenue_paise || 0), icon: IndianRupee, sub: "Payments inactive" },
  ];

  return (
    <div className="stack">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2>Admin Dashboard</h2>
          <p>
            Signed in as <strong>{adminProfile?.full_name || "Administrator"}</strong>
            {adminProfile?.email ? ` (${adminProfile.email})` : ""}. Departments, semesters, subjects, units, and PDF materials are connected live to Supabase.
          </p>
        </div>
        <div className="row flex-wrap gap-2">
          <Link
            href="/admin/materials"
            className="bg-blue-600 text-white hover:text-white! hover:bg-blue-700 text-sm font-semibold px-4 py-2 rounded-lg inline-flex items-center gap-1.5"
          >
            <Plus size={16} /> Upload PDF
          </Link>
          <Link
            href="/admin/subjects"
            className="border border-slate-300 dark:border-slate-600 text-sm font-semibold px-4 py-2 rounded-lg"
          >
            Manage Subjects
          </Link>
        </div>
      </div>

      <div className="stat-grid">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="stat-card">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide muted">{c.label}</span>
                <Icon size={18} className="accent" />
              </div>
              <div className="stat-value">{c.value}</div>
              <small>{c.sub}</small>
            </div>
          );
        })}
      </div>

      <div className="panel stack">
        <div className="flex items-center justify-between">
          <h3>Recent administrative activities</h3>
          <Link href="/admin/audit-logs" className="accent text-sm font-semibold">
            View all →
          </Link>
        </div>
        {!s.recent_activities?.length ? (
          <p>No administrative actions logged yet.</p>
        ) : (
          <div className="stack gap-2">
            {s.recent_activities.map((a: Row) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2 text-sm"
              >
                <span>
                  <strong>{a.actor_name || a.actor_email || "Admin"}</strong>{" "}
                  <span className="muted">{a.action}</span>{" "}
                  <code className="text-xs">{a.target}</code>
                </span>
                <small>{new Date(a.created_at).toLocaleString()}</small>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SettingsView({
  data,
  onToast,
}: {
  data: Row;
  onToast: (msg: string, tone: "success" | "error") => void;
}) {
  const [settings, setSettings] = useState<Row>(data.settings || {});
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");

  function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    onToast("Settings updates are deferred to Phase 5 (management actions are not enabled yet).", "error");
  }

  function postAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    onToast("Publishing announcements is deferred to Phase 5 (management actions are not enabled yet).", "error");
  }

  return (
    <div className="stack">
      <h2>Portal Settings</h2>
      <div className="panel stack">
        <h3>Payment Gateway Status</h3>
        <div className="row gap-2">
          <span className="badge badge-amber">Payments Not Configured (Phase 5)</span>
        </div>
        <p className="text-sm">
          Online payment processing and management mutations are deferred to Phase 5. Administrator session and authorization are active.
        </p>
      </div>

      <form className="panel stack max-w-xl" onSubmit={saveSettings}>
        <h3>Display Settings</h3>
        <label>
          Portal Name
          <input
            className="field"
            value={settings.portal_name || ""}
            onChange={(e) => setSettings({ ...settings, portal_name: e.target.value })}
            required
          />
        </label>
        <label>
          Portal Subtitle
          <input
            className="field"
            value={settings.portal_subtitle || ""}
            onChange={(e) => setSettings({ ...settings, portal_subtitle: e.target.value })}
            required
          />
        </label>
        <label>
          Support Email (optional)
          <input
            className="field"
            type="email"
            value={settings.support_email || ""}
            onChange={(e) => setSettings({ ...settings, support_email: e.target.value })}
          />
        </label>
        <label>
          Footer Notice
          <input
            className="field"
            value={settings.footer_note || ""}
            onChange={(e) => setSettings({ ...settings, footer_note: e.target.value })}
          />
        </label>
        <Button type="submit" className="w-fit">
          Save settings
        </Button>
      </form>

      <form className="panel stack max-w-xl" onSubmit={postAnnouncement}>
        <h3>Publish Announcement</h3>
        <label>
          Title
          <input
            className="field"
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
        </label>
        <label>
          Message
          <textarea
            className="field"
            rows={3}
            required
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
          />
        </label>
        <Button type="submit" className="w-fit">
          Publish announcement
        </Button>
      </form>
    </div>
  );
}

function StudentDetailModal({
  studentId,
  onClose,
}: {
  studentId: string;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<Row | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api("workspace", { page: "admin", section: "student-detail", studentId })
      .then(setDetail)
      .catch((e) => setErr(e.message));
  }, [studentId]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card stack">
        <div className="flex items-center justify-between">
          <h3>Student Profile & History (Sample Preview)</h3>
          <Button variant="ghost" className="h-8 px-2" onClick={onClose}>
            Close
          </Button>
        </div>
        {err && <p role="alert" className="text-red-600 text-sm">{err}</p>}
        {!detail && !err && <p role="status">Loading student record…</p>}
        {detail && (
          <div className="stack text-sm">
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 grid grid-cols-2 gap-2">
              <p><strong>Name:</strong> {detail.student.full_name}</p>
              <p><strong>Email:</strong> {detail.student.email}</p>
              <p><strong>Register No:</strong> {detail.student.register_number || "—"}</p>
              <p><strong>Semester:</strong> {detail.student.semester || "—"}</p>
              <p><strong>Admission Year:</strong> {detail.student.admission_year || "—"}</p>
              <p>
                <strong>Status:</strong>{" "}
                <span className={"badge " + (detail.student.suspended ? "badge-red" : "badge-green")}>
                  {detail.student.suspended ? "Suspended" : "Active"}
                </span>
              </p>
            </div>
            <div>
              <strong>Purchase History ({detail.orders.length})</strong>
              {!detail.orders.length ? (
                <p className="muted">No orders yet.</p>
              ) : (
                detail.orders.map((o: Row) => (
                  <p key={o.id} className="border-b border-slate-100 dark:border-slate-800 py-1">
                    {o.materials?.title || o.access_plans?.name || "Order"} · {formatRupees(o.amount_paise)} · <strong>{o.status}</strong>
                  </p>
                ))
              )}
            </div>
            <div>
              <strong>Recent Downloads ({detail.downloads.length})</strong>
              {!detail.downloads.length ? (
                <p className="muted">No downloads yet.</p>
              ) : (
                detail.downloads.slice(0, 10).map((d: Row) => (
                  <p key={d.id} className="border-b border-slate-100 dark:border-slate-800 py-1">
                    {d.materials?.title || "Material"} · {new Date(d.created_at).toLocaleString()}
                  </p>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function Admin({
  section,
  table,
  data,
  offset,
  adminProfile,
  onCatalogChange,
}: {
  section: string;
  table: string;
  data: Row;
  offset: number;
  adminProfile?: ProfileRow | null;
  onCatalogChange?: () => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { signOut } = useAuth();
  const [edit, setEdit] = useState<Row | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: "success" | "error" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);
  const [detailStudentId, setDetailStudentId] = useState<string | null>(null);

  useEffect(() => {
    setEdit(null);
  }, [section, table]);

  const showToast = (msg: string, tone: "success" | "error" = "success") => {
    setToast({ msg, tone });
    if (tone === "success") setTimeout(() => setToast(null), 4000);
  };

  async function runOp(operation: string, id?: string, form = new FormData(), targetTable = table) {
    setBusy(true);
    setToast(null);
    form.set("operation", operation);
    form.set("table", targetTable);
    if (id) form.set("id", id);
    try {
      await api("admin", form);
      showToast("Preview action completed.", "success");
    } catch (e) {
      showToast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      navigate("/admin/login", { replace: true });
    } catch (e) {
      showToast((e as Error).message || "Unable to sign out right now.", "error");
    } finally {
      setSigningOut(false);
    }
  }

  function askConfirm(title: string, message: string, onConfirm: () => void, danger = true) {
    setConfirmState({ title, message, danger, onConfirm });
  }

  const fields = forms[table] || {};
  const locked = ["semesters"].includes(table);
  const readOnly = Object.keys(fields).length === 0;

  const tabGroups: Record<string, { label: string; table: string; href: string }[]> = {
    departments: [
      { label: "Departments", table: "departments", href: "/admin/departments" },
      { label: "Semesters", table: "semesters", href: "/admin/departments?tab=semesters" },
      { label: "Regulations", table: "regulations", href: "/admin/departments?tab=regulations" },
      { label: "Categories", table: "material_categories", href: "/admin/departments?tab=material_categories" },
    ],
    subjects: [
      { label: "Subjects", table: "subjects", href: "/admin/subjects" },
      { label: "Department & Semester Assignments", table: "subject_offerings", href: "/admin/subjects?tab=subject_offerings" },
    ],
    payments: [
      { label: "Orders", table: "orders", href: "/admin/payments" },
      { label: "Transactions", table: "payment_transactions", href: "/admin/payments?tab=payment_transactions" },
      { label: "Access Plans", table: "access_plans", href: "/admin/payments?tab=access_plans" },
      { label: "Entitlements", table: "entitlements", href: "/admin/payments?tab=entitlements" },
    ],
    "audit-logs": [
      { label: "Admin Audit Logs", table: "admin_audit_logs", href: "/admin/audit-logs" },
      { label: "Student Access Logs", table: "access_logs", href: "/admin/audit-logs?tab=access_logs" },
    ],
  };

  const tabs = tabGroups[section];

  return (
    <div className="admin-shell">
      <aside className="admin-side">
        <div className="hidden lg:block px-3 pb-3 mb-2 border-b border-slate-200 dark:border-slate-700">
          <strong className="text-sm">{adminProfile?.full_name || "Administrator"}</strong>
          <p className="text-xs muted truncate" title={adminProfile?.email || undefined}>
            {adminProfile?.email || "A.V.C. Admin Portal"}
          </p>
        </div>
        {ADMIN_SECTIONS.map((item) => {
          const Icon = item.icon;
          const active = section === item.key;
          return (
            <Link
              key={item.key}
              prefetch={false}
              href={item.href}
              className={"admin-nav-link " + (active ? "active" : "")}
            >
              <Icon size={17} />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          className="admin-nav-link w-full text-left mt-2"
          disabled={signingOut}
          onClick={handleLogout}
        >
          <LogOut size={17} />
          <span>{signingOut ? "Signing out…" : "Log out"}</span>
        </button>
      </aside>

      <div className="stack">
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm text-blue-950 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-100">
          <strong>Live Database & Storage Connected:</strong> Departments, Semesters, Subjects, Units, and PDF Materials are managed directly in Supabase. Student management actions and payment processing remain read-only until later phases.
        </div>

        {toast && (
          <div
            role={toast.tone === "error" ? "alert" : "status"}
            className={
              "rounded-lg border px-4 py-2.5 text-sm font-medium " +
              (toast.tone === "error"
                ? "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
                : "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200")
            }
          >
            {toast.msg}
          </div>
        )}

        {section === "dashboard" ? (
          <DashboardView data={data} adminProfile={adminProfile} />
        ) : section === "departments" || section === "subjects" ? (
          <AcademicAdmin
            section={section}
            activeTable={table}
            onCatalogChange={onCatalogChange}
            onToast={showToast}
          />
        ) : section === "materials" ? (
          <MaterialsAdmin onToast={showToast} />
        ) : section === "settings" ? (
          <SettingsView data={data} onToast={showToast} />
        ) : (
          <div className="stack">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2>{ADMIN_SECTIONS.find((s) => s.key === section)?.label || label(table)}</h2>
                <p className="text-sm">
                  {table === "materials"
                    ? "Preview interface for creating material drafts, uploading PDFs (max 4 MB), and managing pricing. Online reading is always free."
                    : table === "profiles"
                      ? "Sample student profile rows for frontend layout preview. No real accounts are stored."
                      : table === "access_plans"
                        ? "Configure pricing in paise (₹1 = 100 paise)."
                        : `Sample ${label(table).toLowerCase()} preview table (frontend only).`}
                </p>
              </div>
              {!locked && !readOnly && !edit && table !== "profiles" && (
                <Button onClick={() => setEdit({})}>
                  <Plus size={16} /> Add {label(table).replace(/s$/, "")}
                </Button>
              )}
            </div>

            {tabs && (
              <div className="tab-row">
                {tabs.map((t) => (
                  <Link
                    key={t.table}
                    href={t.href}
                    className={"tab-btn " + (table === t.table ? "active" : "")}
                  >
                    {t.label}
                  </Link>
                ))}
              </div>
            )}

            {!edit && (
              <form
                className="row max-w-md"
                onSubmit={(e) => {
                  e.preventDefault();
                  const params = new URLSearchParams(location.search);
                  if (searchText.trim()) params.set("q", searchText.trim());
                  else params.delete("q");
                  params.delete("offset");
                  navigate(location.pathname + (params.toString() ? "?" + params : ""));
                }}
              >
                <div className="relative flex-1">
                  <Search size={16} className="muted absolute left-3 top-3" />
                  <input
                    className="field pl-9"
                    placeholder={`Search ${label(table).toLowerCase()}…`}
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="outline">
                  Search
                </Button>
              </form>
            )}

            {edit ? (
              <form
                className="stack panel max-w-xl"
                onSubmit={(e) => {
                  e.preventDefault();
                  runOp("save", edit.id, new FormData(e.currentTarget));
                }}
              >
                <h3>{edit.id ? `Edit ${label(table)}` : `New ${label(table)}`}</h3>
                {Object.entries(fields).map(([key, raw]) => {
                  const t = raw.replace("?", "");
                  const ref = data.options?.[t];
                  const isOptional = raw.endsWith("?");
                  return (
                    <label key={key}>
                      <span>
                        {label(key)}{" "}
                        {key === "download_price_paise" && (
                          <small className="font-normal muted">(0 = free download, 1000 = ₹10)</small>
                        )}
                      </span>
                      {ref || t.includes("|") ? (
                        <select
                          name={key}
                          required={!isOptional}
                          defaultValue={edit[key] ?? ""}
                          className="field"
                        >
                          <option value="">{isOptional ? "None" : "Select…"}</option>
                          {(ref || t.split("|").map((id) => ({ id }))).map((r: Row) => (
                            <option key={r.id} value={r.id}>
                              {describe(r)}
                            </option>
                          ))}
                        </select>
                      ) : t === "textarea" ? (
                        <textarea
                          name={key}
                          rows={3}
                          required={!isOptional}
                          defaultValue={edit[key] ?? ""}
                          className="field"
                        />
                      ) : t === "checkbox" ? (
                        <div className="row gap-2">
                          <input
                            className="size-5"
                            type="checkbox"
                            name={key}
                            defaultChecked={edit[key] ?? (key === "allow_download" || key === "active")}
                          />
                          <small>{key === "published" ? "Visible to students" : "Enabled"}</small>
                        </div>
                      ) : (
                        <input
                          name={key}
                          type={t}
                          required={!isOptional}
                          min={t === "number" ? 0 : undefined}
                          defaultValue={edit[key] ?? (key === "download_price_paise" ? 0 : "")}
                          className="field"
                        />
                      )}
                    </label>
                  );
                })}
                <div className="row gap-2">
                  <Button type="submit" disabled={busy}>
                    {busy ? "Saving…" : "Save"}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setEdit(null)}>
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <>
                {!data.rows?.length ? (
                  <div className="panel">
                    <p>No records found yet.</p>
                  </div>
                ) : (
                  <div className="stack gap-3">
                    {data.rows.map((r: Row) => (
                      <div className="panel stack gap-3" key={r.id}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="text-base">{describe(r)}</h3>
                            {table === "profiles" && <p className="text-sm">{r.email}</p>}
                            {table === "materials" && (
                              <p className="text-xs mt-1">
                                {r.subjects?.code} · {r.subjects?.name} · {r.material_categories?.name}
                                {r.unit ? ` · Unit ${r.unit}` : ""}
                              </p>
                            )}
                            {table === "orders" && (
                              <p className="text-xs mt-1">
                                {r.profiles?.full_name} ({r.profiles?.email}) ·{" "}
                                {r.materials?.title || r.access_plans?.name} ·{" "}
                                <strong>{formatRupees(r.amount_paise)}</strong>
                              </p>
                            )}
                            {table === "admin_audit_logs" && (
                              <p className="text-xs mt-1">
                                {r.profiles?.full_name || r.profiles?.email || "Admin"} ·{" "}
                                <strong>{r.action}</strong> · Target: <code>{r.target}</code>
                              </p>
                            )}
                            {table === "access_logs" && (
                              <p className="text-xs mt-1">
                                {r.profiles?.full_name || r.profiles?.email || "Student"} ·{" "}
                                <strong>{r.action}</strong> · {r.materials?.title || "Material"} (Page {r.page})
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {table === "profiles" && (
                              <>
                                {r.admin && <span className="badge badge-blue">Admin</span>}
                                <span className={"badge " + (r.suspended ? "badge-red" : "badge-green")}>
                                  {r.suspended ? "Suspended" : "Active"}
                                </span>
                              </>
                            )}
                            {table === "materials" && (
                              <>
                                <span className={"badge " + (r.published ? "badge-green" : "badge-amber")}>
                                  {r.published ? "Published" : "Draft"}
                                </span>
                                <span className="badge badge-blue">
                                  {r.download_price_paise > 0
                                    ? `Download ${formatRupees(r.download_price_paise)}`
                                    : r.allow_download === false
                                      ? "View only"
                                      : "Free download"}
                                </span>
                              </>
                            )}
                            {table === "orders" && (
                              <span
                                className={
                                  "badge " +
                                  (r.status === "paid"
                                    ? "badge-green"
                                    : r.status === "failed"
                                      ? "badge-red"
                                      : "badge-amber")
                                }
                              >
                                {r.status}
                              </span>
                            )}
                          </div>
                        </div>

                        {table === "materials" && (
                          <div className="flex flex-wrap gap-4 text-xs muted">
                            <span className="inline-flex items-center gap-1"><Eye size={14} /> {r.view_count ?? 0} views</span>
                            <span className="inline-flex items-center gap-1"><Download size={14} /> {r.download_count ?? 0} downloads</span>
                            {r.material_files && (
                              <span>
                                PDF: {r.material_files.pages} pages · {formatBytes(r.material_files.size_bytes)}
                              </span>
                            )}
                          </div>
                        )}

                        {table === "materials" && !r.video && (
                          <PdfDropUploader
                            materialId={r.id}
                            hasFile={!!r.material_files}
                            onError={(msg) => showToast(msg, "error")}
                          />
                        )}

                        {table === "materials" && r.description && (
                          <p className="text-sm">{r.description}</p>
                        )}

                        {!readOnly && !(table === "profiles" && r.admin) && (
                          <div className="row flex-wrap gap-2">
                            {table === "profiles" && (
                              <>
                                <Button
                                  variant="outline"
                                  className="h-9 px-3 text-xs"
                                  onClick={() => setDetailStudentId(r.id)}
                                >
                                  <Eye size={14} /> View Profile & History
                                </Button>
                                <Button
                                  variant="outline"
                                  disabled={busy}
                                  className="h-9 px-3 text-xs"
                                  onClick={() =>
                                    askConfirm(
                                      r.suspended ? "Reactivate student?" : "Suspend student?",
                                      r.suspended
                                        ? `Allow ${r.email} to log in and read materials again?`
                                        : `Block ${r.email} from signing in and accessing materials?`,
                                      () => runOp("toggle-suspend", r.id),
                                      !r.suspended,
                                    )
                                  }
                                >
                                  {r.suspended ? <RefreshCw size={14} /> : <Ban size={14} />}
                                  {r.suspended ? "Reactivate" : "Suspend"}
                                </Button>
                              </>
                            )}
                            {table === "materials" && (
                              <Button
                                variant="outline"
                                disabled={busy}
                                className="h-9 px-3 text-xs"
                                onClick={() => runOp("toggle-publish", r.id)}
                              >
                                {r.published ? <XCircle size={14} /> : <CheckCircle2 size={14} />}
                                {r.published ? "Unpublish" : "Publish"}
                              </Button>
                            )}
                            {table !== "entitlements" && (
                              <Button
                                className="h-9 px-3 text-xs"
                                onClick={() => {
                                  setEdit(r);
                                  window.scrollTo(0, 0);
                                }}
                              >
                                <Edit3 size={14} /> Edit
                              </Button>
                            )}
                            {!locked && table !== "profiles" && (
                              <Button
                                disabled={busy}
                                variant="outline"
                                className="h-9 px-3 text-xs text-red-600"
                                onClick={() =>
                                  askConfirm(
                                    `Delete ${label(table)}?`,
                                    `This preview action would delete "${describe(r)}".`,
                                    () => runOp("delete", r.id),
                                    true,
                                  )
                                }
                              >
                                <Trash2 size={14} /> Delete
                              </Button>
                            )}
                          </div>
                        )}
                        {r.created_at && (
                          <small className="text-xs">{new Date(r.created_at).toLocaleString()}</small>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="row gap-4 text-sm font-semibold">
                  {offset > 0 && (
                    <Link className="accent" href={"?offset=" + Math.max(0, offset - 25)}>
                      ← Previous
                    </Link>
                  )}
                  {data.rows?.length === 25 && (
                    <Link className="accent" href={"?offset=" + (offset + 25)}>
                      Next →
                    </Link>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {confirmState && (
        <ConfirmDialog
          title={confirmState.title}
          message={confirmState.message}
          danger={confirmState.danger}
          onCancel={() => setConfirmState(null)}
          onConfirm={() => {
            const fn = confirmState.onConfirm;
            setConfirmState(null);
            fn();
          }}
        />
      )}

      {detailStudentId && (
        <StudentDetailModal
          studentId={detailStudentId}
          onClose={() => setDetailStudentId(null)}
        />
      )}
    </div>
  );
}
