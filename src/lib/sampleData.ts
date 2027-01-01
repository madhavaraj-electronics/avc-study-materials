import { initial, semesters } from "./catalog";

export type SampleRow = Record<string, any>;

export const sampleDepartments: SampleRow[] = initial.map((d) => ({
  ...d,
  active: true,
  created_at: "2026-07-01T09:00:00.000Z",
}));

export const sampleSemesters: SampleRow[] = semesters.map((id) => ({
  id,
  name: `Semester ${id}`,
  active: true,
  created_at: "2026-07-01T09:00:00.000Z",
}));

export const sampleRegulations: SampleRow[] = [
  { id: "r2021", code: "R2021", name: "Anna University Regulation 2021", active: true, created_at: "2026-07-01T09:00:00.000Z" },
  { id: "r2025", code: "R2025", name: "Anna University Regulation 2025 (Draft)", active: true, created_at: "2026-07-10T09:00:00.000Z" },
];

export const sampleCategories: SampleRow[] = [
  { id: "cat-notes", name: "Lecture Notes", created_at: "2026-07-01T09:00:00.000Z" },
  { id: "cat-syllabus", name: "Syllabus", created_at: "2026-07-01T09:00:00.000Z" },
  { id: "cat-qp", name: "Question Papers", created_at: "2026-07-01T09:00:00.000Z" },
  { id: "cat-imp", name: "Important Questions", created_at: "2026-07-01T09:00:00.000Z" },
  { id: "cat-lab", name: "Lab Manual", created_at: "2026-07-01T09:00:00.000Z" },
];

