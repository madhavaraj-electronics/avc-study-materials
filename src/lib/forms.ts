export const forms: Record<string, Record<string, string>> = {
  departments: { code: "text", name: "text", active: "checkbox" },
  semesters: { active: "checkbox" },
  regulations: { code: "text", name: "text", active: "checkbox" },
  subjects: {
    name: "text",
    code: "text",
    regulation: "text",
    description: "textarea?",
    image: "url?",
    units: "number",
  },
  subject_offerings: {
    department_id: "departments",
    semester: "semesters",
    subject_id: "subjects",
  },
  material_categories: { name: "text" },
  materials: {
    title: "text",
    description: "textarea?",
    subject_id: "subjects",
    category_id: "material_categories",
    unit: "number?",
    access: "free|preview|premium|download",
    download_price_paise: "number?",
    allow_download: "checkbox",
    video: "url?",
    published: "checkbox",
  },
  profiles: {
    full_name: "text?",
    register_number: "text?",
    department_id: "departments?",
    semester: "semesters?",
    admission_year: "number?",
    approved: "checkbox",
    suspended: "checkbox",
  },
  announcements: { title: "text", body: "textarea" },
  access_plans: {
    name: "text",
    price_paise: "number",
    material_id: "materials?",
    subject_id: "subjects?",
    semester: "semesters?",
    days: "number?",
    download: "checkbox",
    active: "checkbox",
  },
  entitlements: {
    user_id: "profiles",
    plan_id: "access_plans?",
    material_id: "materials?",
  },
  orders: {},
  payment_transactions: {},
  access_logs: {},
  admin_audit_logs: {},
};

export const label = (s: string) =>
  s
    .replace(/_paise$/, " (paise)")
    .replace(/_id$/, "")
    .replaceAll("_", " ")
    .replace(/^./, (c) => c.toUpperCase());

export const formatRupees = (paise: number) =>
  "₹" + (Number(paise || 0) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
