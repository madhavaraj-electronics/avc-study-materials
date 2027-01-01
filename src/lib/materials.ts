import { PDFDocument } from "pdf-lib";
import { supabase } from "./supabase";
import type {
  MaterialCategory,
  MaterialRow,
  UnitRow,
} from "./database.types";
import { listSubjects, type SubjectWithRelations } from "./academics";

export const MATERIALS_BUCKET = "study-materials";
export const MAX_PDF_BYTES = 4 * 1024 * 1024; // 4 MB exact limit

export const MATERIAL_CATEGORIES: { value: MaterialCategory; label: string }[] = [
  { value: "syllabus", label: "Syllabus" },
  { value: "lecture_notes", label: "Lecture Notes" },
  { value: "question_paper", label: "Question Papers" },
  { value: "important_questions", label: "Important Questions" },
  { value: "lab_manual", label: "Lab Manual" },
  { value: "other", label: "Other" },
];

export const CATEGORY_LABEL_MAP: Record<string, string> = Object.fromEntries(
  MATERIAL_CATEGORIES.map((c) => [c.value, c.label]),
);

export type MaterialWithRelations = MaterialRow & {
  subject?: SubjectWithRelations | null;
  unit?: Pick<UnitRow, "id" | "unit_number" | "unit_name"> | null;
};

export type MaterialInput = {
  subject_id: string;
  unit_id?: string | null;
  title: string;
  description?: string | null;
  category: MaterialCategory;
  allow_download: boolean;
  download_price_paise: number;
  published: boolean;
};

export type MaterialStats = {
  total: number;
  published: number;
  withPdf: number;
  totalViews: number;
  totalDownloads: number;
};

export type ValidatedPdf = {
  file: File;
  fileName: string;
  sizeBytes: number;
  pageCount: number | null;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireClient() {
  if (!supabase) {
    throw new Error("Supabase client is not configured. Check your environment variables.");
  }
  return supabase;
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[^\w.\- ()]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "document.pdf";
  return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
}

function formatMaterialError(
  error: { code?: string; message?: string; statusCode?: string | number } | null,
  action: "load" | "save" | "upload" | "delete" | "open",
): Error {
  const msg = error?.message || "";
  const code = error?.code || "";

  if (
    msg.includes("download_price_paise") ||
    msg.includes("view_count") ||
    msg.includes("download_count")
  ) {
    return new Error(
      "Database migration required: please run 0005_pdf_materials_storage.sql in Supabase SQL Editor to enable pricing and analytics columns.",
    );
  }
  if (msg.toLowerCase().includes("bucket not found")) {
    return new Error(
      "Storage bucket 'study-materials' was not found. Please run 0005_pdf_materials_storage.sql in Supabase SQL Editor to create it.",
    );
  }
  if (code === "42501" || msg.toLowerCase().includes("row-level security")) {
    return new Error("Administrator permissions are required for this materials operation.");
  }
  if (code === "23503") {
    return new Error("Selected subject or unit no longer exists. Refresh and try again.");
  }
  if (code === "23514") {
    return new Error("One or more material fields failed database validation.");
  }
  if (msg.toLowerCase().includes("payload too large") || msg.toLowerCase().includes("exceeded the maximum allowed size")) {
    return new Error("PDF file exceeds the maximum allowed size of 4 MB.");
  }
  return new Error(msg || `Unable to ${action} PDF material.`);
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Validates that a file is a real PDF within 4 MB and extracts its actual page count via pdf-lib.
 */
export async function validatePdfFile(file: File): Promise<ValidatedPdf> {
  const isPdfType = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdfType) {
    throw new Error("Only valid PDF files (.pdf) are allowed.");
  }
  if (file.size <= 0) {
    throw new Error("The selected PDF file is empty.");
  }
  if (file.size > MAX_PDF_BYTES) {
    throw new Error(
      `PDF file is too large (${formatFileSize(file.size)}). Maximum allowed size is 4 MB.`,
    );
  }

  const buffer = await file.arrayBuffer();
  const header = new Uint8Array(buffer.slice(0, 5));
  const isPdfMagic =
    header.length === 5 &&
    header[0] === 0x25 && // %
    header[1] === 0x50 && // P
    header[2] === 0x44 && // D
    header[3] === 0x46 && // F
    header[4] === 0x2d; // -

  if (!isPdfMagic) {
    throw new Error("The selected file is not a valid PDF document.");
  }

  let pageCount: number | null = null;
  try {
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    pageCount = doc.getPageCount();
  } catch {
    // Allow encrypted/unusual PDFs that still pass %PDF- header check; keep pageCount null if unreadable.
    pageCount = null;
  }

  return {
    file,
    fileName: sanitizeFileName(file.name),
    sizeBytes: file.size,
    pageCount,
  };
}

function buildStoragePath(subjectId: string): string {
  const unique =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `materials/${subjectId}/${unique}.pdf`;
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export async function listMaterials(filters?: {
  departmentId?: string;
  semesterId?: string;
  semesterNumber?: number;
  subjectId?: string;
  unitId?: string;
  unitNumber?: number;
  category?: string;
  publishedOnly?: boolean;
  search?: string;
  sort?: "latest" | "title";
}): Promise<MaterialWithRelations[]> {
  const client = requireClient();

  const [subjects, unitRes] = await Promise.all([
    listSubjects({
      departmentId: filters?.departmentId,
      semesterId: filters?.semesterId,
      semesterNumber: filters?.semesterNumber,
      subjectId: filters?.subjectId,
    }),
    client.from("units").select("id, unit_number, unit_name"),
  ]);

  if (unitRes.error) {
    throw formatMaterialError(unitRes.error, "load");
  }

  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const unitById = new Map((unitRes.data || []).map((u) => [u.id, u]));

  let query = client.from("materials").select("*");

  if (filters?.publishedOnly) {
    query = query.eq("published", true);
  }
  if (filters?.category) {
    query = query.eq("category", filters.category as MaterialCategory);
  }
  if (filters?.subjectId && UUID_RE.test(filters.subjectId)) {
    query = query.eq("subject_id", filters.subjectId);
  } else if (filters?.departmentId || filters?.semesterId || filters?.semesterNumber) {
    if (!subjects.length) return [];
    query = query.in(
      "subject_id",
      subjects.map((s) => s.id),
    );
  }
  if (filters?.unitId && UUID_RE.test(filters.unitId)) {
    query = query.eq("unit_id", filters.unitId);
  }

  query =
    filters?.sort === "title"
      ? query.order("title", { ascending: true })
      : query.order("created_at", { ascending: false });

  const { data, error } = await query;
  if (error) throw formatMaterialError(error, "load");

  let enriched: MaterialWithRelations[] = (data || []).map((m) => ({
    ...m,
    download_price_paise: m.download_price_paise ?? 0,
    view_count: m.view_count ?? 0,
    download_count: m.download_count ?? 0,
    subject: subjectById.get(m.subject_id) || null,
    unit: m.unit_id ? unitById.get(m.unit_id) || null : null,
  }));

  if (filters?.unitNumber) {
    enriched = enriched.filter(
      (m) => Number(m.unit?.unit_number) === Number(filters.unitNumber),
    );
  }

  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    enriched = enriched.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        (m.description || "").toLowerCase().includes(q) ||
        (m.file_name || "").toLowerCase().includes(q) ||
        (CATEGORY_LABEL_MAP[m.category] || m.category).toLowerCase().includes(q) ||
        (m.subject?.subject_code || "").toLowerCase().includes(q) ||
        (m.subject?.subject_name || "").toLowerCase().includes(q) ||
        (m.subject?.department?.code || "").toLowerCase().includes(q),
    );
  }

  return enriched;
}