export const sampleSubjects: SampleRow[] = [
  // Common Sem 1 & 2
  {
    id: "subj-ma3151",
    code: "MA3151",
    name: "Matrices and Calculus",
    regulation: "R2021",
    description: "Core engineering mathematics covering matrices, differential calculus, functions of several variables, and multiple integrals.",
    units: 5,
    created_at: "2026-07-02T09:00:00.000Z",
  },
  {
    id: "subj-ph3151",
    code: "PH3151",
    name: "Engineering Physics",
    regulation: "R2021",
    description: "Mechanics, electromagnetic waves, oscillations, optics, lasers, and quantum mechanics fundamentals.",
    units: 5,
    created_at: "2026-07-02T09:10:00.000Z",
  },
  {
    id: "subj-ge3151",
    code: "GE3151",
    name: "Problem Solving and Python Programming",
    regulation: "R2021",
    description: "Algorithmic problem solving, Python expressions, control flow, functions, lists, tuples, dictionaries, and file handling.",
    units: 5,
    created_at: "2026-07-02T09:20:00.000Z",
  },
  {
    id: "subj-ma3251",
    code: "MA3251",
    name: "Statistics and Numerical Methods",
    regulation: "R2021",
    description: "Hypothesis testing, design of experiments, numerical solution of equations, interpolation, and numerical integration.",
    units: 5,
    created_at: "2026-07-02T09:30:00.000Z",
  },
  // ECE
  {
    id: "subj-ec3354",
    code: "EC3354",
    name: "Signals and Systems",
    regulation: "R2021",
    description: "Continuous-time and discrete-time signals, LTI systems, Fourier series, Fourier transform, Laplace and Z-transforms.",
    units: 5,
    created_at: "2026-07-03T09:00:00.000Z",
  },
  {
    id: "subj-ec3353",
    code: "EC3353",
    name: "Electronic Devices and Circuits",
    regulation: "R2021",
    description: "PN junction diodes, BJT and MOSFET biasing, small-signal analysis, amplifiers, oscillators, and power supplies.",
    units: 5,
    created_at: "2026-07-03T09:15:00.000Z",
  },
  {
    id: "subj-ec3492",
    code: "EC3492",
    name: "Digital Signal Processing",
    regulation: "R2021",
    description: "DFT, FFT algorithms, IIR and FIR digital filter design, finite word length effects, and DSP processors.",
    units: 5,
    created_at: "2026-07-03T09:30:00.000Z",
  },
  {
    id: "subj-ec3552",
    code: "EC3552",
    name: "VLSI and Chip Design",
    regulation: "R2021",
    description: "MOS transistor theory, CMOS combinational and sequential logic design, arithmetic subsystems, and FPGA architectures.",
    units: 5,
    created_at: "2026-07-03T09:45:00.000Z",
  },
  // CSE
  {
    id: "subj-cs3301",
    code: "CS3301",
    name: "Data Structures",
    regulation: "R2021",
    description: "Linear and non-linear data structures including lists, stacks, queues, trees, heaps, graphs, sorting, and hashing.",
    units: 5,
    created_at: "2026-07-04T09:00:00.000Z",
  },
  {
    id: "subj-cs3492",
    code: "CS3492",
    name: "Database Management Systems",
    regulation: "R2021",
    description: "Relational algebra, SQL, ER modeling, normalization, transaction processing, concurrency control, and indexing.",
    units: 5,
    created_at: "2026-07-04T09:15:00.000Z",
  },
  {
    id: "subj-cs3451",
    code: "CS3451",
    name: "Introduction to Operating Systems",
    regulation: "R2021",
    description: "Processes, CPU scheduling, synchronization, deadlocks, memory management, virtual memory, and file systems.",
    units: 5,
    created_at: "2026-07-04T09:30:00.000Z",
  },
  {
    id: "subj-cs3591",
    code: "CS3591",
    name: "Computer Networks",
    regulation: "R2021",
    description: "OSI and TCP/IP layers, framing, error control, routing protocols, congestion control, and application layer services.",
    units: 5,
    created_at: "2026-07-04T09:45:00.000Z",
  },
  // EEE
  {
    id: "subj-ee3303",
    code: "EE3303",
    name: "Electrical Machines I",
    regulation: "R2021",
    description: "Magnetic circuits, transformers, electromechanical energy conversion, DC generators, and DC motors.",
    units: 5,
    created_at: "2026-07-05T09:00:00.000Z",
  },
  {
    id: "subj-ee3501",
    code: "EE3501",
    name: "Power System Analysis",
    regulation: "R2021",
    description: "Per-unit modeling, load flow studies, symmetrical and unsymmetrical fault analysis, and power system stability.",
    units: 5,
    created_at: "2026-07-05T09:15:00.000Z",
  },
  // MECH
  {
    id: "subj-me3391",
    code: "ME3391",
    name: "Engineering Thermodynamics",
    regulation: "R2021",
    description: "First and second laws of thermodynamics, entropy, pure substances, gas power cycles, and thermodynamic relations.",
    units: 5,
    created_at: "2026-07-06T09:00:00.000Z",
  },
  {
    id: "subj-me3591",
    code: "ME3591",
    name: "Design of Machine Elements",
    regulation: "R2021",
    description: "Design under steady and variable stresses, shafts, couplings, temporary and permanent joints, and springs.",
    units: 5,
    created_at: "2026-07-06T09:15:00.000Z",
  },
  // CIVIL
  {
    id: "subj-ce3301",
    code: "CE3301",
    name: "Fluid Mechanics",
    regulation: "R2021",
    description: "Fluid properties, hydrostatics, kinematics, Bernoulli equation, flow through pipes, and boundary layer theory.",
    units: 5,
    created_at: "2026-07-07T09:00:00.000Z",
  },
  {
    id: "subj-ce3501",
    code: "CE3501",
    name: "Design of Reinforced Concrete Elements",
    regulation: "R2021",
    description: "Limit state design of beams, slabs, columns, footings, and stairs in accordance with IS 456.",
    units: 5,
    created_at: "2026-07-07T09:15:00.000Z",
  },
  // AI & DS
  {
    id: "subj-ad3391",
    code: "AD3391",
    name: "Database Design and Management",
    regulation: "R2021",
    description: "Conceptual database design, relational modeling, query optimization, transactions, and NoSQL databases.",
    units: 5,
    created_at: "2026-07-08T09:00:00.000Z",
  },
  {
    id: "subj-al3451",
    code: "AL3451",
    name: "Machine Learning",
    regulation: "R2021",
    description: "Supervised and unsupervised learning, linear models, SVM, decision trees, neural networks, and model evaluation.",
    units: 5,
    created_at: "2026-07-08T09:15:00.000Z",
  },
];

