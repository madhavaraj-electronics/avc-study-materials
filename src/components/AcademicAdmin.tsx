import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Calendar,
  ChevronRight,
  Edit3,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { Link } from "./Link";
import { Button } from "./ui/button";
import type { DepartmentRow, SemesterRow } from "../lib/database.types";
import {
  deleteDepartment,
  deleteSemester,
  deleteSubject,
  deleteUnit,
  listDepartments,
  listSemesters,
  listSubjects,
  listUnits,
  saveDepartment,
  saveSemester,
  saveSubject,
  saveUnit,
  type SubjectWithRelations,
  type UnitWithRelations,
} from "../lib/academics";

type AcademicTab = "departments" | "semesters" | "subjects" | "units";

function ConfirmModal({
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
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="academic-confirm-title">
      <div className="modal-card stack">
        <div className="row gap-2">
          <AlertTriangle className="text-red-500 shrink-0" size={22} />
          <h3 id="academic-confirm-title">{title}</h3>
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
            {busy ? "Deleting…" : "Delete"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AcademicAdmin({
  section,
  activeTable,
  onCatalogChange,
  onToast,
}: {
  section: "departments" | "subjects";
  activeTable: string;
  onCatalogChange?: () => void;
  onToast: (msg: string, tone: "success" | "error") => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);

  const tab: AcademicTab =
    section === "departments"
      ? activeTable === "semesters"
        ? "semesters"
        : "departments"
      : activeTable === "units"
        ? "units"
        : "subjects";

  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [semesters, setSemesters] = useState<SemesterRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectWithRelations[]>([]);
  const [units, setUnits] = useState<UnitWithRelations[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Filters (cascading Department → Semester → Subject)
  const [filterDept, setFilterDept] = useState(params.get("department") || "");
  const [filterSem, setFilterSem] = useState(params.get("semester") || "");
  const [filterSubject, setFilterSubject] = useState(params.get("subject") || "");
  const [searchText, setSearchText] = useState(params.get("q") || "");

  // Editor states
  const [editing, setEditing] = useState<boolean>(false);
  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState("");

  // Department form
  const [deptForm, setDeptForm] = useState({ code: "", name: "", description: "" });
  // Semester form
  const [semForm, setSemForm] = useState({ semester_number: "" });
  // Subject form
  const [subjForm, setSubjForm] = useState({
    department_id: "",
    semester_id: "",
    subject_code: "",
    subject_name: "",
    regulation: "R2021",
    description: "",
  });
  // Unit form (cascading Department → Semester → Subject)
  const [unitForm, setUnitForm] = useState({
    department_id: "",
    semester_id: "",
    subject_id: "",
    unit_number: "",
    unit_name: "",
    description: "",
  });

  // Delete confirmation modal state
  const [confirmTarget, setConfirmTarget] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Sync URL filters when navigating directly (e.g., from a subject's "Manage Units" link)
  useEffect(() => {
    const urlDept = params.get("department");
    const urlSem = params.get("semester");
    const urlSubj = params.get("subject");
    if (urlDept !== null) setFilterDept(urlDept);
    if (urlSem !== null) setFilterSem(urlSem);
    if (urlSubj !== null) setFilterSubject(urlSubj);
  }, [params]);

  // Close editor when switching tabs
  useEffect(() => {
    setEditing(false);
    setEditId(undefined);
    setFormError("");
  }, [tab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [deptRows, semRows, subjRows, unitRows] = await Promise.all([
        listDepartments(),
        listSemesters(),
        listSubjects(),
        listUnits(),
      ]);
      setDepartments(deptRows);
      setSemesters(semRows);
      setSubjects(subjRows);
      setUnits(unitRows);
    } catch (e) {
      setLoadError((e as Error).message || "Unable to load academic records from Supabase.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Cascading filter options for Units view
  const subjectsForFilter = useMemo(() => {
    return subjects.filter((s) => {
      if (filterDept && s.department_id !== filterDept) return false;
      if (filterSem && s.semester_id !== filterSem) return false;
      return true;
    });
  }, [subjects, filterDept, filterSem]);

  // Cascading dropdown options inside Unit form
  const subjectsForUnitForm = useMemo(() => {
    return subjects.filter((s) => {
      if (unitForm.department_id && s.department_id !== unitForm.department_id) return false;
      if (unitForm.semester_id && s.semester_id !== unitForm.semester_id) return false;
      return true;
    });
  }, [subjects, unitForm.department_id, unitForm.semester_id]);

  // Filtered rows for display
  const filteredDepartments = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter(
      (d) =>
        d.code.toLowerCase().includes(q) ||
        d.name.toLowerCase().includes(q) ||
        (d.description || "").toLowerCase().includes(q),
    );
  }, [departments, searchText]);

  const filteredSemesters = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return semesters;
    return semesters.filter(
      (s) =>
        `semester ${s.semester_number}`.includes(q) ||
        String(s.semester_number) === q,
    );
  }, [semesters, searchText]);

  const filteredSubjects = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return subjects.filter((s) => {
      if (filterDept && s.department_id !== filterDept) return false;
      if (filterSem && s.semester_id !== filterSem) return false;
      if (!q) return true;
      return (
        s.subject_code.toLowerCase().includes(q) ||
        s.subject_name.toLowerCase().includes(q) ||
        s.regulation.toLowerCase().includes(q) ||
        (s.description || "").toLowerCase().includes(q) ||
        (s.department?.code || "").toLowerCase().includes(q)
      );
    });
  }, [subjects, filterDept, filterSem, searchText]);

  const filteredUnits = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return units.filter((u) => {
      if (filterDept && u.subject?.department_id !== filterDept) return false;
      if (filterSem && u.subject?.semester_id !== filterSem) return false;
      if (filterSubject && u.subject_id !== filterSubject) return false;
      if (!q) return true;
      return (
        u.unit_name.toLowerCase().includes(q) ||
        `unit ${u.unit_number}`.includes(q) ||
        (u.description || "").toLowerCase().includes(q) ||
        (u.subject?.subject_code || "").toLowerCase().includes(q) ||
        (u.subject?.subject_name || "").toLowerCase().includes(q)
      );
    });
  }, [units, filterDept, filterSem, filterSubject, searchText]);

  // Helper counts for Department and Semester rows
  const subjectCountByDept = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of subjects) {
      map.set(s.department_id, (map.get(s.department_id) || 0) + 1);
    }
    return map;
  }, [subjects]);

  const subjectCountBySem = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of subjects) {
      map.set(s.semester_id, (map.get(s.semester_id) || 0) + 1);
    }
    return map;
  }, [subjects]);

  // Open Create Form
  function openCreate() {
    setFormError("");
    setEditId(undefined);
    if (tab === "departments") {
      setDeptForm({ code: "", name: "", description: "" });
    } else if (tab === "semesters") {
      const used = new Set(semesters.map((s) => s.semester_number));
      const next = [1, 2, 3, 4, 5, 6, 7, 8].find((n) => !used.has(n));
      setSemForm({ semester_number: next ? String(next) : "" });
    } else if (tab === "subjects") {
      setSubjForm({
        department_id: filterDept || departments[0]?.id || "",
        semester_id: filterSem || semesters[0]?.id || "",
        subject_code: "",
        subject_name: "",
        regulation: "R2021",
        description: "",
      });
    } else {
      const preDept = filterDept || "";
      const preSem = filterSem || "";
      const preSubj = filterSubject || "";
      const matched = preSubj ? subjects.find((s) => s.id === preSubj) : undefined;
      setUnitForm({
        department_id: matched?.department_id || preDept,
        semester_id: matched?.semester_id || preSem,
        subject_id: matched?.id || "",
        unit_number: "",
        unit_name: "",
        description: "",
      });
    }
    setEditing(true);
    window.scrollTo(0, 0);
  }

  // Open Edit Form
  function openEditDepartment(d: DepartmentRow) {
    setFormError("");
    setEditId(d.id);
    setDeptForm({ code: d.code, name: d.name, description: d.description || "" });
    setEditing(true);
    window.scrollTo(0, 0);
  }

  function openEditSemester(s: SemesterRow) {
    setFormError("");
    setEditId(s.id);
    setSemForm({ semester_number: String(s.semester_number) });
    setEditing(true);
    window.scrollTo(0, 0);
  }

  function openEditSubject(s: SubjectWithRelations) {
    setFormError("");
    setEditId(s.id);
    setSubjForm({
      department_id: s.department_id,
      semester_id: s.semester_id,
      subject_code: s.subject_code,
      subject_name: s.subject_name,
      regulation: s.regulation,
      description: s.description || "",
    });
    setEditing(true);
    window.scrollTo(0, 0);
  }

  function openEditUnit(u: UnitWithRelations) {
    setFormError("");
    setEditId(u.id);
    setUnitForm({
      department_id: u.subject?.department_id || "",
      semester_id: u.subject?.semester_id || "",
      subject_id: u.subject_id,
      unit_number: String(u.unit_number),
      unit_name: u.unit_name,
      description: u.description || "",
    });
    setEditing(true);
    window.scrollTo(0, 0);
  }

  // Save handler
  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFormError("");
    try {
      if (tab === "departments") {
        await saveDepartment(deptForm, editId);
        onToast(editId ? "Department updated in Supabase." : "Department created in Supabase.", "success");
        onCatalogChange?.();
      } else if (tab === "semesters") {
        await saveSemester({ semester_number: Number(semForm.semester_number) }, editId);
        onToast(editId ? "Semester updated in Supabase." : "Semester created in Supabase.", "success");
        onCatalogChange?.();
      } else if (tab === "subjects") {
        await saveSubject(subjForm, editId);
        onToast(editId ? "Subject updated in Supabase." : "Subject created in Supabase.", "success");
      } else {
        await saveUnit(
          {
            subject_id: unitForm.subject_id,
            unit_number: Number(unitForm.unit_number),
            unit_name: unitForm.unit_name,
            description: unitForm.description,
          },
          editId,
        );
        onToast(editId ? "Unit updated in Supabase." : "Unit created in Supabase.", "success");
      }
      setEditing(false);
      setEditId(undefined);
      await loadAll();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Confirmed delete execution
  async function executeDelete() {
    if (!confirmTarget || deleting) return;
    setDeleting(true);
    try {
      await confirmTarget.onConfirm();
      setConfirmTarget(null);
      await loadAll();
    } catch (err) {
      onToast((err as Error).message, "error");
      setConfirmTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const tabs =
    section === "departments"
      ? [
          { label: "Departments", key: "departments", href: "/admin/departments" },
          { label: "Semesters", key: "semesters", href: "/admin/departments?tab=semesters" },
        ]
      : [
          { label: "Subjects", key: "subjects", href: "/admin/subjects" },
          { label: "Units", key: "units", href: "/admin/subjects?tab=units" },
        ];

  const addLabel =
    tab === "departments"
      ? "Add Department"
      : tab === "semesters"
        ? "Add Semester"
        : tab === "subjects"
          ? "Add Subject"
          : "Add Unit";

  const heading =
    section === "departments" ? "Departments & Terms" : "Subjects & Units";

  const subtitle =
    tab === "departments"
      ? "Manage engineering departments stored in Supabase."
      : tab === "semesters"
        ? "Manage academic semesters (1–8) stored in Supabase."
        : tab === "subjects"
          ? "Assign subjects to Department → Semester in Supabase."
          : "Organize syllabus units under Department → Semester → Subject.";

  return (
    <div className="stack">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2>{heading}</h2>
          <p className="text-sm">{subtitle}</p>
        </div>
        <div className="row flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => void loadAll()}
          >
            <RefreshCw size={15} /> Refresh
          </Button>
          {!editing && (
            <Button
              type="button"
              onClick={openCreate}
              disabled={
                (tab === "subjects" && (!departments.length || !semesters.length)) ||
                (tab === "units" && !subjects.length)
              }
            >
              <Plus size={16} /> {addLabel}
            </Button>
          )}
        </div>
      </div>

      <div className="tab-row">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            className={"tab-btn " + (tab === t.key ? "active" : "")}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {/* Prerequisite notices */}
      {!loading && tab === "subjects" && (!departments.length || !semesters.length) && (
        <div className="panel text-sm">
          Create at least one <strong>Department</strong> and one <strong>Semester</strong> under{" "}
          <Link href="/admin/departments" className="accent font-semibold">
            Departments & Terms
          </Link>{" "}
          before adding subjects.
        </div>
      )}
      {!loading && tab === "units" && !subjects.length && (
        <div className="panel text-sm">
          Create at least one <strong>Subject</strong> under the{" "}
          <Link href="/admin/subjects" className="accent font-semibold">
            Subjects
          </Link>{" "}
          tab before adding units.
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

      {/* Create / Edit Form */}
      {editing ? (
        <form className="stack panel max-w-xl" onSubmit={handleSave}>
          <h3>
            {editId ? "Edit" : "New"}{" "}
            {tab === "departments"
              ? "Department"
              : tab === "semesters"
                ? "Semester"
                : tab === "subjects"
                  ? "Subject"
                  : "Unit"}
          </h3>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
            >
              {formError}
            </div>
          )}

          {tab === "departments" && (
            <>
              <label>
                <span>Department Code</span>
                <input
                  className="field"
                  required
                  minLength={2}
                  maxLength={20}
                  placeholder="e.g. ECE, CSE, AI & DS"
                  value={deptForm.code}
                  onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value.toUpperCase() })}
                />
              </label>
              <label>
                <span>Department Name</span>
                <input
                  className="field"
                  required
                  minLength={2}
                  maxLength={120}
                  placeholder="e.g. Electronics & Communication Engineering"
                  value={deptForm.name}
                  onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                />
              </label>
              <label>
                <span>Description <small className="font-normal muted">(optional)</small></span>
                <textarea
                  className="field"
                  rows={3}
                  placeholder="Short description of this department"
                  value={deptForm.description}
                  onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
                />
              </label>
            </>
          )}

          {tab === "semesters" && (
            <label>
              <span>Semester Number (1–8)</span>
              <input
                className="field"
                type="number"
                required
                min={1}
                max={8}
                step={1}
                placeholder="Enter 1 to 8"
                value={semForm.semester_number}
                onChange={(e) => setSemForm({ semester_number: e.target.value })}
              />
            </label>
          )}

          {tab === "subjects" && (
            <>
              <label>
                <span>Department</span>
                <select
                  className="field"
                  required
                  value={subjForm.department_id}
                  onChange={(e) => setSubjForm({ ...subjForm, department_id: e.target.value })}
                >
                  <option value="">Select department…</option>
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
                  required
                  value={subjForm.semester_id}
                  onChange={(e) => setSubjForm({ ...subjForm, semester_id: e.target.value })}
                >
                  <option value="">Select semester…</option>
                  {semesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      Semester {s.semester_number}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid sm:grid-cols-2 gap-3">
                <label>
                  <span>Subject Code</span>
                  <input
                    className="field"
                    required
                    minLength={2}
                    maxLength={24}
                    placeholder="e.g. EC3351"
                    value={subjForm.subject_code}
                    onChange={(e) =>
                      setSubjForm({ ...subjForm, subject_code: e.target.value.toUpperCase() })
                    }
                  />
                </label>
                <label>
                  <span>Regulation</span>
                  <input
                    className="field"
                    required
                    maxLength={20}
                    placeholder="e.g. R2021"
                    value={subjForm.regulation}
                    onChange={(e) =>
                      setSubjForm({ ...subjForm, regulation: e.target.value.toUpperCase() })
                    }
                  />
                </label>
              </div>
              <label>
                <span>Subject Name</span>
                <input
                  className="field"
                  required
                  minLength={2}
                  maxLength={160}
                  placeholder="e.g. Control Systems"
                  value={subjForm.subject_name}
                  onChange={(e) => setSubjForm({ ...subjForm, subject_name: e.target.value })}
                />
              </label>
              <label>
                <span>Description <small className="font-normal muted">(optional)</small></span>
                <textarea
                  className="field"
                  rows={3}
                  placeholder="Overview of syllabus topics"
                  value={subjForm.description}
                  onChange={(e) => setSubjForm({ ...subjForm, description: e.target.value })}
                />
              </label>
            </>
          )}

          {tab === "units" && (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <label>
                  <span>Department</span>
                  <select
                    className="field"
                    value={unitForm.department_id}
                    onChange={(e) =>
                      setUnitForm({
                        ...unitForm,
                        department_id: e.target.value,
                        semester_id: "",
                        subject_id: "",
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
                    value={unitForm.semester_id}
                    onChange={(e) =>
                      setUnitForm({
                        ...unitForm,
                        semester_id: e.target.value,
                        subject_id: "",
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
              <label>
                <span>Subject</span>
                <select
                  className="field"
                  required
                  value={unitForm.subject_id}
                  onChange={(e) => setUnitForm({ ...unitForm, subject_id: e.target.value })}
                >
                  <option value="">
                    {subjectsForUnitForm.length ? "Select subject…" : "No subjects match selected filters"}
                  </option>
                  {subjectsForUnitForm.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.subject_code} · {s.subject_name} ({s.department?.code || "—"} · Sem {s.semester?.semester_number || "—"})
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid sm:grid-cols-3 gap-3">
                <label>
                  <span>Unit Number (1–10)</span>
                  <input
                    className="field"
                    type="number"
                    required
                    min={1}
                    max={10}
                    step={1}
                    placeholder="e.g. 1"
                    value={unitForm.unit_number}
                    onChange={(e) => setUnitForm({ ...unitForm, unit_number: e.target.value })}
                  />
                </label>
                <label className="sm:col-span-2">
                  <span>Unit Title</span>
                  <input
                    className="field"
                    required
                    minLength={2}
                    maxLength={160}
                    placeholder="e.g. Systems and Representation"
                    value={unitForm.unit_name}
                    onChange={(e) => setUnitForm({ ...unitForm, unit_name: e.target.value })}
                  />
                </label>
              </div>
              <label>
                <span>Description <small className="font-normal muted">(optional)</small></span>
                <textarea
                  className="field"
                  rows={3}
                  placeholder="Key topics covered in this unit"
                  value={unitForm.description}
                  onChange={(e) => setUnitForm({ ...unitForm, description: e.target.value })}
                />
              </label>
            </>
          )}

          <div className="row gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : editId ? "Save Changes" : "Create"}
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
      ) : (
        <>
          {/* Cascading Filters & Search Bar */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(tab === "subjects" || tab === "units") && (
              <>
                <select
                  className="field"
                  aria-label="Filter by department"
                  value={filterDept}
                  onChange={(e) => {
                    setFilterDept(e.target.value);
                    setFilterSem("");
                    setFilterSubject("");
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
                  }}
                >
                  <option value="">All semesters</option>
                  {semesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      Semester {s.semester_number}
                    </option>
                  ))}
                </select>
              </>
            )}

            {tab === "units" && (
              <select
                className="field"
                aria-label="Filter by subject"
                value={filterSubject}
                onChange={(e) => setFilterSubject(e.target.value)}
              >
                <option value="">All subjects</option>
                {subjectsForFilter.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.subject_code} · {s.subject_name}
                  </option>
                ))}
              </select>
            )}

            <div className="relative">
              <Search size={16} className="muted absolute left-3 top-3" />
              <input
                className="field pl-9"
                placeholder={`Search ${tab}…`}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </div>
          </div>

          {loading ? (
            <div className="panel">
              <p role="status">Loading {tab} from Supabase…</p>
            </div>
          ) : tab === "departments" ? (
            !filteredDepartments.length ? (
              <div className="panel">
                <p>No departments found.</p>
              </div>
            ) : (
              <div className="stack gap-3">
                {filteredDepartments.map((d) => {
                  const subjCount = subjectCountByDept.get(d.id) || 0;
                  return (
                    <div key={d.id} className="panel stack gap-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base inline-flex items-center gap-2">
                            <Building2 size={16} className="accent" />
                            {d.code} · {d.name}
                          </h3>
                          {d.description && <p className="text-sm mt-1">{d.description}</p>}
                        </div>
                        <span className="badge badge-blue">
                          {subjCount} {subjCount === 1 ? "subject" : "subjects"}
                        </span>
                      </div>
                      <div className="row flex-wrap gap-2">
                        <Button
                          className="h-9 px-3 text-xs"
                          onClick={() => openEditDepartment(d)}
                        >
                          <Edit3 size={14} /> Edit
                        </Button>
                        <Button
                          variant="outline"
                          className="h-9 px-3 text-xs"
                          onClick={() => navigate(`/admin/subjects?department=${d.id}`)}
                        >
                          View Subjects <ChevronRight size={14} />
                        </Button>
                        <Button
                          variant="outline"
                          className="h-9 px-3 text-xs text-red-600"
                          onClick={() =>
                            setConfirmTarget({
                              title: `Delete department ${d.code}?`,
                              message:
                                subjCount > 0
                                  ? `${d.code} currently has ${subjCount} subject(s) assigned. Supabase will block deletion until those subjects are removed or reassigned.`
                                  : `Permanently delete "${d.code} — ${d.name}" from Supabase?`,
                              onConfirm: async () => {
                                await deleteDepartment(d.id);
                                onToast(`Deleted department ${d.code}.`, "success");
                                onCatalogChange?.();
                              },
                            })
                          }
                        >
                          <Trash2 size={14} /> Delete
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : tab === "semesters" ? (
            !filteredSemesters.length ? (
              <div className="panel">
                <p>No semesters found.</p>
              </div>
            ) : (
              <div className="stack gap-3">
                {filteredSemesters.map((s) => {
                  const subjCount = subjectCountBySem.get(s.id) || 0;
                  return (
                    <div key={s.id} className="panel stack gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-base inline-flex items-center gap-2">
                          <Calendar size={16} className="accent" />
                          Semester {s.semester_number}
                        </h3>
                        <span className="badge badge-blue">
                          {subjCount} {subjCount === 1 ? "subject" : "subjects"}
                        </span>
                      </div>
                      <div className="row flex-wrap gap-2">
                        <Button
                          className="h-9 px-3 text-xs"
                          onClick={() => openEditSemester(s)}
                        >
                          <Edit3 size={14} /> Edit
                        </Button>
                        <Button
                          variant="outline"
                          className="h-9 px-3 text-xs"
                          onClick={() => navigate(`/admin/subjects?semester=${s.id}`)}
                        >
                          View Subjects <ChevronRight size={14} />
                        </Button>
                        <Button
                          variant="outline"
                          className="h-9 px-3 text-xs text-red-600"
                          onClick={() =>
                            setConfirmTarget({
                              title: `Delete Semester ${s.semester_number}?`,
                              message:
                                subjCount > 0
                                  ? `Semester ${s.semester_number} currently has ${subjCount} subject(s) assigned. Remove or reassign those subjects first.`
                                  : `Permanently delete Semester ${s.semester_number} from Supabase?`,
                              onConfirm: async () => {
                                await deleteSemester(s.id);
                                onToast(`Deleted Semester ${s.semester_number}.`, "success");
                                onCatalogChange?.();
                              },
                            })
                          }
                        >
                          <Trash2 size={14} /> Delete
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : tab === "subjects" ? (
            !filteredSubjects.length ? (
              <div className="panel">
                <p>No subjects match your selection yet. Click <strong>Add Subject</strong> to create one.</p>
              </div>
            ) : (
              <div className="stack gap-3">
                {filteredSubjects.map((s) => (
                  <div key={s.id} className="panel stack gap-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base inline-flex items-center gap-2">
                          <BookOpen size={16} className="accent" />
                          {s.subject_code} · {s.subject_name}
                        </h3>
                        <p className="text-xs mt-1">
                          {s.department?.code || "—"} → Semester {s.semester?.semester_number ?? "—"} → {s.regulation}
                        </p>
                        {s.description && <p className="text-sm mt-1">{s.description}</p>}
                      </div>
                      <span className="badge badge-green">
                        {s.unit_count ?? 0} {s.unit_count === 1 ? "unit" : "units"}
                      </span>
                    </div>
                    <div className="row flex-wrap gap-2">
                      <Button
                        className="h-9 px-3 text-xs"
                        onClick={() => openEditSubject(s)}
                      >
                        <Edit3 size={14} /> Edit
                      </Button>
                      <Button
                        variant="outline"
                        className="h-9 px-3 text-xs"
                        onClick={() =>
                          navigate(
                            `/admin/subjects?tab=units&department=${s.department_id}&semester=${s.semester_id}&subject=${s.id}`,
                          )
                        }
                      >
                        <Layers size={14} /> Manage Units
                      </Button>
                      <Button
                        variant="outline"
                        className="h-9 px-3 text-xs text-red-600"
                        onClick={() =>
                          setConfirmTarget({
                            title: `Delete subject ${s.subject_code}?`,
                            message: `Permanently delete "${s.subject_code} · ${s.subject_name}"? Any units and materials linked to this subject will also be deleted.`,
                            onConfirm: async () => {
                              await deleteSubject(s.id);
                              onToast(`Deleted subject ${s.subject_code}.`, "success");
                            },
                          })
                        }
                      >
                        <Trash2 size={14} /> Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : !filteredUnits.length ? (
            <div className="panel">
              <p>No units match your selection yet. Click <strong>Add Unit</strong> to create one.</p>
            </div>
          ) : (
            <div className="stack gap-3">
              {filteredUnits.map((u) => (
                <div key={u.id} className="panel stack gap-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base inline-flex items-center gap-2">
                        <Layers size={16} className="accent" />
                        Unit {u.unit_number}: {u.unit_name}
                      </h3>
                      <p className="text-xs mt-1">
                        {u.subject?.department?.code || "—"} → Semester{" "}
                        {u.subject?.semester?.semester_number ?? "—"} →{" "}
                        {u.subject?.subject_code || "—"} · {u.subject?.subject_name || "—"}
                      </p>
                      {u.description && <p className="text-sm mt-1">{u.description}</p>}
                    </div>
                    <span className="badge badge-blue">Unit {u.unit_number}</span>
                  </div>
                  <div className="row flex-wrap gap-2">
                    <Button
                      className="h-9 px-3 text-xs"
                      onClick={() => openEditUnit(u)}
                    >
                      <Edit3 size={14} /> Edit
                    </Button>
                    <Button
                      variant="outline"
                      className="h-9 px-3 text-xs text-red-600"
                      onClick={() =>
                        setConfirmTarget({
                          title: `Delete Unit ${u.unit_number}?`,
                          message: `Permanently delete "Unit ${u.unit_number}: ${u.unit_name}" from ${u.subject?.subject_code || "this subject"}?`,
                          onConfirm: async () => {
                            await deleteUnit(u.id);
                            onToast(`Deleted Unit ${u.unit_number}.`, "success");
                          },
                        })
                      }
                    >
                      <Trash2 size={14} /> Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {confirmTarget && (
        <ConfirmModal
          title={confirmTarget.title}
          message={confirmTarget.message}
          busy={deleting}
          onCancel={() => !deleting && setConfirmTarget(null)}
          onConfirm={() => void executeDelete()}
        />
      )}
    </div>
  );
}
