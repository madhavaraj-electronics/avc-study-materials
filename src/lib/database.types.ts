export type UserRole = "student" | "admin";

export type MaterialCategory =
  | "syllabus"
  | "lecture_notes"
  | "question_paper"
  | "important_questions"
  | "lab_manual"
  | "other";

export type ProfileRow = {
  id: string;
  full_name: string | null;
  email: string;
  register_number: string | null;
  department_id: string | null;
  semester_id: string | null;
  role: UserRole;
  approved: boolean;
  suspended: boolean;
  created_at: string;
  updated_at: string;
};

export type DepartmentRow = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  created_at: string;
  updated_at: string;
};

export type SemesterRow = {
  id: string;
  semester_number: number;
  created_at: string;
};

export type SubjectRow = {
  id: string;
  department_id: string;
  semester_id: string;
  subject_code: string;
  subject_name: string;
  regulation: string;
  description: string | null;
  created_at: string;
  updated_at: string;
};

export type UnitRow = {
  id: string;
  subject_id: string;
  unit_number: number;
  unit_name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
};

export type MaterialRow = {
  id: string;
  subject_id: string;
  unit_id: string | null;
  title: string;
  description: string | null;
  category: MaterialCategory;
  file_path: string | null;
  file_name: string | null;
  file_size_bytes: number | null;
  page_count: number | null;
  allow_download: boolean;
  download_price_paise: number;
  view_count: number;
  download_count: number;
  published: boolean;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
};

export type BookmarkRow = {
  id: string;
  user_id: string;
  material_id: string;
  created_at: string;
};

export type AnnouncementRow = {
  id: string;
  title: string;
  body: string;
  department_id: string | null;
  semester_id: string | null;
  published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AdminAuditLogRow = {
  id: string;
  actor_id: string | null;
  actor_email: string | null;
  actor_name: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  target_label: string | null;
  details: Record<string, unknown>;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Partial<ProfileRow> & Pick<ProfileRow, "id" | "email">;
        Update: Partial<Omit<ProfileRow, "id" | "created_at">>;
        Relationships: [];
      };
      departments: {
        Row: DepartmentRow;
        Insert: Partial<DepartmentRow> & Pick<DepartmentRow, "name" | "code">;
        Update: Partial<Omit<DepartmentRow, "id" | "created_at">>;
        Relationships: [];
      };
      semesters: {
        Row: SemesterRow;
        Insert: Partial<SemesterRow> & Pick<SemesterRow, "semester_number">;
        Update: Partial<Omit<SemesterRow, "id" | "created_at">>;
        Relationships: [];
      };
      subjects: {
        Row: SubjectRow;
        Insert: Partial<SubjectRow> &
          Pick<SubjectRow, "department_id" | "semester_id" | "subject_code" | "subject_name">;
        Update: Partial<Omit<SubjectRow, "id" | "created_at">>;
        Relationships: [];
      };
      units: {
        Row: UnitRow;
        Insert: Partial<UnitRow> & Pick<UnitRow, "subject_id" | "unit_number" | "unit_name">;
        Update: Partial<Omit<UnitRow, "id" | "created_at">>;
        Relationships: [];
      };
      materials: {
        Row: MaterialRow;
        Insert: Partial<MaterialRow> & Pick<MaterialRow, "subject_id" | "title">;
        Update: Partial<Omit<MaterialRow, "id" | "created_at">>;
        Relationships: [];
      };
      bookmarks: {
        Row: BookmarkRow;
        Insert: Partial<BookmarkRow> & Pick<BookmarkRow, "user_id" | "material_id">;
        Update: Partial<Omit<BookmarkRow, "id" | "created_at">>;
        Relationships: [];
      };
      announcements: {
        Row: AnnouncementRow;
        Insert: Partial<AnnouncementRow> & Pick<AnnouncementRow, "title" | "body">;
        Update: Partial<Omit<AnnouncementRow, "id" | "created_at">>;
        Relationships: [];
      };
      admin_audit_logs: {
        Row: AdminAuditLogRow;
        Insert: Partial<AdminAuditLogRow> & Pick<AdminAuditLogRow, "action" | "target_type">;
        Update: Partial<Omit<AdminAuditLogRow, "id" | "created_at">>;
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_active_user: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      increment_material_view: {
        Args: { p_material_id: string };
        Returns: undefined;
      };
      increment_material_download: {
        Args: { p_material_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