export const sampleSubjectOfferings: SampleRow[] = [
  // Common Sem 1 across all 6 departments
  ...initial.flatMap((d) => [
    { id: `off-${d.id}-1-ma3151`, department_id: d.id, semester: 1, subject_id: "subj-ma3151" },
    { id: `off-${d.id}-1-ph3151`, department_id: d.id, semester: 1, subject_id: "subj-ph3151" },
    { id: `off-${d.id}-1-ge3151`, department_id: d.id, semester: 1, subject_id: "subj-ge3151" },
    { id: `off-${d.id}-2-ma3251`, department_id: d.id, semester: 2, subject_id: "subj-ma3251" },
  ]),
  // ECE (id "1")
  { id: "off-1-3-ec3354", department_id: "1", semester: 3, subject_id: "subj-ec3354" },
  { id: "off-1-3-ec3353", department_id: "1", semester: 3, subject_id: "subj-ec3353" },
  { id: "off-1-4-ec3492", department_id: "1", semester: 4, subject_id: "subj-ec3492" },
  { id: "off-1-5-ec3552", department_id: "1", semester: 5, subject_id: "subj-ec3552" },
  // CSE (id "2")
  { id: "off-2-3-cs3301", department_id: "2", semester: 3, subject_id: "subj-cs3301" },
  { id: "off-2-4-cs3492", department_id: "2", semester: 4, subject_id: "subj-cs3492" },
  { id: "off-2-4-cs3451", department_id: "2", semester: 4, subject_id: "subj-cs3451" },
  { id: "off-2-5-cs3591", department_id: "2", semester: 5, subject_id: "subj-cs3591" },
  // EEE (id "3")
  { id: "off-3-3-ee3303", department_id: "3", semester: 3, subject_id: "subj-ee3303" },
  { id: "off-3-5-ee3501", department_id: "3", semester: 5, subject_id: "subj-ee3501" },
  // MECH (id "4")
  { id: "off-4-3-me3391", department_id: "4", semester: 3, subject_id: "subj-me3391" },
  { id: "off-4-5-me3591", department_id: "4", semester: 5, subject_id: "subj-me3591" },
  // CIVIL (id "5")
  { id: "off-5-3-ce3301", department_id: "5", semester: 3, subject_id: "subj-ce3301" },
  { id: "off-5-5-ce3501", department_id: "5", semester: 5, subject_id: "subj-ce3501" },
  // AI & DS (id "6")
  { id: "off-6-3-ad3391", department_id: "6", semester: 3, subject_id: "subj-ad3391" },
  { id: "off-6-4-al3451", department_id: "6", semester: 4, subject_id: "subj-al3451" },
];