export async function getMaterialById(id: string): Promise<MaterialWithRelations | null> {
  const client = requireClient();
  if (!UUID_RE.test(id)) return null;

  const { data, error } = await client
    .from("materials")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw formatMaterialError(error, "load");
  if (!data) return null;

  const [subjects, unitRes] = await Promise.all([
    listSubjects({ subjectId: data.subject_id }),
    data.unit_id
      ? client
          .from("units")
          .select("id, unit_number, unit_name")
          .eq("id", data.unit_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  return {
    ...data,
    download_price_paise: data.download_price_paise ?? 0,
    view_count: data.view_count ?? 0,
    download_count: data.download_count ?? 0,
    subject: subjects[0] || null,
    unit: unitRes.data || null,
  };
}

export async function getMaterialStats(): Promise<MaterialStats> {
  const client = requireClient();
  const { data, error } = await client
    .from("materials")
    .select("published, file_path, view_count, download_count");

  if (error) throw formatMaterialError(error, "load");

  let published = 0;
  let withPdf = 0;
  let totalViews = 0;
  let totalDownloads = 0;
  for (const row of data || []) {
    if (row.published) published += 1;
    if (row.file_path) withPdf += 1;
    totalViews += Number(row.view_count || 0);
    totalDownloads += Number(row.download_count || 0);
  }
  return {
    total: (data || []).length,
    published,
    withPdf,
    totalViews,
    totalDownloads,
  };
}

// ---------------------------------------------------------------------------
// Writes (Admin-enforced via Supabase RLS & Storage Policies)
// ---------------------------------------------------------------------------

function normalizeMaterialInput(input: MaterialInput) {
  const title = input.title.trim();
  const description = input.description?.trim() || null;
  const subject_id = input.subject_id.trim();
  const unit_id = input.unit_id?.trim() || null;
  const category = input.category;
  const allow_download = Boolean(input.allow_download);
  const pricePaise = Math.max(0, Math.round(Number(input.download_price_paise || 0)));
  const published = Boolean(input.published);

  if (title.length < 2 || title.length > 200) {
    throw new Error("Material title must be between 2 and 200 characters.");
  }
  if (!UUID_RE.test(subject_id)) {
    throw new Error("Please select a valid subject.");
  }
  if (unit_id && !UUID_RE.test(unit_id)) {
    throw new Error("Please select a valid unit.");
  }
  if (!Number.isFinite(pricePaise) || pricePaise < 0) {
    throw new Error("Download price must be zero or a positive amount.");
  }
  if (!CATEGORY_LABEL_MAP[category]) {
    throw new Error("Please select a valid material category.");
  }

  return {
    subject_id,
    unit_id,
    title,
    description,
    category,
    allow_download,
    download_price_paise: pricePaise,
    published,
  };
}

export async function createMaterial(
  input: MaterialInput,
  pdfFile?: File | null,
  uploadedBy?: string | null,
): Promise<MaterialRow> {
  const client = requireClient();
  const clean = normalizeMaterialInput(input);

  let uploadedPath: string | null = null;
  let validated: ValidatedPdf | null = null;

  if (pdfFile) {
    validated = await validatePdfFile(pdfFile);
    uploadedPath = buildStoragePath(clean.subject_id);

    const { error: uploadErr } = await client.storage
      .from(MATERIALS_BUCKET)
      .upload(uploadedPath, validated.file, {
        contentType: "application/pdf",
        upsert: false,
      });

    if (uploadErr) {
      throw formatMaterialError(uploadErr, "upload");
    }
  }

  const { data, error } = await client
    .from("materials")
    .insert({
      ...clean,
      file_path: uploadedPath,
      file_name: validated?.fileName || null,
      file_size_bytes: validated?.sizeBytes || null,
      page_count: validated?.pageCount ?? null,
      uploaded_by: uploadedBy || null,
    })
    .select("*")
    .single();

  if (error || !data) {
    // Roll back uploaded PDF if DB insert failed so no orphan files stay in Storage.
    if (uploadedPath) {
      await client.storage.from(MATERIALS_BUCKET).remove([uploadedPath]).catch(() => {});
    }
    throw formatMaterialError(error, "save");
  }

  return data;
}

export async function updateMaterial(
  id: string,
  input: MaterialInput,
): Promise<MaterialRow> {
  const client = requireClient();
  if (!UUID_RE.test(id)) throw new Error("Invalid material ID.");
  const clean = normalizeMaterialInput(input);

  const { data, error } = await client
    .from("materials")
    .update(clean)
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw formatMaterialError(error, "save");
  if (!data) {
    throw new Error("Administrator permissions are required to update materials.");
  }
  return data;
}

/**
 * Replaces an existing material's PDF safely without creating a duplicate record
 * and preserving the old file if either the upload or DB update fails.
 */
export async function replaceMaterialPdf(
  material: Pick<MaterialRow, "id" | "subject_id" | "file_path">,
  pdfFile: File,
): Promise<MaterialRow> {
  const client = requireClient();
  const validated = await validatePdfFile(pdfFile);
  const oldPath = material.file_path;
  const newPath = buildStoragePath(material.subject_id);

  // 1. Upload to a brand-new unique path so the existing PDF is never overwritten in place.
  const { error: uploadErr } = await client.storage
    .from(MATERIALS_BUCKET)
    .upload(newPath, validated.file, {
      contentType: "application/pdf",
      upsert: false,
    });

  if (uploadErr) {
    throw formatMaterialError(uploadErr, "upload");
  }

  // 2. Atomically point the existing material row to the new PDF metadata.
  const { data, error: dbErr } = await client
    .from("materials")
    .update({
      file_path: newPath,
      file_name: validated.fileName,
      file_size_bytes: validated.sizeBytes,
      page_count: validated.pageCount,
    })
    .eq("id", material.id)
    .select("*")
    .single();

  if (dbErr || !data) {
    // 3. Roll back ONLY the newly uploaded file so the existing file remains preserved.
    await client.storage.from(MATERIALS_BUCKET).remove([newPath]).catch(() => {});
    throw formatMaterialError(dbErr, "save");
  }

  // 4. Only after DB update succeeds, remove the superseded PDF file.
  if (oldPath && oldPath !== newPath) {
    await client.storage.from(MATERIALS_BUCKET).remove([oldPath]).catch(() => {});
  }

  return data;
}

export async function setMaterialPublished(
  id: string,
  published: boolean,
): Promise<MaterialRow> {
  const client = requireClient();
  const { data, error } = await client
    .from("materials")
    .update({ published })
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw formatMaterialError(error, "save");
  if (!data) {
    throw new Error("Administrator permissions are required to publish or unpublish materials.");
  }
  return data;
}

export async function deleteMaterial(
  material: Pick<MaterialRow, "id" | "file_path">,
): Promise<void> {
  const client = requireClient();
  const { data, error } = await client
    .from("materials")
    .delete()
    .eq("id", material.id)
    .select("id, file_path");

  if (error) throw formatMaterialError(error, "delete");
  if (!data || data.length === 0) {
    throw new Error(
      "Material could not be deleted (it may already be removed or require administrator access).",
    );
  }

  const storedPath = data[0].file_path || material.file_path;
  if (storedPath) {
    await client.storage.from(MATERIALS_BUCKET).remove([storedPath]).catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// Signed URLs & Analytics Counters
// ---------------------------------------------------------------------------

export async function createSignedPdfUrl(
  filePath: string,
  options?: { download?: string | boolean; expiresIn?: number },
): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.storage
    .from(MATERIALS_BUCKET)
    .createSignedUrl(filePath, options?.expiresIn ?? 600, {
      download: options?.download,
    });

  if (error || !data?.signedUrl) {
    throw formatMaterialError(error, "open");
  }
  return data.signedUrl;
}

function hasPdfMagicHeader(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 5));
  return (
    bytes.length === 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

/**
 * Retrieves PDF bytes securely from the private 'study-materials' bucket.
 * Tries the current signed URL first; if expired or rejected, automatically
 * refreshes the signed URL once and falls back to an authenticated Storage download.
 */
export async function fetchPdfBytes(options: {
  filePath?: string | null;
  signedUrl?: string | null;
  signal?: AbortSignal;
  onUrlRefreshed?: (url: string) => void;
}): Promise<{ data: Uint8Array; url: string }> {
  const { filePath, signal, onUrlRefreshed } = options;
  let activeUrl = options.signedUrl || "";

  async function tryFetchUrl(url: string): Promise<ArrayBuffer> {
    const res = await fetch(url, {
      method: "GET",
      credentials: "omit",
      cache: "no-store",
      signal,
    });
    if (!res.ok) {
      const err = new Error(`PDF request failed (HTTP ${res.status}).`) as Error & {
        status?: number;
      };
      err.status = res.status;
      throw err;
    }
    const buf = await res.arrayBuffer();
    if (!hasPdfMagicHeader(buf)) {
      throw new Error("The server returned an invalid PDF response.");
    }
    return buf;
  }

  // 1. Try existing signed URL when available.
  if (activeUrl) {
    try {
      const buf = await tryFetchUrl(activeUrl);
      return { data: new Uint8Array(buf), url: activeUrl };
    } catch (err) {
      if ((err as DOMException)?.name === "AbortError") throw err;
      if (!filePath) throw err;
    }
  }

  // 2. Refresh signed URL once (handles missing or expired URLs seamlessly).
  if (filePath) {
    try {
      const refreshedUrl = await createSignedPdfUrl(filePath, { expiresIn: 900 });
      activeUrl = refreshedUrl;
      onUrlRefreshed?.(refreshedUrl);
      const buf = await tryFetchUrl(refreshedUrl);
      return { data: new Uint8Array(buf), url: refreshedUrl };
    } catch (err) {
      if ((err as DOMException)?.name === "AbortError") throw err;
    }

    // 3. Final fallback: authenticated Supabase Storage download using current session.
    const client = requireClient();
    const { data: blob, error } = await client.storage
      .from(MATERIALS_BUCKET)
      .download(filePath);
    if (error || !blob) {
      throw new Error(
        error?.message?.toLowerCase().includes("not found")
          ? "Unable to access this PDF. Please sign in with an approved student account and try again."
          : formatMaterialError(error, "open").message,
      );
    }
    const buf = await blob.arrayBuffer();
    if (!hasPdfMagicHeader(buf)) {
      throw new Error("The downloaded file is not a valid PDF document.");
    }
    return { data: new Uint8Array(buf), url: activeUrl };
  }

  throw new Error("No PDF file source is available for this material.");
}

export async function recordMaterialView(materialId: string): Promise<void> {
  if (!supabase || !UUID_RE.test(materialId)) return;
  await supabase.rpc("increment_material_view", { p_material_id: materialId }).then(
    () => {},
    () => {},
  );
}

export async function recordMaterialDownload(materialId: string): Promise<void> {
  if (!supabase || !UUID_RE.test(materialId)) return;
  await supabase.rpc("increment_material_download", { p_material_id: materialId }).then(
    () => {},
    () => {},
  );
}
