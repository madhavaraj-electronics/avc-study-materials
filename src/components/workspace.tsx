import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  Lock,
} from "lucide-react";
import { Link } from "./Link";
import { PdfCanvasViewer } from "./PdfCanvasViewer";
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
import {
  CATEGORY_LABEL_MAP,
  MATERIAL_CATEGORIES,
  createSignedPdfUrl,
  formatFileSize,
  getMaterialById,
  listMaterials,
  recordMaterialDownload,
  recordMaterialView,
  type MaterialWithRelations,
} from "../lib/materials";
import {
  describeAnnouncementScope,
  listAnnouncements,
  listBookmarkedMaterials,
  listUserBookmarkIds,
  toggleBookmark,
  type AnnouncementWithRelations,
} from "../lib/community";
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
  const { user, isAdminVerified } = useAuth();
  const [material, setMaterial] = useState<MaterialWithRelations | null>(null);
  const [pdfUrl, setPdfUrl] = useState("");
  const [detectedPages, setDetectedPages] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [error, setError] = useState("");
  const [requiresSignIn, setRequiresSignIn] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setRequiresSignIn(false);
    setPdfUrl("");
    setDetectedPages(null);

    async function load() {
      try {
        const record = await getMaterialById(id);
        if (!active) return;
        if (!record) {
          setError("Study material not found or is not published yet.");
          return;
        }
        setMaterial(record);

        if (!record.file_path) {
          setError("No PDF file has been uploaded for this material yet.");
          return;
        }

        if (!user?.id) {
          setRequiresSignIn(true);
          setError("Sign in with an approved student account to read this PDF online for free.");
          return;
        }

        try {
          const signedUrl = await createSignedPdfUrl(record.file_path, { expiresIn: 900 });
          if (!active) return;
          setPdfUrl(signedUrl);
        } catch {
          // Allow PdfCanvasViewer to attempt authenticated Storage download fallback.
        }

        // Record view once on open (enforced server-side via atomic RPC).
        void recordMaterialView(record.id);

        if (user?.id) {
          listUserBookmarkIds(user.id)
            .then((ids) => {
              if (active) setBookmarked(ids.has(record.id));
            })
            .catch(() => {});
        }
      } catch (e) {
        if (active) setError((e as Error).message || "Unable to open PDF material.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [id, user?.id]);

  const pricePaise = Number(material?.download_price_paise || 0);
  const canDownloadFree =
    isAdminVerified ||
    Boolean(material?.allow_download && pricePaise === 0);
  const needsPayment =
    !isAdminVerified && Boolean(material?.allow_download && pricePaise > 0);

  async function handleDownload() {
    if (!material?.file_path || downloading) return;
    setDownloading(true);
    setError("");
    try {
      const signedUrl = await createSignedPdfUrl(material.file_path, {
        download: material.file_name || `${material.title}.pdf`,
        expiresIn: 300,
      });
      const anchor = document.createElement("a");
      anchor.href = signedUrl;
      anchor.download = material.file_name || "document.pdf";
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      await recordMaterialDownload(material.id);
    } catch (e) {
      setError((e as Error).message || "Unable to download PDF.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div id="reader" className="stack bg-slate-900 text-white p-3 sm:p-4 rounded-xl">
      <div className="row justify-between flex-wrap gap-2">
        <Link href="/materials" className="text-xs font-semibold text-blue-300 hover:underline">
          ← Back to study materials
        </Link>
        {material?.subject && (
          <Link
            href={`/subjects/${material.subject.id}`}
            className="text-xs text-slate-300 hover:underline"
          >
            {material.subject.department?.code ? `${material.subject.department.code} · ` : ""}
            {material.subject.semester ? `Sem ${material.subject.semester.semester_number} · ` : ""}
            {material.subject.subject_code}
          </Link>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-lg bg-red-900/60 border border-red-500/40 px-3 py-2.5 text-sm text-red-100 flex flex-wrap items-center justify-between gap-2">
          <span>{error}</span>
          {requiresSignIn && (
            <Link
              href={`/login?next=${encodeURIComponent(`/reader/${id}`)}`}
              className="inline-flex items-center rounded-md bg-white text-slate-900 px-3 py-1 text-xs font-semibold hover:bg-blue-50"
            >
              Sign in to read
            </Link>
          )}
        </div>
      )}

      {material && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-white text-lg truncate">{material.title}</h3>
              <p className="text-xs text-slate-300 mt-0.5 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <BookOpen size={13} /> Free online reading
                </span>
                <span>· {CATEGORY_LABEL_MAP[material.category] || material.category}</span>
                {material.unit ? <span>· Unit {material.unit.unit_number}</span> : null}
                {(material.page_count || detectedPages) ? (
                  <span>· {material.page_count || detectedPages} pages</span>
                ) : null}
                {material.file_size_bytes ? (
                  <span>· {formatFileSize(material.file_size_bytes)}</span>
                ) : null}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {pdfUrl && (
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 px-3 h-9 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <ExternalLink size={14} /> Open in tab
                </a>
              )}
              {user?.id && (
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={bookmarkBusy}
                  className="h-9 w-9 text-white hover:text-blue-300"
                  aria-label={bookmarked ? "Remove bookmark" : "Bookmark material"}
                  aria-pressed={bookmarked}
                  onClick={async () => {
                    if (!material || !user?.id || bookmarkBusy) return;
                    setBookmarkBusy(true);
                    try {
                      const next = !bookmarked;
                      await toggleBookmark(user.id, material.id, next);
                      setBookmarked(next);
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBookmarkBusy(false);
                    }
                  }}
                >
                  <Bookmark size={16} fill={bookmarked ? "currentColor" : "none"} />
                </Button>
              )}
              {material.file_path && canDownloadFree && (
                <Button
                  disabled={downloading}
                  onClick={() => void handleDownload()}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white h-9 px-3 text-xs"
                >
                  <Download size={14} />
                  {downloading ? "Preparing…" : "Download PDF"}
                </Button>
              )}
              {material.file_path && needsPayment && (
                <Button
                  onClick={() => setShowPayModal(true)}
                  className="bg-amber-500 hover:bg-amber-600 text-slate-950 h-9 px-3 text-xs"
                >
                  <Lock size={14} />
                  Buy PDF Download · {formatRupees(pricePaise)}
                </Button>
              )}
              {material.file_path && !material.allow_download && !isAdminVerified && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-800 border border-slate-600 px-3 h-9 text-xs text-slate-300">
                  <Eye size={14} /> View only
                </span>
              )}
            </div>
          </div>

          {material.description && (
            <p className="text-sm text-slate-300">{material.description}</p>
          )}
        </>
      )}

      {loading && (
        <p role="status" className="text-center py-8 text-slate-300">
          Loading PDF securely from Supabase Storage…
        </p>
      )}

      {!loading && !requiresSignIn && material?.file_path && (
        <PdfCanvasViewer
          filePath={material.file_path}
          signedUrl={pdfUrl || null}
          title={material.title || "PDF Reader"}
          heightClass="h-[74vh]"
          fullscreenTargetId="reader"
          onUrlRefreshed={(freshUrl) => setPdfUrl(freshUrl)}
          onPageCount={(count) => setDetectedPages(count)}
        />
      )}

      {showPayModal && material && (
        <div className="modal-backdrop text-slate-900 dark:text-slate-100" role="dialog" aria-modal="true">
          <div className="modal-card stack">
            <h3>Unlock PDF Download</h3>
            <p>
              Online reading for <strong>{material.title}</strong> is always free. Download price:{" "}
              <strong>{formatRupees(pricePaise)}</strong>.
            </p>
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
              Online payment checkout is not enabled yet. You can continue reading this PDF online for free.
            </div>
            <div className="row justify-end gap-2">
              <Button variant="outline" onClick={() => setShowPayModal(false)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Items({
  items,
  title,
  bookmarkedIds,
  onBookmarkChanged,
}: {
  items: Row[];
  title: string;
  bookmarkedIds?: Set<string>;
  onBookmarkChanged?: (materialId: string, saved: boolean) => void;
}) {
  const { user } = useAuth();
  const [savedOverrides, setSavedOverrides] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  return (
    <div className="stack">
      <h3>{title}</h3>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      {!items.length && <p>No materials here yet.</p>}
      {items.slice(0, 12).map((i) => {
        const price = Number(i.download_price_paise || 0);
        const isSaved =
          savedOverrides[i.id] ?? (bookmarkedIds ? bookmarkedIds.has(i.id) : Boolean(i.saved));
        return (
          <div key={i.id} className="panel row">
            <Link className="flex-1 min-w-0" href={"/reader/" + i.id}>
              <strong>{i.title}</strong>
              <p className="text-sm">
                {[
                  i.code || i.subject?.subject_code,
                  CATEGORY_LABEL_MAP[i.category] || i.category,
                  i.unit_number ? `Unit ${i.unit_number}` : i.unit ? `Unit ${i.unit}` : "",
                  i.pages || i.page_count ? `${i.pages || i.page_count} pages` : "",
                  i.file_size_bytes ? formatFileSize(i.file_size_bytes) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <div className="flex flex-wrap gap-2 mt-1 text-xs">
                <span className="badge badge-green">Free to read</span>
                {i.allow_download === false ? (
                  <span className="badge badge-blue">View only</span>
                ) : price > 0 ? (
                  <span className="badge badge-amber">
                    Download {formatRupees(price)}
                  </span>
                ) : (
                  <span className="badge badge-blue">Free download</span>
                )}
                {typeof i.view_count === "number" && (
                  <span className="muted">{i.view_count} views</span>
                )}
              </div>
            </Link>
            <Button
              aria-label={isSaved ? "Remove bookmark" : "Bookmark"}
              title={isSaved ? "Remove bookmark" : "Save bookmark"}
              variant="ghost"
              size="icon"
              disabled={busyId === i.id}
              aria-pressed={isSaved}
              onClick={async () => {
                if (!user?.id) {
                  setError("Please log in to bookmark study materials.");
                  return;
                }
                const next = !isSaved;
                setBusyId(i.id);
                setError("");
                try {
                  await toggleBookmark(user.id, i.id, next);
                  setSavedOverrides((prev) => ({ ...prev, [i.id]: next }));
                  onBookmarkChanged?.(i.id, next);
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusyId(null);
                }
              }}
            >
              <Bookmark fill={isSaved ? "currentColor" : "none"} />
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
  if (id === "announcements") return { section: "announcements", table: "announcements" };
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
    user,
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
  const [liveMaterials, setLiveMaterials] = useState<Row[] | null>(null);
  const [materialsLoading, setMaterialsLoading] = useState(false);
  const [materialsError, setMaterialsError] = useState("");
  const [bookmarkIds, setBookmarkIds] = useState<Set<string>>(new Set());
  const [liveBookmarks, setLiveBookmarks] = useState<Row[] | null>(null);
  const [bookmarksLoading, setBookmarksLoading] = useState(false);
  const [bookmarksError, setBookmarksError] = useState("");
  const [liveNotices, setLiveNotices] = useState<AnnouncementWithRelations[] | null>(null);
  const [noticesLoading, setNoticesLoading] = useState(false);
  const [noticesError, setNoticesError] = useState("");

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

  // Fetch live published PDF materials from Supabase for /materials and /dashboard
  useEffect(() => {
    if (isAuthPage || isAdminLogin || isProtectedAdmin) return;
    if (page === "dashboard" && authStatus !== "authenticated") return;
    if (!["dashboard", "materials"].includes(page)) return;

    const query = Object.fromEntries(new URLSearchParams(location.search));
    let active = true;
    setMaterialsLoading(true);
    setMaterialsError("");

    listMaterials({
      publishedOnly: true,
      departmentId: query.department || undefined,
      semesterNumber: query.semester ? Number(query.semester) : undefined,
      subjectId: query.subject || undefined,
      unitNumber: query.unit ? Number(query.unit) : undefined,
      category: query.category || undefined,
      search: query.q || undefined,
      sort: query.sort === "title" ? "title" : "latest",
    })
      .then((rows) => {
        if (!active) return;
        setLiveMaterials(
          rows.map((m) => ({
            ...m,
            code: m.subject?.subject_code || "",
            unit_number: m.unit?.unit_number ?? null,
            unit: m.unit?.unit_number ?? null,
            pages: m.page_count ?? null,
          })),
        );
      })
      .catch((e) => {
        if (active) {
          setMaterialsError(
            (e as Error).message || "Unable to load study materials from Supabase.",
          );
          setLiveMaterials([]);
        }
      })
      .finally(() => {
        if (active) setMaterialsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    page,
    location.search,
    isAuthPage,
    isAdminLogin,
    isProtectedAdmin,
    authStatus,
    catalogVersion,
  ]);

  // Load permanent bookmark IDs for authenticated user
  useEffect(() => {
    if (!user?.id || isAuthPage || isAdminLogin || isProtectedAdmin) {
      setBookmarkIds(new Set());
      return;
    }
    let active = true;
    listUserBookmarkIds(user.id)
      .then((ids) => {
        if (active) setBookmarkIds(ids);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id, page, isAuthPage, isAdminLogin, isProtectedAdmin]);

  // Load live bookmarked study materials on /bookmarks
  useEffect(() => {
    if (page !== "bookmarks" || !user?.id || authStatus !== "authenticated") return;
    let active = true;
    setBookmarksLoading(true);
    setBookmarksError("");
    listBookmarkedMaterials(user.id)
      .then((rows) => {
        if (!active) return;
        const mapped = rows.map((m) => ({
          ...m,
          code: m.subject?.subject_code || "",
          unit_number: m.unit?.unit_number ?? null,
          unit: m.unit?.unit_number ?? null,
          pages: m.page_count ?? null,
          saved: true,
        }));
        setLiveBookmarks(mapped);
        setBookmarkIds(new Set(rows.map((r) => r.id)));
      })
      .catch((e) => {
        if (active) {
          setBookmarksError((e as Error).message || "Unable to load bookmarks from Supabase.");
          setLiveBookmarks([]);
        }
      })
      .finally(() => {
        if (active) setBookmarksLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, user?.id, authStatus]);

  // Load live targeted announcements from Supabase for /dashboard and /announcements
  useEffect(() => {
    if (isAuthPage || isAdminLogin || isProtectedAdmin) return;
    if (page === "dashboard" && authStatus !== "authenticated") return;
    if (!["dashboard", "announcements"].includes(page)) return;

    let active = true;
    setNoticesLoading(true);
    setNoticesError("");
    listAnnouncements({
      publishedOnly: true,
      limit: page === "dashboard" ? 5 : 50,
    })
      .then((rows) => {
        if (active) setLiveNotices(rows);
      })
      .catch((e) => {
        if (active) {
          setNoticesError((e as Error).message || "Unable to load announcements from Supabase.");
          setLiveNotices([]);
        }
      })
      .finally(() => {
        if (active) setNoticesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, isAuthPage, isAdminLogin, isProtectedAdmin, authStatus, profile?.department_id, profile?.semester_id]);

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

  const { filters: f, items, adminRoute } = data;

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
                  ["category", MATERIAL_CATEGORIES.map((c) => ({ id: c.value, name: c.label }))],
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

      {["dashboard", "announcements"].includes(page) && (
        <div className="stack">
          <h3>Important announcements</h3>
          {noticesError && (
            <div role="alert" className="panel text-sm text-red-600">
              {noticesError}
            </div>
          )}
          {noticesLoading ? (
            <p role="status">Loading announcements from Supabase…</p>
          ) : !liveNotices || !liveNotices.length ? (
            <div className="panel">
              <p>No announcements yet.</p>
            </div>
          ) : (
            liveNotices.map((n) => (
              <div key={n.id} className="panel stack gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{n.title}</strong>
                  <span className="badge badge-blue">{describeAnnouncementScope(n)}</span>
                </div>
                <p className="text-sm whitespace-pre-wrap">{n.body}</p>
                <small className="muted">
                  {new Date(n.created_at).toLocaleString()}
                </small>
              </div>
            ))
          )}
        </div>
      )}

      {page === "bookmarks" && (
        <div className="stack">
          {bookmarksError && (
            <div role="alert" className="panel text-sm text-red-600">
              {bookmarksError}
            </div>
          )}
          {bookmarksLoading ? (
            <p role="status">Loading saved bookmarks from Supabase…</p>
          ) : (
            <Items
              items={liveBookmarks || []}
              title="Saved bookmarks"
              bookmarkedIds={bookmarkIds}
              onBookmarkChanged={(materialId, saved) => {
                setBookmarkIds((prev) => {
                  const next = new Set(prev);
                  if (saved) next.add(materialId);
                  else next.delete(materialId);
                  return next;
                });
                if (!saved) {
                  setLiveBookmarks((prev) =>
                    prev ? prev.filter((item) => item.id !== materialId) : prev,
                  );
                }
              }}
            />
          )}
        </div>
      )}

      {["dashboard", "materials"].includes(page) && (
        <div className="stack">
          {materialsError && (
            <div role="alert" className="panel text-sm text-red-600">
              {materialsError}
            </div>
          )}
          {materialsLoading ? (
            <p role="status">Loading study materials from Supabase…</p>
          ) : (
            <Items
              items={liveMaterials || []}
              title={page === "dashboard" ? "Recently uploaded" : "Study materials"}
              bookmarkedIds={bookmarkIds}
              onBookmarkChanged={(materialId, saved) => {
                setBookmarkIds((prev) => {
                  const next = new Set(prev);
                  if (saved) next.add(materialId);
                  else next.delete(materialId);
                  return next;
                });
              }}
            />
          )}
        </div>
      )}

      {!["dashboard", "materials", "bookmarks", "announcements"].includes(page) && items && (
        <Items items={items} title="Study materials" bookmarkedIds={bookmarkIds} />
      )}

      {data.recent && data.recent.length > 0 && (
        <Items title="Recently viewed" items={data.recent} bookmarkedIds={bookmarkIds} />
      )}

      <div className="row gap-4 text-sm font-semibold">
        {offset > 0 && (
          <Link className="accent" href={pageLink(offset - 12)}>
            ← Previous
          </Link>
        )}
        {items?.length > 12 && (
          <Link className="accent" href={pageLink(offset + 12)}>
            Next →
          </Link>
        )}
      </div>
    </div>
  );
}