export const sampleMaterials: SampleRow[] = [
  {
    id: "mat-1",
    title: "Unit 1 — Classification of Signals & Systems (Sample Preview)",
    description: "Complete lecture notes covering continuous/discrete-time signals, elementary transformations, and LTI system properties.",
    subject_id: "subj-ec3354",
    department_id: "1",
    semester: 3,
    category_id: "cat-notes",
    category: "Lecture Notes",
    code: "EC3354",
    unit: 1,
    pages: 18,
    access: "free",
    download_price_paise: 0,
    allow_download: true,
    published: true,
    saved: true,
    last_page: 4,
    view_count: 142,
    download_count: 68,
    subjects: { code: "EC3354", name: "Signals and Systems" },
    material_categories: { name: "Lecture Notes" },
    material_files: { pages: 18, size_bytes: 1245184 },
    created_at: "2026-10-12T10:30:00.000Z",
  },
  {
    id: "mat-2",
    title: "EC3354 Official Syllabus — Regulation 2021",
    description: "University syllabus breakdown with unit topics, hours, and prescribed textbooks.",
    subject_id: "subj-ec3354",
    department_id: "1",
    semester: 3,
    category_id: "cat-syllabus",
    category: "Syllabus",
    code: "EC3354",
    unit: null,
    pages: 4,
    access: "free",
    download_price_paise: 0,
    allow_download: true,
    published: true,
    saved: false,
    view_count: 96,
    download_count: 54,
    subjects: { code: "EC3354", name: "Signals and Systems" },
    material_categories: { name: "Syllabus" },
    material_files: { pages: 4, size_bytes: 312400 },
    created_at: "2026-10-10T09:15:00.000Z",
  },
  {
    id: "mat-3",
    title: "Data Structures — Trees & Graph Traversals Notes",
    description: "Handwritten and typeset summary covering BST, AVL trees, BFS/DFS, and shortest path algorithms.",
    subject_id: "subj-cs3301",
    department_id: "2",
    semester: 3,
    category_id: "cat-notes",
    category: "Lecture Notes",
    code: "CS3301",
    unit: 3,
    pages: 24,
    access: "download",
    download_price_paise: 1500,
    allow_download: true,
    published: true,
    saved: true,
    last_page: 9,
    view_count: 238,
    download_count: 102,
    subjects: { code: "CS3301", name: "Data Structures" },
    material_categories: { name: "Lecture Notes" },
    material_files: { pages: 24, size_bytes: 1843200 },
    created_at: "2026-10-18T14:20:00.000Z",
  },
  {
    id: "mat-4",
    title: "Database Management Systems — Nov/Dec Question Paper Bank",
    description: "Compiled previous-year Anna University Part A and Part B question papers with unit tags.",
    subject_id: "subj-cs3492",
    department_id: "2",
    semester: 4,
    category_id: "cat-qp",
    category: "Question Papers",
    code: "CS3492",
    unit: null,
    pages: 12,
    access: "free",
    download_price_paise: 0,
    allow_download: true,
    published: true,
    saved: false,
    view_count: 187,
    download_count: 89,
    subjects: { code: "CS3492", name: "Database Management Systems" },
    material_categories: { name: "Question Papers" },
    material_files: { pages: 12, size_bytes: 820400 },
    created_at: "2026-10-20T11:00:00.000Z",
  },
  {
    id: "mat-5",
    title: "Digital Signal Processing — Important 2 & 16 Mark Questions",
    description: "Exam-focused question bank organized across DFT, FFT, IIR, and FIR filter design units.",
    subject_id: "subj-ec3492",
    department_id: "1",
    semester: 4,
    category_id: "cat-imp",
    category: "Important Questions",
    code: "EC3492",
    unit: 2,
    pages: 10,
    access: "download",
    download_price_paise: 1000,
    allow_download: true,
    published: true,
    saved: false,
    view_count: 124,
    download_count: 41,
    subjects: { code: "EC3492", name: "Digital Signal Processing" },
    material_categories: { name: "Important Questions" },
    material_files: { pages: 10, size_bytes: 590200 },
    created_at: "2026-10-22T08:45:00.000Z",
  },
  {
    id: "mat-6",
    title: "Matrices and Calculus — Unit 1 Eigenvalues Solved Examples",
    description: "Step-by-step solved problems on characteristic equations, Cayley-Hamilton theorem, and diagonalization.",
    subject_id: "subj-ma3151",
    department_id: "1",
    semester: 1,
    category_id: "cat-notes",
    category: "Lecture Notes",
    code: "MA3151",
    unit: 1,
    pages: 16,
    access: "free",
    download_price_paise: 0,
    allow_download: true,
    published: true,
    saved: false,
    view_count: 312,
    download_count: 175,
    subjects: { code: "MA3151", name: "Matrices and Calculus" },
    material_categories: { name: "Lecture Notes" },
    material_files: { pages: 16, size_bytes: 1048576 },
    created_at: "2026-10-25T16:10:00.000Z",
  },
  {
    id: "mat-7",
    title: "Machine Learning — Supervised Models Overview",
    description: "Unit notes covering regression, decision trees, SVMs, and evaluation metrics.",
    subject_id: "subj-al3451",
    department_id: "6",
    semester: 4,
    category_id: "cat-notes",
    category: "Lecture Notes",
    code: "AL3451",
    unit: 2,
    pages: 20,
    access: "free",
    download_price_paise: 0,
    allow_download: false,
    published: false,
    saved: false,
    view_count: 0,
    download_count: 0,
    subjects: { code: "AL3451", name: "Machine Learning" },
    material_categories: { name: "Lecture Notes" },
    material_files: { pages: 20, size_bytes: 1412000 },
    created_at: "2026-11-01T12:00:00.000Z",
  },
];

export const sampleAnnouncements: SampleRow[] = [
  {
    id: "ann-1",
    title: "Odd Semester Model Exam Materials Preview",
    body: "This is sample preview content demonstrating how department announcements appear in the original A.V.C. Study Materials Portal. Live notices will appear once a backend is connected.",
    created_at: "2026-11-05T09:00:00.000Z",
  },
  {
    id: "ann-2",
    title: "Regulation 2021 Question Bank Organization",
    body: "Materials are organized cleanly by Department, Semester, Subject, and Unit so students can quickly review syllabus outlines, notes, and previous-year papers.",
    created_at: "2026-10-28T10:30:00.000Z",
  },
  {
    id: "ann-3",
    title: "Frontend-Only Preview Notice",
    body: "Authentication, database storage, file uploads, and payment processing are intentionally disconnected in this build. Use navigation links to preview all pages and layouts.",
    created_at: "2026-10-15T14:00:00.000Z",
  },
];

export const sampleProfiles: SampleRow[] = [
  {
    id: "stu-preview-1",
    full_name: "Sample Student (Preview)",
    email: "student-preview@example.com",
    register_number: "820321104000",
    department_id: "1",
    semester: 3,
    admission_year: 2025,
    approved: true,
    suspended: false,
    admin: false,
    created_at: "2026-08-12T10:00:00.000Z",
  },
  {
    id: "stu-preview-2",
    full_name: "CSE Preview Profile",
    email: "cse-preview@example.com",
    register_number: "820321104100",
    department_id: "2",
    semester: 4,
    admission_year: 2024,
    approved: true,
    suspended: false,
    admin: false,
    created_at: "2026-08-15T11:20:00.000Z",
  },
];

