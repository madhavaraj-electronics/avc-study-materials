import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Download,
  Lock,
  Maximize,
  Minus,
  Plus,
} from "lucide-react";
import { Link } from "./Link";
import { type Department } from "../lib/catalog";
import { supabase } from "../lib/supabase";
import type { ProfileRow, SemesterRow, UnitRow } from "../lib/database.types";
import {
  getSubjectWithUnits,
  listSemesters,
  listSubjects,
  listUnits,
  type SubjectWithRelations,
  type UnitWithRelations,
} from "../lib/academics";
import { Button } from "./ui/button";
import { api, type Row } from "./api";
import Auth, { actions } from "./auth";
import { Admin } from "./admin";
import { useAuth } from "./authContext";
import { formatRupees, forms, label } from "../lib/forms";

const PROTECTED_STUDENT_PAGES = new Set([
  "dashboard",
  "profile",
  "settings",
  "bookmarks",
  "payments",
  "reader",
]);

function Reader({ id }: { id: string }) {
  const [doc, setDoc] = useState<Row>();
  const [scale, setScale] = useState(100);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);

  async function load(number?: number) {
    setBusy(true);
    try {
      setDoc(await api("read", { id, number }));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    api("read", { id })
      .then(setDoc)
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!doc || busy) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowLeft" && doc.page > 1) load(doc.page - 1);
      if (e.key === "ArrowRight" && doc.page < doc.pages) load(doc.page + 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div id="reader" className="stack bg-slate-900 text-white p-3 sm:p-4 rounded-xl">
      {error && (
        <div role="alert" className="rounded-lg bg-red-900/60 border border-red-500/40 px-3 py-2 text-sm text-red-100">
          {error}
        </div>
      )}
      {doc && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-white text-lg">{doc.title}</h3>
              <p className="text-xs text-slate-300 mt-0.5 inline-flex items-center gap-1.5">
                <BookOpen size={13} /> Sample reader layout · {doc.watermark}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {doc.needsPayment ? (
                <Button
                  onClick={() => setShowPayModal(true)}
                  className="bg-amber-500 hover:bg-amber-600 text-slate-950 h-9 px-3 text-xs"
                >
                  <Lock size={14} />
                  Buy PDF Download · {formatRupees(doc.price_paise)}
                </Button>
              ) : (
                <Button
                  onClick={() => setError("PDF storage downloads will be connected in a later phase.")}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white h-9 px-3 text-xs"
                >
                  <Download size={14} />
                  Download PDF
                </Button>
              )}
            </div>
          </div>

          <div className="row justify-center flex-wrap gap-2 sticky top-0 z-10 bg-slate-900/95 py-2 border-y border-slate-700">
            <Button
              disabled={busy || doc.page <= 1}
              onClick={() => load(doc.page - 1)}
              className="h-9 px-3 text-xs"
            >
              Prev
            </Button>
            <div className="row gap-1 text-sm">
              <input
                type="number"
                min={1}
                max={doc.pages}
                aria-label="Jump to page"
                className="w-14 rounded bg-slate-800 border border-slate-600 px-2 py-1 text-center text-white text-xs"
                value={doc.page}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (n >= 1 && n <= doc.pages) load(n);
                }}
              />
              <span className="text-slate-300">/ {doc.pages}</span>
            </div>
            <Button
              disabled={busy || doc.page >= doc.pages}
              onClick={() => load(doc.page + 1)}
              className="h-9 px-3 text-xs"
            >
              Next
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9 text-white hover:text-blue-300"
              aria-label="Zoom out"
              onClick={() => setScale(Math.max(50, scale - 25))}
            >
              <Minus size={16} />
            </Button>
            <button
              type="button"
              onClick={() => setScale(100)}
              className="text-xs font-semibold text-slate-200 min-w-[42px]"
            >
              {scale}%
            </button>
            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9 text-white hover:text-blue-300"
              aria-label="Zoom in"
              onClick={() => setScale(Math.min(200, scale + 25))}
            >
              <Plus size={16} />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9 text-white hover:text-blue-300"
              aria-label="Toggle fullscreen"
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.getElementById("reader")?.requestFullscreen?.()
              }
            >
              <Maximize size={16} />
            </Button>
          </div>

          <progress className="w-full h-1.5" value={doc.page} max={doc.pages} />

          <div
            className="overflow-auto max-h-[78vh] select-none bg-slate-950/60 rounded-lg p-2"
            onContextMenu={(e) => e.preventDefault()}
          >
            <img
              src={doc.image}
              draggable={false}
              style={{ width: scale + "%", maxWidth: "none" }}
              className="mx-auto rounded shadow-lg"
              alt={"Preview page " + doc.page}
            />
          </div>
          <p className="text-[11px] text-slate-400 text-center">
            Document preview layout. Storage downloads will be enabled in a later phase.
          </p>
        </>
      )}

      {(busy || (!doc && !error)) && (
        <p role="status" className="text-center py-6 text-slate-300">
          Rendering preview page…
        </p>
      )}

      {showPayModal && doc && (
        <div className="modal-backdrop text-slate-900 dark:text-slate-100" role="dialog" aria-modal="true">
          <div className="modal-card stack">
            <h3>Unlock PDF Download</h3>
            <p>
              Online reading for <strong>{doc.title}</strong> is always free. Download pricing UI example:{" "}
              <strong>{formatRupees(doc.price_paise)}</strong>.
            </p>
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
              Payment processing is not enabled in Phase 3.
            </div>
            <div className="row justify-end gap-2">
              <Button variant="outline" onClick={() => setShowPayModal(false)}>
                Close preview
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Items({ items, title }: { items: Row[]; title: string }) {
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");

  return (
    <div className="stack">
      <h3>{title}</h3>
      {error && <p role="alert">{error}</p>}
      {!items.length && <p>No materials here yet.</p>}
      {items.slice(0, 12).map((i) => {
        const price = Number(i.download_price_paise || 0);
        return (
          <div key={i.id} className="panel row">
            <Link className="flex-1 min-w-0" href={"/reader/" + i.id}>
              <strong>{i.title}</strong>
              <p className="text-sm">
                {i.code} · {i.category} {i.unit ? " · Unit " + i.unit : ""}
                {i.pages ? ` · ${i.pages} pages` : ""}
              </p>
              <div className="flex flex-wrap gap-2 mt-1 text-xs">
                <span className="badge badge-green">Free to read</span>
                {price > 0 && (
                  <span className="badge badge-amber">
                    Download {formatRupees(price)}
                  </span>
                )}
                {i.last_page && (
                  <span className="muted">Last read: Page {i.last_page}</span>
                )}
              </div>
            </Link>
            <Button
              aria-label="Bookmark"
              variant="ghost"
              size="icon"
              aria-pressed={saved[i.id] ?? i.saved}
              onClick={async () => {
                const on = !(saved[i.id] ?? i.saved);
                try {
                  await api("bookmark", { id: i.id, on });
                  setSaved({ ...saved, [i.id]: on });
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              <Bookmark fill={(saved[i.id] ?? i.saved) ? "currentColor" : "none"} />
            </Button>
          </div>
        );
      })}
    </div>
  );
}

function ProfileEditor({
  profile,
  departments,
  onUpdated,
}: {
  profile: ProfileRow;
  departments: Department[];
  onUpdated: (p: ProfileRow) => void;
}) {
  const [semesterRows, setSemesterRows] = useState<{ id: string; semester_number: number }[]>([]);
  const [form, setForm] = useState({
    full_name: profile.full_name || "",
    register_number: profile.register_number || "",
    department_id: profile.department_id || "",
    semester_id: profile.semester_id || "",
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "success" | "error" } | null>(null);

  useEffect(() => {
    setForm({
      full_name: profile.full_name || "",
      register_number: profile.register_number || "",
      department_id: profile.department_id || "",
      semester_id: profile.semester_id || "",
    });
  }, [profile]);

  useEffect(() => {
    if (!supabase) return;
    supabase
      .from("semesters")
      .select("id, semester_number")
      .order("semester_number", { ascending: true })
      .then(({ data }) => {
        if (data) setSemesterRows(data);
      });
  }, []);

  const currentDept = departments.find((d) => d.id === profile.department_id);
  const currentSem = semesterRows.find((s) => s.id === profile.semester_id);
  const accountBadge = profile.suspended
    ? { label: "Suspended", cls: "badge-red" }
    : profile.approved
      ? { label: "Active", cls: "badge-green" }
      : { label: "Pending approval", cls: "badge-amber" };

  return (
    <form
      className="panel stack max-w-xl"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!supabase) {
          setMsg({ text: "Supabase is not configured.", tone: "error" });
          return;
        }
        const trimmedName = form.full_name.trim();
        const trimmedReg = form.register_number.trim().toUpperCase();
        if (trimmedName.length < 2) {
          setMsg({ text: "Full name must be at least 2 characters.", tone: "error" });
          return;
        }
        if (trimmedReg && !/^[A-Za-z0-9\-]{4,32}$/.test(trimmedReg)) {
          setMsg({
            text: "Register number must be 4–32 letters, numbers, or hyphens.",
            tone: "error",
          });
          return;
        }

        setBusy(true);
        setMsg(null);
        try {
          // Only update permitted personal fields — role/approved/suspended/email are protected.
          const { data, error } = await supabase
            .from("profiles")
            .update({
              full_name: trimmedName,
              register_number: trimmedReg || null,
              department_id: form.department_id || null,
              semester_id: form.semester_id || null,
            })
            .eq("id", profile.id)
            .select("*")
            .single();

          if (error) {
            if (error.code === "23505") {
              setMsg({
                text: "That register number is already linked to another student profile.",
                tone: "error",
              });
            } else {
              setMsg({ text: error.message || "Unable to update profile.", tone: "error" });
            }
            return;
          }

          onUpdated(data);
          setMsg({ text: "Profile updated successfully.", tone: "success" });
        } catch (err) {
          setMsg({ text: (err as Error).message, tone: "error" });
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
        <div className="text-sm">
          Email: <strong>{profile.email}</strong>
          <p className="text-xs mt-1">
            {currentDept ? `${currentDept.code} — ${currentDept.name}` : "Department not set"}
            {" · "}
            {currentSem ? `Semester ${currentSem.semester_number}` : "Semester not set"}
          </p>
        </div>
        <span className={`badge ${accountBadge.cls}`}>{accountBadge.label}</span>
      </div>

      <label>
        Full name
        <input
          className="field"
          required
          minLength={2}
          maxLength={120}
          placeholder="Enter full name"
          value={form.full_name}
          onChange={(e) => setForm({ ...form, full_name: e.target.value })}
        />
      </label>

      <label>
        Register number <small className="font-normal">(optional)</small>
        <input
          className="field"
          pattern="[A-Za-z0-9\-]{4,32}"
          placeholder="e.g. 820321104001"
          value={form.register_number}
          onChange={(e) =>
            setForm({ ...form, register_number: e.target.value.toUpperCase() })
          }
        />
      </label>

      <label>
        Department <small className="font-normal">(optional)</small>
        <select
          className="field"
          value={form.department_id}
          onChange={(e) => setForm({ ...form, department_id: e.target.value })}
        >
          <option value="">Not set</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        Semester <small className="font-normal">(optional)</small>
        <select
          className="field"
          value={form.semester_id}
          onChange={(e) => setForm({ ...form, semester_id: e.target.value })}
        >
          <option value="">Not set</option>
          {semesterRows.map((s) => (
            <option key={s.id} value={s.id}>
              Semester {s.semester_number}
            </option>
          ))}
        </select>
      </label>

      {msg && (
        <p
          role={msg.tone === "error" ? "alert" : "status"}
          className={msg.tone === "error" ? "text-red-600 text-sm" : "text-emerald-600 text-sm"}
        >
          {msg.text}
        </p>
      )}

      <Button type="submit" disabled={busy} className="w-fit">
        {busy ? "Saving…" : "Save profile"}
      </Button>
    </form>
  );
}

function AcademicExplorer({
  departments,
  semesters,
  defaultDepartmentId,
  defaultSemesterId,
}: {
  departments: Department[];
  semesters: SemesterRow[];
  defaultDepartmentId?: string | null;
  defaultSemesterId?: string | null;
}) {
  const navigate = useNavigate();
  const [deptId, setDeptId] = useState(defaultDepartmentId || "");
  const [semId, setSemId] = useState(defaultSemesterId || "");
  const [subjectId, setSubjectId] = useState("");
  const [unitId, setUnitId] = useState("");

  const [subjectOpts, setSubjectOpts] = useState<SubjectWithRelations[]>([]);
  const [unitOpts, setUnitOpts] = useState<UnitWithRelations[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [loadingUnits, setLoadingUnits] = useState(false);

  useEffect(() => {
    if (!deptId && !semId) {
      setSubjectOpts([]);
      return;
    }
    let active = true;
    setLoadingSubjects(true);
    listSubjects({
      departmentId: deptId || undefined,
      semesterId: semId || undefined,
    })
      .then((rows) => {
        if (active) setSubjectOpts(rows);
      })
      .catch(() => {
        if (active) setSubjectOpts([]);
      })
      .finally(() => {
        if (active) setLoadingSubjects(false);
      });
    return () => {
      active = false;
    };
  }, [deptId, semId]);

  useEffect(() => {
    if (!subjectId) {
      setUnitOpts([]);
      return;
    }
    let active = true;
    setLoadingUnits(true);
    listUnits({ subjectId })
      .then((rows) => {
        if (active) setUnitOpts(rows);
      })
      .catch(() => {
        if (active) setUnitOpts([]);
      })
      .finally(() => {
        if (active) setLoadingUnits(false);
      });
    return () => {
      active = false;
    };
  }, [subjectId]);

  const selectedSem = semesters.find((s) => s.id === semId);
  const selectedUnit = unitOpts.find((u) => u.id === unitId);

  function handleBrowse() {
    if (subjectId && selectedUnit) {
      navigate(`/materials?subject=${subjectId}&unit=${selectedUnit.unit_number}`);
      return;
    }
    if (subjectId) {
      navigate(`/subjects/${subjectId}`);
      return;
    }
    if (deptId && selectedSem) {
      navigate(`/departments/${deptId}/${selectedSem.semester_number}`);
      return;
    }
    if (deptId) {
      navigate(`/departments/${deptId}`);
      return;
    }
    navigate("/departments");
  }

  return (
    <div className="panel stack gap-3">
      <div>
        <h3>Browse academic hierarchy</h3>
        <p className="text-sm">Department → Semester → Subject → Unit</p>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <select
          className="field"
          aria-label="Select department"
          value={deptId}
          onChange={(e) => {
            setDeptId(e.target.value);
            setSemId("");
            setSubjectId("");
            setUnitId("");
          }}
        >
          <option value="">Select department…</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>

        <select
          className="field"
          aria-label="Select semester"
          value={semId}
          disabled={!semesters.length}
          onChange={(e) => {
            setSemId(e.target.value);
            setSubjectId("");
            setUnitId("");
          }}
        >
          <option value="">Select semester…</option>
          {semesters.map((s) => (
            <option key={s.id} value={s.id}>
              Semester {s.semester_number}
            </option>
          ))}
        </select>

        <select
          className="field"
          aria-label="Select subject"
          value={subjectId}
          disabled={loadingSubjects || (!deptId && !semId) || !subjectOpts.length}
          onChange={(e) => {
            setSubjectId(e.target.value);
            setUnitId("");
          }}
        >
          <option value="">
            {loadingSubjects
              ? "Loading subjects…"
              : !deptId && !semId
                ? "Choose dept or sem first"
                : subjectOpts.length
                  ? "Select subject…"
                  : "No subjects found"}
          </option>
          {subjectOpts.map((s) => (
            <option key={s.id} value={s.id}>
              {s.subject_code} · {s.subject_name}
            </option>
          ))}
        </select>

        <select
          className="field"
          aria-label="Select unit"
          value={unitId}
          disabled={loadingUnits || !subjectId || !unitOpts.length}
          onChange={(e) => setUnitId(e.target.value)}
        >
          <option value="">
            {loadingUnits
              ? "Loading units…"
              : !subjectId
                ? "Choose subject first"
                : unitOpts.length
                  ? "All units"
                  : "No units added"}
          </option>
          {unitOpts.map((u) => (
            <option key={u.id} value={u.id}>
              Unit {u.unit_number}: {u.unit_name}
            </option>
          ))}
        </select>
      </div>
      <div className="row flex-wrap gap-2">
        <Button type="button" onClick={handleBrowse}>
          Open Selection
        </Button>
        {(deptId || semId || subjectId || unitId) && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setDeptId("");
              setSemId("");
              setSubjectId("");
              setUnitId("");
            }}
          >
            Clear
          </Button>
        )}
      </div>
    </div>
  );
}

function resolveAdminRoute(id?: string, query?: Record<string, string>) {
  const tab = query?.tab;
  if (!id || id === "dashboard") return { section: "dashboard", table: "dashboard" };
  if (id === "departments") {
    return {
      section: "departments",
      table: tab === "semesters" ? "semesters" : "departments",
    };
  }
  if (id === "subjects") {
    return {
      section: "subjects",
      table: tab === "units" ? "units" : "subjects",
    };
  }
  if (id === "materials") return { section: "materials", table: "materials" };
  if (id === "students") return { section: "students", table: "profiles" };
  if (id === "payments") {
    return {
      section: "payments",
      table:
        tab && ["orders", "payment_transactions", "access_plans", "entitlements"].includes(tab)
          ? tab
          : "orders",
    };
  }
  if (id === "settings") return { section: "settings", table: "settings" };
  if (id === "audit-logs") {
    return {
      section: "audit-logs",
      table:
        tab && ["admin_audit_logs", "access_logs"].includes(tab) ? tab : "admin_audit_logs",
    };
  }
  if (Object.hasOwn(forms, id)) {
    return { section: id, table: id };
  }
  return { section: "dashboard", table: "dashboard" };
}

export default function Workspace({
  path,
  departments,
  catalogVersion = 0,
  onCatalogChange,
}: {
  path: string[];
  departments: Department[];
  catalogVersion?: number;
  onCatalogChange?: () => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    authStatus,
    profileStatus,
    accessStatus,
    adminCheckStatus,
    isAdminVerified,
    profile,
    profileError,
    refreshProfile,
    verifyAdminAccess,
    setProfileDirect,
    signOut,
  } = useAuth();

  const [page, id, semester] = path;
  const [data, setData] = useState<Row>();
  const [error, setError] = useState("");
  const [semesterRows, setSemesterRows] = useState<SemesterRow[]>([]);
  const [liveSubjects, setLiveSubjects] = useState<SubjectWithRelations[] | null>(null);
  const [liveSubjectDetail, setLiveSubjectDetail] = useState<{
    subject: SubjectWithRelations | null;
    units: UnitRow[];
  } | null>(null);
  const [academicLoading, setAcademicLoading] = useState(false);
  const [academicError, setAcademicError] = useState("");

  const isAuthPage = Object.hasOwn(actions, page) || page === "verify";
  const isAdminLogin = page === "admin" && id === "login";
  const isProtectedAdmin = page === "admin" && !isAdminLogin;
  const isProtectedStudent = PROTECTED_STUDENT_PAGES.has(page);

  // Load live semesters for dropdowns & student dashboard labels
  useEffect(() => {
    let active = true;
    listSemesters()
      .then((rows) => {
        if (active) setSemesterRows(rows);
      })
      .catch(() => {
        // Leave empty if unavailable.
      });
    return () => {
      active = false;
    };
  }, [catalogVersion]);

  // Redirect unauthenticated visitors from protected /admin/* routes to /admin/login
  useEffect(() => {
    if (isProtectedAdmin && authStatus === "unauthenticated") {
      navigate("/admin/login", { replace: true });
    }
  }, [isProtectedAdmin, authStatus, navigate]);

  // Fetch live academic hierarchy from Supabase for student Dashboard, Departments→Semester, and Subject→Units
  useEffect(() => {
    if (isAuthPage || isAdminLogin || isProtectedAdmin) return;
    if (page === "dashboard" && authStatus !== "authenticated") return;
    if (!["dashboard", "departments", "subjects"].includes(page)) return;

    let active = true;
    setAcademicLoading(true);
    setAcademicError("");

    const task = async () => {
      if (page === "subjects" && id) {
        const detail = await getSubjectWithUnits(id);
        if (!active) return;
        setLiveSubjectDetail(detail);
        setLiveSubjects(detail.subject ? [detail.subject] : []);
        return;
      }

      if (page === "departments" && id && semester) {
        const rows = await listSubjects({
          departmentId: id,
          semesterNumber: Number(semester),
        });
        if (!active) return;
        setLiveSubjects(rows);
        setLiveSubjectDetail(null);
        return;
      }

      if (page === "dashboard") {
        // Show subjects matching the student's profile department/semester first;
        // if neither is set, list all available live subjects.
        const rows = await listSubjects({
          departmentId: profile?.department_id || undefined,
          semesterId: profile?.semester_id || undefined,
        });
        if (!active) return;
        setLiveSubjects(rows);
        setLiveSubjectDetail(null);
        return;
      }

      const rows = await listSubjects();
      if (!active) return;
      setLiveSubjects(rows);
      setLiveSubjectDetail(null);
    };

    task()
      .catch((e) => {
        if (active) {
          setAcademicError((e as Error).message || "Unable to load academic content from Supabase.");
        }
      })
      .finally(() => {
        if (active) setAcademicLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    page,
    id,
    semester,
    isAuthPage,
    isAdminLogin,
    isProtectedAdmin,
    authStatus,
    profile?.department_id,
    profile?.semester_id,
    catalogVersion,
  ]);

  useEffect(() => {
    if (isAuthPage || isAdminLogin) return;
    if (isProtectedStudent && authStatus !== "authenticated") return;
    if (isProtectedAdmin && !isAdminVerified) return;
    const query = Object.fromEntries(new URLSearchParams(location.search));
    const adminRoute = page === "admin" ? resolveAdminRoute(id, query) : null;
    const filters = {
      ...query,
      ...(page === "departments"
        ? { department: id, semester }
        : page === "subjects"
          ? { subject: id }
          : {}),
    };
    api("workspace", {
      ...filters,
      page,
      ...(adminRoute ? { section: adminRoute.section, table: adminRoute.table } : {}),
    })
      .then((r) => {
        setError("");
        setData({ ...r, filters, adminRoute });
      })
      .catch((e) => setError(e.message));
  }, [
    page,
    id,
    semester,
    location.search,
    isAuthPage,
    isAdminLogin,
    isProtectedStudent,
    isProtectedAdmin,
    authStatus,
    isAdminVerified,
  ]);

  if (isAdminLogin) {
    return <Auth page="login" adminMode departments={departments} />;
  }

  if (isAuthPage) {
    return <Auth page={page} departments={departments} />;
  }

  const logoutButton = (
    <Button
      variant="outline"
      className="h-9 px-3 text-xs"
      onClick={async () => {
        await signOut();
        navigate("/", { replace: true });
      }}
    >
      Log out
    </Button>
  );

  // Wait for auth initialization before evaluating protected student routes (prevents redirect loops)
  if (isProtectedStudent && authStatus === "loading") {
    return <p role="status">Checking session…</p>;
  }

  if (isProtectedStudent && authStatus === "unauthenticated") {
    return (
      <>
        <p className="text-center mb-4">
          Log in with your student account to access {label(page).toLowerCase()}.
        </p>
        <Auth page="login" departments={departments} />
      </>
    );
  }

  if (isProtectedStudent && profileStatus === "loading") {
    return <p role="status">Loading student profile…</p>;
  }

  if (isProtectedStudent && (profileStatus === "error" || profileStatus === "missing")) {
    return (
      <div role="alert" className="panel stack max-w-lg mx-auto">
        <h2>Unable to load student profile</h2>
        <p className="text-sm text-red-600">
          {profileError || "Your student profile could not be retrieved from Supabase."}
        </p>
        <div className="row flex-wrap gap-2">
          <Button onClick={() => void refreshProfile()}>Retry</Button>
          {logoutButton}
        </div>
      </div>
    );
  }

  if (isProtectedStudent && accessStatus === "suspended") {
    return (
      <div className="panel stack max-w-md mx-auto">
        <h2>Account suspended</h2>
        <p>Your account has been suspended. Please contact an administrator.</p>
        {logoutButton}
      </div>
    );
  }

  if (isProtectedStudent && accessStatus === "pending_approval") {
    return (
      <div className="panel stack max-w-md mx-auto">
        <h2>Account pending approval</h2>
        <p>
          Your student account has been created and is awaiting administrator approval before accessing protected study materials.
        </p>
        <div className="row flex-wrap gap-2">
          <Button variant="outline" onClick={() => void refreshProfile()}>
            Check approval status
          </Button>
          {logoutButton}
        </div>
      </div>
    );
  }

  // Protected Admin Route Guards — wait for auth, profile, and DB-level is_admin() check
  if (isProtectedAdmin) {
    if (
      authStatus === "loading" ||
      (authStatus === "authenticated" &&
        (profileStatus === "idle" ||
          profileStatus === "loading" ||
          adminCheckStatus === "loading"))
    ) {
      return <p role="status">Verifying administrator access…</p>;
    }

    if (authStatus === "unauthenticated") {
      return <p role="status">Redirecting to Admin Login…</p>;
    }

    if (
      profileStatus === "error" ||
      profileStatus === "missing" ||
      adminCheckStatus === "error"
    ) {
      return (
        <div role="alert" className="panel stack max-w-lg mx-auto">
          <h2>Unable to verify administrator access</h2>
          <p className="text-sm text-red-600">
            {profileError || "Could not verify administrator privileges with Supabase."}
          </p>
          <div className="row flex-wrap gap-2">
            <Button
              onClick={async () => {
                const p = await refreshProfile();
                if (p?.role === "admin") await verifyAdminAccess();
              }}
            >
              Retry verification
            </Button>
            {logoutButton}
          </div>
        </div>
      );
    }

    if (accessStatus === "suspended") {
      return (
        <div className="panel stack max-w-md mx-auto">
          <h2>Account suspended</h2>
          <p>Your account has been suspended and cannot access the Admin Portal.</p>
          {logoutButton}
        </div>
      );
    }

    if (!isAdminVerified) {
      return (
        <div className="panel stack max-w-md mx-auto">
          <h2>Administrator access required</h2>
          <p>
            Your account does not have administrator privileges. Student accounts are not permitted to access the Admin Portal.
          </p>
          <div className="row flex-wrap gap-2">
            <Link href="/dashboard" className="accent text-sm font-semibold">
              Back to Student Dashboard
            </Link>
            {logoutButton}
          </div>
        </div>
      );
    }
  }

  if (error) {
    return (
      <div role="alert" className="panel stack max-w-lg mx-auto">
        <p className="text-red-600">{error}</p>
        <div className="row gap-2">
          <Link href="/" className="accent text-sm font-semibold">
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  if (!data) return <p role="status">Loading…</p>;

  const { filters: f, items, notices, adminRoute } = data;

  if (page === "admin") {
    return (
      <div className="stack">
        <Admin
          section={adminRoute?.section || "dashboard"}
          table={adminRoute?.table || "dashboard"}
          data={data}
          offset={Number(f.offset || 0)}
          adminProfile={profile}
          onCatalogChange={onCatalogChange}
        />
      </div>
    );
  }

  if (page === "reader") return <Reader id={id} />;

  const offset = Number(f.offset || 0);
  const dep = departments.find(
    (d) => d.id === (f.department || profile?.department_id),
  );
  const studentSem = semesterRows.find((s) => s.id === profile?.semester_id);
  const pageLink = (n: number) =>
    "?" + new URLSearchParams({ ...f, offset: String(n) });

  return (
    <div className="stack">
      <div className="row flex-wrap">
        <Link href="/dashboard">Dashboard</Link>
        <Link href="/materials">All materials</Link>
        <Link href="/profile">Profile</Link>
        <Link href="/settings">Settings</Link>
        <Link href="/payments">Payments</Link>
        {isAdminVerified && (
          <Link className="accent font-semibold" href="/admin/dashboard">
            Admin Portal
          </Link>
        )}
        {authStatus === "authenticated" && logoutButton}
      </div>

      <h2>
        {page === "dashboard"
          ? "Welcome, " + (profile?.full_name || profile?.email || "Student")
          : page === "departments"
            ? (dep?.code || "Department") + " · Semester " + semester
            : page === "subjects" && liveSubjectDetail?.subject
              ? `${liveSubjectDetail.subject.subject_code} · ${liveSubjectDetail.subject.subject_name}`
              : label(page)}
      </h2>

      {page === "dashboard" && (
        <p>
          {dep?.name ? `${dep.name}` : "All departments"}
          {studentSem ? ` · Semester ${studentSem.semester_number}` : ""}
          {profile?.register_number ? ` · ${profile.register_number}` : ""}
          {" · Browse departments, semesters, subjects, and units live"}
        </p>
      )}

      {page === "profile" && profile && (
        <ProfileEditor
          profile={profile}
          departments={departments}
          onUpdated={setProfileDirect}
        />
      )}

      {page === "settings" && (
        <div className="panel stack max-w-xl">
          <Link href="/forgot" className="accent font-semibold">
            Reset password by email
          </Link>
          <p>
            Use the theme switch in the header to save your light/dark display preference.
          </p>
        </div>
      )}

      {data.entitlements && data.entitlements.length > 0 && (
        <div className="stack">
          <h3>Purchased Download Entitlements</h3>
          {data.entitlements.map((e: Row) => (
            <div key={e.id} className="panel row justify-between">
              <div>
                <strong>{e.materials?.title || e.access_plans?.name || "Download Access"}</strong>
                <p className="text-xs">
                  {e.expires_at ? `Valid until ${new Date(e.expires_at).toLocaleDateString()}` : "Lifetime download access"}
                </p>
              </div>
              <span className="badge badge-green">
                <CheckCircle2 size={13} /> Unlocked
              </span>
            </div>
          ))}
        </div>
      )}

      {data.orders &&
        (!data.orders.length ? (
          <p>No payment history yet. Online reading is always free.</p>
        ) : (
          <div className="stack">
            <h3>Order History</h3>
            {data.orders.map((o: Row) => (
              <div key={o.id} className="panel">
                <div className="row justify-between flex-wrap">
                  <strong>{o.materials?.title || o.access_plans?.name || "Order"}</strong>
                  <span
                    className={
                      "badge " +
                      (o.status === "paid"
                        ? "badge-green"
                        : o.status === "failed"
                          ? "badge-red"
                          : "badge-amber")
                    }
                  >
                    {o.status}
                  </span>
                </div>
                <p className="text-sm mt-1">
                  {formatRupees(o.amount_paise)} · {new Date(o.created_at).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        ))}

      {["dashboard", "materials", "bookmarks"].includes(page) && (
        <form
          className="grid sm:grid-cols-3 gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const params = new URLSearchParams();
            fd.forEach((value, key) => {
              const v = String(value).trim();
              if (v) params.set(key, v);
            });
            const target = page === "bookmarks" ? "/bookmarks" : "/materials";
            navigate(target + (params.toString() ? "?" + params.toString() : ""));
          }}
        >
          <input
            className="field"
            aria-label="Search"
            name="q"
            defaultValue={f.q}
            placeholder="Search subjects or materials"
          />
          {data.categories && (
            <>
              {(
                [
                  ["department", departments],
                  [
                    "semester",
                    semesterRows.map((s) => ({
                      id: s.semester_number,
                      name: "Semester " + s.semester_number,
                    })),
                  ],
                  ["category", data.categories],
                ] as [string, Row[]][]
              ).map(([k, list]) => (
                <select
                  key={k}
                  className="field"
                  aria-label={label(k)}
                  name={k}
                  defaultValue={f[k] || ""}
                >
                  <option value="">All {k}s</option>
                  {list.map((v: Row) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              ))}
              <input
                className="field"
                type="number"
                min="1"
                name="unit"
                aria-label="Unit"
                placeholder="Unit"
                defaultValue={f.unit}
              />
              <select
                className="field"
                name="sort"
                aria-label="Sort"
                defaultValue={f.sort || "latest"}
              >
                <option value="latest">Newest first</option>
                <option value="title">Title A–Z</option>
              </select>
              {f.subject && <input type="hidden" name="subject" value={f.subject} />}
            </>
          )}
          <Button type="submit">Search</Button>
        </form>
      )}

      {page === "dashboard" && (
        <AcademicExplorer
          departments={departments}
          semesters={semesterRows}
          defaultDepartmentId={profile?.department_id}
          defaultSemesterId={profile?.semester_id}
        />
      )}

      {page === "departments" && id && semester && (
        <div className="row flex-wrap gap-1.5 text-sm">
          <Link className="accent" href="/departments">Departments</Link>
          <span className="muted">/</span>
          <Link className="accent" href={`/departments/${id}`}>{dep?.code || "Department"}</Link>
          <span className="muted">/</span>
          <span>Semester {semester}</span>
        </div>
      )}

      {["dashboard", "departments", "subjects"].includes(page) && (
        <div className="stack">
          {academicError && (
            <div role="alert" className="panel text-sm text-red-600">
              {academicError}
            </div>
          )}

          {academicLoading ? (
            <p role="status">Loading academic content from Supabase…</p>
          ) : page === "subjects" && id ? (
            !liveSubjectDetail?.subject ? (
              <div className="panel stack">
                <p>Subject not found in the database.</p>
                <Link className="accent text-sm font-semibold" href="/departments">
                  ← Browse departments
                </Link>
              </div>
            ) : (
              <>
                <div className="row flex-wrap gap-1.5 text-sm">
                  <Link className="accent" href="/departments">Departments</Link>
                  {liveSubjectDetail.subject.department && (
                    <>
                      <span className="muted">/</span>
                      <Link
                        className="accent"
                        href={`/departments/${liveSubjectDetail.subject.department.id}`}
                      >
                        {liveSubjectDetail.subject.department.code}
                      </Link>
                    </>
                  )}
                  {liveSubjectDetail.subject.department &&
                    liveSubjectDetail.subject.semester && (
                      <>
                        <span className="muted">/</span>
                        <Link
                          className="accent"
                          href={`/departments/${liveSubjectDetail.subject.department.id}/${liveSubjectDetail.subject.semester.semester_number}`}
                        >
                          Semester {liveSubjectDetail.subject.semester.semester_number}
                        </Link>
                      </>
                    )}
                  <span className="muted">/</span>
                  <span>{liveSubjectDetail.subject.subject_code}</span>
                </div>

                <div className="panel stack gap-1">
                  <h3>
                    {liveSubjectDetail.subject.subject_code} ·{" "}
                    {liveSubjectDetail.subject.subject_name}
                  </h3>
                  <p className="text-sm">
                    {liveSubjectDetail.subject.regulation}
                    {liveSubjectDetail.subject.department
                      ? ` · ${liveSubjectDetail.subject.department.name}`
                      : ""}
                    {liveSubjectDetail.subject.semester
                      ? ` · Semester ${liveSubjectDetail.subject.semester.semester_number}`
                      : ""}
                  </p>
                  {liveSubjectDetail.subject.description && (
                    <p className="text-sm mt-1">{liveSubjectDetail.subject.description}</p>
                  )}
                </div>

                <h3>Units ({liveSubjectDetail.units.length})</h3>
                {!liveSubjectDetail.units.length ? (
                  <div className="panel">
                    <p>No units have been added for this subject yet.</p>
                  </div>
                ) : (
                  <div className="gridcards">
                    <Link
                      className="card"
                      href={`/materials?subject=${liveSubjectDetail.subject.id}`}
                    >
                      <div>
                        <h3>All resources</h3>
                        <p>View materials across all units</p>
                      </div>
                      <ChevronRight />
                    </Link>
                    {liveSubjectDetail.units.map((u) => (
                      <Link
                        className="card"
                        href={`/materials?subject=${liveSubjectDetail.subject!.id}&unit=${u.unit_number}`}
                        key={u.id}
                      >
                        <div>
                          <h3>Unit {u.unit_number}</h3>
                          <p>{u.unit_name}</p>
                          {u.description && (
                            <p className="text-xs muted mt-1">{u.description}</p>
                          )}
                        </div>
                        <ChevronRight />
                      </Link>
                    ))}
                  </div>
                )}
              </>
            )
          ) : (
            <>
              {page === "dashboard" && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3>
                    {profile?.department_id || profile?.semester_id
                      ? "Your subjects"
                      : "Available subjects"}
                  </h3>
                  <Link href="/departments" className="accent text-sm font-semibold">
                    Browse all departments →
                  </Link>
                </div>
              )}
              {!liveSubjects || !liveSubjects.length ? (
                <div className="panel">
                  <p>
                    {page === "dashboard" && (profile?.department_id || profile?.semester_id)
                      ? "No subjects have been added for your department and semester yet. Use the hierarchy browser above to explore other semesters."
                      : "No subjects have been assigned yet."}
                  </p>
                </div>
              ) : (
                <div className="gridcards">
                  {liveSubjects.map((s) => (
                    <Link className="card" key={s.id} href={"/subjects/" + s.id}>
                      <div>
                        <h3>{s.subject_name}</h3>
                        <p>
                          {s.subject_code} · {s.regulation}
                          {s.department ? ` · ${s.department.code}` : ""}
                          {s.semester ? ` · Sem ${s.semester.semester_number}` : ""}
                        </p>
                        <div className="mt-1.5">
                          <span className="badge badge-blue">
                            {s.unit_count ?? 0} {s.unit_count === 1 ? "unit" : "units"}
                          </span>
                        </div>
                      </div>
                      <ChevronRight />
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {notices && (
        <>
          <h3>Important announcements</h3>
          {!notices.length && <p>No announcements yet.</p>}
          {notices.slice(0, 12).map((n: Row) => (
            <div key={n.id} className="panel">
              <strong>{n.title}</strong>
              <p className="whitespace-pre-wrap">{n.body}</p>
            </div>
          ))}
        </>
      )}

      {items && (
        <Items
          items={items}
          title={page === "dashboard" ? "Recently uploaded" : "Study materials"}
        />
      )}

      {data.recent && (
        <>
          <Items title="Recently viewed" items={data.recent} />
          <Items title="Bookmarks" items={data.saved} />
        </>
      )}

      <div className="row gap-4 text-sm font-semibold">
        {offset > 0 && (
          <Link className="accent" href={pageLink(offset - 12)}>
            ← Previous
          </Link>
        )}
        {(items?.length > 12 || notices?.length > 12) && (
          <Link className="accent" href={pageLink(offset + 12)}>
            Next →
          </Link>
        )}
      </div>
    </div>
  );
}
