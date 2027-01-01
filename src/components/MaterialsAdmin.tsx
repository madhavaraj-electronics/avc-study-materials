import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileText,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "./ui/button";
import { Link } from "./Link";
import { PdfCanvasViewer } from "./PdfCanvasViewer";
import { useAuth } from "./authContext";
import type {
  DepartmentRow,
  MaterialCategory,
  SemesterRow,
} from "../lib/database.types";
import {
  listDepartments,
  listSemesters,
  listSubjects,
  listUnits,
  type SubjectWithRelations,
  type UnitWithRelations,
} from "../lib/academics";
import {
  CATEGORY_LABEL_MAP,
  MATERIAL_CATEGORIES,
  MAX_PDF_BYTES,
  createMaterial,
  createSignedPdfUrl,
  deleteMaterial,
  formatFileSize,
  listMaterials,
  recordMaterialDownload,
  replaceMaterialPdf,
  setMaterialPublished,
  updateMaterial,
  validatePdfFile,
  type MaterialWithRelations,
} from "../lib/materials";
import { formatRupees } from "../lib/forms";

function ConfirmDeleteModal({
  title,
  message,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="mat-del-title">
      <div className="modal-card stack">
        <div className="row gap-2">
          <AlertTriangle className="text-red-500 shrink-0" size={22} />
          <h3 id="mat-del-title">{title}</h3>
        </div>
        <p className="text-sm">{message}</p>
        <div className="row justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            className="bg-red-600 hover:bg-red-700 text-white"
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? "Deleting…" : "Delete Permanently"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PdfPreviewModal({
  material,
  url,
  loading,
  error,
  onUrlRefreshed,
  onDownload,
  onClose,
}: {
  material: MaterialWithRelations;
  url: string;
  loading: boolean;
  error: string;
  onUrlRefreshed: (url: string) => void;
  onDownload: () => void;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pdf-preview-title">
      <div className="modal-card stack max-w-4xl w-full max-h-[92vh]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 id="pdf-preview-title" className="truncate">{material.title}</h3>
            <p className="text-xs muted">
              {material.file_name || "document.pdf"}
              {material.page_count ? ` · ${material.page_count} pages` : ""}
              {material.file_size_bytes ? ` · ${formatFileSize(material.file_size_bytes)}` : ""}
            </p>
          </div>
          <div className="row gap-2">
            <Button variant="outline" className="h-9 px-3 text-xs" onClick={onDownload}>
              <Download size={14} /> Download
            </Button>
            <Button variant="ghost" size="icon" aria-label="Close preview" onClick={onClose}>
              <X size={18} />
            </Button>
          </div>
        </div>

        {loading && <p role="status" className="py-8 text-center">Generating secure preview link…</p>}
        {error && (
          <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}
        {!loading && !error && material.file_path && (
          <PdfCanvasViewer
            filePath={material.file_path}
            signedUrl={url || null}
            title={`Preview ${material.title}`}
            heightClass="h-[64vh]"
            onUrlRefreshed={onUrlRefreshed}
          />
        )}
      </div>
    </div>
  );
}

function InlinePdfReplaceZone({
  material,
  busy,
  onReplace,
  onError,
}: {
  material: MaterialWithRelations;
  busy: boolean;
  onReplace: (file: File) => void;
  onError: (msg: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  async function pick(file: File | null | undefined) {
    if (!file || busy) return;
    try {
      await validatePdfFile(file);
      onReplace(file);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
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
        void pick(e.dataTransfer.files?.[0]);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      <div className="stack gap-1.5 items-center">
        <Upload size={17} className="accent" />
        <p className="text-xs text-center">
          {material.file_path
            ? "Drag & drop a replacement PDF (max 4 MB). Existing file is preserved if upload fails."
            : "Drag & drop a PDF file here (max 4 MB) to attach it to this record."}
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          className="h-8 px-3 text-xs"
          onClick={() => inputRef.current?.click()}
        >
          {busy ? "Uploading…" : material.file_path ? "Replace PDF" : "Upload PDF"}
        </Button>
      </div>
    </div>
  );
}

export function MaterialsAdmin({
  onToast,
}: {
  onToast: (msg: string, tone: "success" | "error") => void;
}) {
  const { user } = useAuth();

  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [semesters, setSemesters] = useState<SemesterRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectWithRelations[]>([]);
  const [units, setUnits] = useState<UnitWithRelations[]>([]);
  const [materials, setMaterials] = useState<MaterialWithRelations[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Filters
  const [filterDept, setFilterDept] = useState("");
  const [filterSem, setFilterSem] = useState("");
  const [filterSubject, setFilterSubject] = useState("");
  const [filterUnit, setFilterUnit] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterStatus, setFilterStatus] = useState<"all" | "published" | "draft">("all");
  const [searchText, setSearchText] = useState("");

  // Create / Edit Form state
  const [editing, setEditing] = useState(false);
  const [editMaterial, setEditMaterial] = useState<MaterialWithRelations | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileMeta, setFileMeta] = useState<{
    name: string;
    size: number;
    pages: number | null;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    department_id: "",
    semester_id: "",
    subject_id: "",
    unit_id: "",
    title: "",
    description: "",
    category: "lecture_notes" as MaterialCategory,
    allow_download: true,
    price_rupees: "0",
    published: true,
  });

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<MaterialWithRelations | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Preview modal
  const [previewMaterial, setPreviewMaterial] = useState<MaterialWithRelations | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [deptRows, semRows, subjRows, unitRows, matRows] = await Promise.all([
        listDepartments(),
        listSemesters(),
        listSubjects(),
        listUnits(),
        listMaterials(),
      ]);
      setDepartments(deptRows);
      setSemesters(semRows);
      setSubjects(subjRows);
      setUnits(unitRows);
      setMaterials(matRows);
    } catch (e) {
      setLoadError((e as Error).message || "Unable to load materials from Supabase.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Cascading options for filter bar
  const subjectsForFilter = useMemo(
    () =>
      subjects.filter((s) => {
        if (filterDept && s.department_id !== filterDept) return false;
        if (filterSem && s.semester_id !== filterSem) return false;
        return true;
      }),
    [subjects, filterDept, filterSem],
  );

  const unitsForFilter = useMemo(
    () => (filterSubject ? units.filter((u) => u.subject_id === filterSubject) : []),
    [units, filterSubject],
  );

  // Cascading options for form
  const subjectsForForm = useMemo(
    () =>
      subjects.filter((s) => {
        if (form.department_id && s.department_id !== form.department_id) return false;
        if (form.semester_id && s.semester_id !== form.semester_id) return false;
        return true;
      }),
    [subjects, form.department_id, form.semester_id],
  );

  const unitsForForm = useMemo(
    () => (form.subject_id ? units.filter((u) => u.subject_id === form.subject_id) : []),
    [units, form.subject_id],
  );

  const filteredMaterials = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return materials.filter((m) => {
      if (filterDept && m.subject?.department_id !== filterDept) return false;
      if (filterSem && m.subject?.semester_id !== filterSem) return false;
      if (filterSubject && m.subject_id !== filterSubject) return false;
      if (filterUnit && m.unit_id !== filterUnit) return false;
      if (filterCategory && m.category !== filterCategory) return false;
      if (filterStatus === "published" && !m.published) return false;
      if (filterStatus === "draft" && m.published) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        (m.description || "").toLowerCase().includes(q) ||
        (m.file_name || "").toLowerCase().includes(q) ||
        (CATEGORY_LABEL_MAP[m.category] || m.category).toLowerCase().includes(q) ||
        (m.subject?.subject_code || "").toLowerCase().includes(q) ||
        (m.subject?.subject_name || "").toLowerCase().includes(q) ||
        (m.subject?.department?.code || "").toLowerCase().includes(q)
      );
    });
  }, [
    materials,
    filterDept,
    filterSem,
    filterSubject,
    filterUnit,
    filterCategory,
    filterStatus,
    searchText,
  ]);

  function openCreate() {
    setEditMaterial(null);
    setFormError("");
    setSelectedFile(null);
    setFileMeta(null);
    const matchedSubj = filterSubject ? subjects.find((s) => s.id === filterSubject) : undefined;
    setForm({
      department_id: matchedSubj?.department_id || filterDept || "",
      semester_id: matchedSubj?.semester_id || filterSem || "",
      subject_id: matchedSubj?.id || "",
      unit_id: filterUnit || "",
      title: "",
      description: "",
      category: "lecture_notes",
      allow_download: true,
      price_rupees: "0",
      published: true,
    });
    setEditing(true);
    window.scrollTo(0, 0);
  }

  function openEdit(m: MaterialWithRelations) {
    setEditMaterial(m);
    setFormError("");
    setSelectedFile(null);
    setFileMeta(null);
    setForm({
      department_id: m.subject?.department_id || "",
      semester_id: m.subject?.semester_id || "",
      subject_id: m.subject_id,
      unit_id: m.unit_id || "",
      title: m.title,
      description: m.description || "",
      category: m.category,
      allow_download: m.allow_download,
      price_rupees: String((m.download_price_paise || 0) / 100),
      published: m.published,
    });
    setEditing(true);
    window.scrollTo(0, 0);
  }

  async function handleFormFileSelect(file: File | null | undefined) {
    if (!file) return;
    setFormError("");
    try {
      const v = await validatePdfFile(file);
      setSelectedFile(v.file);
      setFileMeta({ name: v.fileName, size: v.sizeBytes, pages: v.pageCount });
    } catch (e) {
      setSelectedFile(null);
      setFileMeta(null);
      setFormError((e as Error).message);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setFormError("");

    const parsedRupees = Number(form.price_rupees || 0);
    if (!Number.isFinite(parsedRupees) || parsedRupees < 0) {
      setFormError("Download price must be 0 or a positive amount in ₹.");
      return;
    }
    const pricePaise = Math.round(parsedRupees * 100);

    setSaving(true);
    try {
      const payload = {
        subject_id: form.subject_id,
        unit_id: form.unit_id || null,
        title: form.title,
        description: form.description,
        category: form.category,
        allow_download: form.allow_download,
        download_price_paise: pricePaise,
        published: form.published,
      };

      if (editMaterial) {
        await updateMaterial(editMaterial.id, payload);
        if (selectedFile) {
          // Safe replacement: preserves existing PDF if upload or DB update fails.
          await replaceMaterialPdf(
            {
              id: editMaterial.id,
              subject_id: payload.subject_id,
              file_path: editMaterial.file_path,
            },
            selectedFile,
          );
        }
        onToast("Material updated in Supabase.", "success");
      } else {
        await createMaterial(payload, selectedFile, user?.id || null);
        onToast(
          selectedFile
            ? "PDF material uploaded and saved to Supabase."
            : "Material record created in Supabase.",
          "success",
        );
      }

      setEditing(false);
      setEditMaterial(null);
      setSelectedFile(null);
      setFileMeta(null);
      await loadAll();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleInlineReplace(m: MaterialWithRelations, file: File) {
    setBusyId(m.id);
    try {
      await replaceMaterialPdf(m, file);
      onToast(`Replaced PDF for "${m.title}".`, "success");
      await loadAll();
    } catch (e) {
      onToast((e as Error).message, "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleTogglePublish(m: MaterialWithRelations) {
    setBusyId(m.id);
    try {
      await setMaterialPublished(m.id, !m.published);
      onToast(
        !m.published ? `Published "${m.title}".` : `Unpublished "${m.title}".`,
        "success",
      );
      await loadAll();
    } catch (e) {
      onToast((e as Error).message, "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handlePreview(m: MaterialWithRelations) {
    if (!m.file_path) {
      onToast("No PDF file is attached to this material yet.", "error");
      return;
    }
    setPreviewMaterial(m);
    setPreviewUrl("");
    setPreviewError("");
    setPreviewLoading(true);
    try {
      const url = await createSignedPdfUrl(m.file_path, { expiresIn: 600 });
      setPreviewUrl(url);
    } catch (e) {
      setPreviewError((e as Error).message);
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleDownload(m: MaterialWithRelations) {
    if (!m.file_path) {
      onToast("No PDF file is attached to this material yet.", "error");
      return;
    }
    setBusyId(m.id);
    try {
      const url = await createSignedPdfUrl(m.file_path, {
        download: m.file_name || `${m.title}.pdf`,
        expiresIn: 300,
      });
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = m.file_name || "document.pdf";
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      await recordMaterialDownload(m.id);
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
      await deleteMaterial(deleteTarget);
      onToast(`Deleted "${deleteTarget.title}".`, "success");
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
          <h2>PDF Materials</h2>
          <p className="text-sm">
            Upload PDFs (max 4 MB), assign Department → Semester → Subject → Unit, manage pricing, and control student visibility. Online reading is always free.
          </p>
        </div>
        <div className="row flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={loading} onClick={() => void loadAll()}>
            <RefreshCw size={15} /> Refresh
          </Button>
          {!editing && (
            <Button type="button" onClick={openCreate} disabled={!subjects.length}>
              <Plus size={16} /> Upload Material
            </Button>
          )}
        </div>
      </div>

      {!loading && !subjects.length && (
        <div className="panel text-sm">
          Create at least one <strong>Subject</strong> under{" "}
          <Link href="/admin/subjects" className="accent font-semibold">
            Subjects & Units
          </Link>{" "}
          before uploading PDF materials.
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200 row justify-between flex-wrap gap-2"
        >
          <span>{loadError}</span>
          <Button type="button" variant="outline" className="h-8 px-3 text-xs" onClick={() => void loadAll()}>
            Retry
          </Button>
        </div>
      )}

      {editing ? (
        <form className="stack panel max-w-2xl" onSubmit={handleSave}>
          <h3>{editMaterial ? `Edit Material` : `New PDF Material`}</h3>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
            >
              {formError}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <label>
              <span>Department</span>
              <select
                className="field"
                value={form.department_id}
                onChange={(e) =>
                  setForm({
                    ...form,
                    department_id: e.target.value,
                    semester_id: "",
                    subject_id: "",
                    unit_id: "",
                  })
                }
              >
                <option value="">All departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Semester</span>
              <select
                className="field"
                value={form.semester_id}
                onChange={(e) =>
                  setForm({
                    ...form,
                    semester_id: e.target.value,
                    subject_id: "",
                    unit_id: "",
                  })
                }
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

          <div className="grid sm:grid-cols-2 gap-3">
            <label>
              <span>Subject</span>
              <select
                className="field"
                required
                value={form.subject_id}
                onChange={(e) =>
                  setForm({ ...form, subject_id: e.target.value, unit_id: "" })
                }
              >
                <option value="">
                  {subjectsForForm.length ? "Select subject…" : "No matching subjects"}
                </option>
                {subjectsForForm.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.subject_code} · {s.subject_name} ({s.department?.code || "—"} · Sem {s.semester?.semester_number ?? "—"})
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Unit <small className="font-normal muted">(optional)</small></span>
              <select
                className="field"
                value={form.unit_id}
                disabled={!form.subject_id || !unitsForForm.length}
                onChange={(e) => setForm({ ...form, unit_id: e.target.value })}
              >
                <option value="">
                  {!form.subject_id
                    ? "Select subject first"
                    : unitsForForm.length
                      ? "All units / General"
                      : "No units added for subject"}
                </option>
                {unitsForForm.map((u) => (
                  <option key={u.id} value={u.id}>
                    Unit {u.unit_number}: {u.unit_name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label>
            <span>Title</span>
            <input
              className="field"
              required
              minLength={2}
              maxLength={200}
              placeholder="e.g. Unit 1 Complete Lecture Notes"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </label>

          <label>
            <span>Description <small className="font-normal muted">(optional)</small></span>
            <textarea
              className="field"
              rows={3}
              placeholder="Short description of topics, regulation, or exam relevance"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>

          <div className="grid sm:grid-cols-2 gap-3">
            <label>
              <span>Category</span>
              <select
                className="field"
                required
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as MaterialCategory })
                }
              >
                {MATERIAL_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Download Price (₹) <small className="font-normal muted">(0 = Free)</small></span>
              <input
                className="field"
                type="number"
                min={0}
                step="0.01"
                value={form.price_rupees}
                onChange={(e) => setForm({ ...form, price_rupees: e.target.value })}
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-6 text-sm">
            <label className="row gap-2 font-medium">
              <input
                type="checkbox"
                className="size-4"
                checked={form.allow_download}
                onChange={(e) => setForm({ ...form, allow_download: e.target.checked })}
              />
              <span>Allow PDF downloads</span>
            </label>
            <label className="row gap-2 font-medium">
              <input
                type="checkbox"
                className="size-4"
                checked={form.published}
                onChange={(e) => setForm({ ...form, published: e.target.checked })}
              />
              <span>Published (visible to students)</span>
            </label>
          </div>

          <div className="stack gap-2">
            <span className="text-sm font-semibold">
              {editMaterial?.file_path
                ? "Replace PDF File (optional — max 4 MB)"
                : "PDF File (max 4 MB)"}
            </span>
            {editMaterial?.file_path && !fileMeta && (
              <p className="text-xs muted">
                Current file: <strong>{editMaterial.file_name || "document.pdf"}</strong>
                {editMaterial.page_count ? ` · ${editMaterial.page_count} pages` : ""}
                {editMaterial.file_size_bytes
                  ? ` · ${formatFileSize(editMaterial.file_size_bytes)}`
                  : ""}
              </p>
            )}
            <div className="dropzone">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => void handleFormFileSelect(e.target.files?.[0])}
              />
              <div className="stack gap-2 items-center">
                <Upload size={18} className="accent" />
                {fileMeta ? (
                  <p className="text-xs text-center">
                    Ready to upload: <strong>{fileMeta.name}</strong> ({formatFileSize(fileMeta.size)}
                    {fileMeta.pages ? ` · ${fileMeta.pages} pages` : ""})
                  </p>
                ) : (
                  <p className="text-xs text-center">
                    Select a valid PDF file (maximum {formatFileSize(MAX_PDF_BYTES)}).
                  </p>
                )}
                <div className="row gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 px-3 text-xs"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {fileMeta ? "Choose Different PDF" : "Choose PDF"}
                  </Button>
                  {fileMeta && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-8 px-2 text-xs"
                      onClick={() => {
                        setSelectedFile(null);
                        setFileMeta(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="row gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : editMaterial ? "Save Changes" : "Create & Save"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => {
                setEditing(false);
                setEditMaterial(null);
                setFormError("");
                setSelectedFile(null);
                setFileMeta(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <>
          {/* Cascading Filters & Search */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              className="field"
              aria-label="Filter by department"
              value={filterDept}
              onChange={(e) => {
                setFilterDept(e.target.value);
                setFilterSem("");
                setFilterSubject("");
                setFilterUnit("");
              }}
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
              onChange={(e) => {
                setFilterSem(e.target.value);
                setFilterSubject("");
                setFilterUnit("");
              }}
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
              aria-label="Filter by subject"
              value={filterSubject}
              onChange={(e) => {
                setFilterSubject(e.target.value);
                setFilterUnit("");
              }}
            >
              <option value="">All subjects</option>
              {subjectsForFilter.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.subject_code} · {s.subject_name}
                </option>
              ))}
            </select>

            <select
              className="field"
              aria-label="Filter by unit"
              value={filterUnit}
              disabled={!filterSubject || !unitsForFilter.length}
              onChange={(e) => setFilterUnit(e.target.value)}
            >
              <option value="">All units</option>
              {unitsForFilter.map((u) => (
                <option key={u.id} value={u.id}>
                  Unit {u.unit_number}: {u.unit_name}
                </option>
              ))}
            </select>

            <select
              className="field"
              aria-label="Filter by category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
            >
              <option value="">All categories</option>
              {MATERIAL_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              className="field"
              aria-label="Filter by status"
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(e.target.value as "all" | "published" | "draft")
              }
            >
              <option value="all">All statuses</option>
              <option value="published">Published only</option>
              <option value="draft">Drafts only</option>
            </select>

            <div className="relative sm:col-span-2">
              <Search size={16} className="muted absolute left-3 top-3" />
              <input
                className="field pl-9"
                placeholder="Search title, filename, subject code, or category…"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <div className="panel">
              <p role="status">Loading PDF materials from Supabase…</p>
            </div>
          ) : !filteredMaterials.length ? (
            <div className="panel">
              <p>
                No materials match your selection yet. Click <strong>Upload Material</strong> to add a PDF.
              </p>
            </div>
          ) : (
            <div className="stack gap-3">
              {filteredMaterials.map((m) => {
                const isBusy = busyId === m.id;
                const pricePaise = Number(m.download_price_paise || 0);
                return (
                  <div key={m.id} className="panel stack gap-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base inline-flex items-center gap-2">
                          <FileText size={16} className="accent shrink-0" />
                          {m.title}
                        </h3>
                        <p className="text-xs mt-1">
                          {m.subject?.department?.code || "—"} → Semester{" "}
                          {m.subject?.semester?.semester_number ?? "—"} →{" "}
                          {m.subject?.subject_code || "—"} ·{" "}
                          {CATEGORY_LABEL_MAP[m.category] || m.category}
                          {m.unit ? ` · Unit ${m.unit.unit_number}` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={"badge " + (m.published ? "badge-green" : "badge-amber")}>
                          {m.published ? "Published" : "Draft"}
                        </span>
                        <span className="badge badge-blue">
                          {!m.allow_download
                            ? "View only"
                            : pricePaise > 0
                              ? `Download ${formatRupees(pricePaise)}`
                              : "Free download"}
                        </span>
                      </div>
                    </div>

                    {m.description && <p className="text-sm">{m.description}</p>}

                    <div className="flex flex-wrap gap-4 text-xs muted">
                      <span className="inline-flex items-center gap-1">
                        <Eye size={14} /> {m.view_count ?? 0} views
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Download size={14} /> {m.download_count ?? 0} downloads
                      </span>
                      {m.file_path ? (
                        <span>
                          {m.file_name || "document.pdf"}
                          {m.page_count ? ` · ${m.page_count} pages` : ""}
                          {m.file_size_bytes ? ` · ${formatFileSize(m.file_size_bytes)}` : ""}
                        </span>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400">
                          No PDF attached yet
                        </span>
                      )}
                    </div>

                    <InlinePdfReplaceZone
                      material={m}
                      busy={isBusy}
                      onReplace={(file) => void handleInlineReplace(m, file)}
                      onError={(msg) => onToast(msg, "error")}
                    />

                    <div className="row flex-wrap gap-2">
                      {m.file_path && (
                        <>
                          <Button
                            variant="outline"
                            disabled={isBusy}
                            className="h-9 px-3 text-xs"
                            onClick={() => void handlePreview(m)}
                          >
                            <Eye size={14} /> Preview PDF
                          </Button>
                          <Button
                            variant="outline"
                            disabled={isBusy}
                            className="h-9 px-3 text-xs"
                            onClick={() => void handleDownload(m)}
                          >
                            <Download size={14} /> Download
                          </Button>
                        </>
                      )}
                      <Button
                        variant="outline"
                        disabled={isBusy}
                        className="h-9 px-3 text-xs"
                        onClick={() => void handleTogglePublish(m)}
                      >
                        {m.published ? <XCircle size={14} /> : <CheckCircle2 size={14} />}
                        {m.published ? "Unpublish" : "Publish"}
                      </Button>
                      <Button
                        disabled={isBusy}
                        className="h-9 px-3 text-xs"
                        onClick={() => openEdit(m)}
                      >
                        <Edit3 size={14} /> Edit
                      </Button>
                      <Button
                        variant="outline"
                        disabled={isBusy}
                        className="h-9 px-3 text-xs text-red-600"
                        onClick={() => setDeleteTarget(m)}
                      >
                        <Trash2 size={14} /> Delete
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {deleteTarget && (
        <ConfirmDeleteModal
          title={`Delete "${deleteTarget.title}"?`}
          message={`This will permanently remove the material record${
            deleteTarget.file_path
              ? ` and its stored PDF file (${deleteTarget.file_name || "document.pdf"})`
              : ""
          } from Supabase.`}
          busy={deleting}
          onCancel={() => !deleting && setDeleteTarget(null)}
          onConfirm={() => void confirmDelete()}
        />
      )}

      {previewMaterial && (
        <PdfPreviewModal
          material={previewMaterial}
          url={previewUrl}
          loading={previewLoading}
          error={previewError}
          onUrlRefreshed={setPreviewUrl}
          onDownload={() => void handleDownload(previewMaterial)}
          onClose={() => {
            setPreviewMaterial(null);
            setPreviewUrl("");
            setPreviewError("");
          }}
        />
      )}
    </div>
  );
}