export const sampleOrders: SampleRow[] = [
  {
    id: "ord-preview-1",
    status: "paid",
    amount_paise: 1500,
    profiles: { full_name: "Sample Student (Preview)", email: "student-preview@example.com" },
    materials: { title: "Data Structures — Trees & Graph Traversals Notes" },
    access_plans: null,
    created_at: "2026-10-20T15:30:00.000Z",
  },
];

export const sampleAuditLogs: SampleRow[] = [
  {
    id: "aud-1",
    actor_name: "Admin Preview",
    action: "uploaded_preview_record",
    target: "EC3354 · Lecture Notes",
    profiles: { full_name: "Admin Preview" },
    created_at: "2026-10-25T16:15:00.000Z",
  },
  {
    id: "aud-2",
    actor_name: "Admin Preview",
    action: "published_announcement",
    target: "Regulation 2021 Question Bank Organization",
    profiles: { full_name: "Admin Preview" },
    created_at: "2026-10-28T10:35:00.000Z",
  },
];

export const sampleAccessLogs: SampleRow[] = [
  {
    id: "acc-1",
    action: "read_preview",
    page: 4,
    profiles: { full_name: "Sample Student (Preview)" },
    materials: { title: "Unit 1 — Classification of Signals & Systems (Sample Preview)" },
    created_at: "2026-10-30T18:20:00.000Z",
  },
];

export const previewProfile: SampleRow = {
  id: "preview-guest",
  full_name: "Student Preview",
  email: "Not signed in (frontend preview)",
  register_number: "",
  department_id: "1",
  semester: 3,
  admission_year: null,
  admin: false,
  suspended: false,
};

export function buildPreviewSvgDataUrl(title: string, page: number, pages: number, watermark: string) {
  const safeTitle = title.replace(/[<>&"]/g, "");
  const safeWatermark = watermark.replace(/[<>&"]/g, "");
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1060" viewBox="0 0 800 1060">
  <rect width="800" height="1060" fill="#ffffff"/>
  <rect x="36" y="36" width="728" height="988" fill="none" stroke="#dfe6ef" stroke-width="2"/>
  <text x="64" y="90" font-family="Inter, sans-serif" font-size="13" font-weight="600" fill="#195de4">A.V.C. STUDY MATERIALS PORTAL — FRONTEND PREVIEW</text>
  <line x1="64" y1="108" x2="736" y2="108" stroke="#dfe6ef" stroke-width="1"/>
  <text x="64" y="160" font-family="Inter, sans-serif" font-size="26" font-weight="700" fill="#101f3b">${safeTitle.slice(0, 48)}</text>
  <text x="64" y="196" font-family="Inter, sans-serif" font-size="14" fill="#53647e">Sample reader preview page ${page} of ${pages}. No backend PDF file is attached.</text>
  <g fill="#eff6ff">
    <rect x="64" y="240" width="672" height="18" rx="4"/>
    <rect x="64" y="272" width="610" height="14" rx="4"/>
    <rect x="64" y="298" width="648" height="14" rx="4"/>
    <rect x="64" y="324" width="540" height="14" rx="4"/>
    <rect x="64" y="376" width="260" height="18" rx="4" fill="#dbeafe"/>
    <rect x="64" y="410" width="664" height="14" rx="4"/>
    <rect x="64" y="436" width="590" height="14" rx="4"/>
    <rect x="64" y="462" width="635" height="14" rx="4"/>
    <rect x="64" y="514" width="672" height="180" rx="8" fill="#fafbfd" stroke="#dfe6ef" stroke-width="1.5"/>
  </g>
  <text x="400" y="610" text-anchor="middle" font-family="Inter, sans-serif" font-size="15" font-weight="600" fill="#53647e">Watermarked Document Preview Area (Page ${page})</text>
  <text x="400" y="540" text-anchor="middle" font-family="Inter, sans-serif" font-size="28" font-weight="700" fill="#195de4" opacity="0.11" transform="rotate(-28 400 540)">${safeWatermark}</text>
  <g fill="#eff6ff">
    <rect x="64" y="732" width="640" height="14" rx="4"/>
    <rect x="64" y="758" width="610" height="14" rx="4"/>
    <rect x="64" y="784" width="490" height="14" rx="4"/>
  </g>
  <line x1="64" y1="964" x2="736" y2="964" stroke="#dfe6ef" stroke-width="1"/>
  <text x="64" y="994" font-family="Inter, sans-serif" font-size="12" fill="#53647e">Frontend-only UI preview — backend PDF rendering removed</text>
  <text x="736" y="994" text-anchor="end" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#101f3b">Page ${page} / ${pages}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
