/**
 * TypeScript definitions for Phase 8 Admin Platform & Assessment Operations.
 */

export interface DashboardMetrics {
  total_students: number;
  active_students: number;
  inactive_students: number;
  total_tests: number;
  draft_tests: number;
  published_tests: number;
  closed_tests: number;
  total_attempts: number;
  in_progress_attempts: number;
  submitted_attempts: number;
  expired_attempts: number;
  total_results: number;
  total_questions: number;
  active_questions: number;
}

export interface DashboardRecentAttemptItem {
  attempt_id: string;
  test_id: string;
  test_title: string;
  student_id: string;
  student_name: string;
  username: string;
  status: string;
  score: string | number | null;
  percentage: string | number | null;
  started_at: string;
  submitted_at: string | null;
}

export interface DashboardRecentTestItem {
  test_id: string;
  title: string;
  subject: string;
  status: string;
  duration_minutes: number;
  question_count: number;
  max_marks: string | number;
  created_at: string;
}

export interface DashboardRecentAuditItem {
  log_id: string;
  event_type: string;
  actor_id: string;
  actor_role: string;
  target_type: string | null;
  target_id: string | null;
  created_at: string;
}

export interface AdminDashboardResponse {
  metrics: DashboardMetrics;
  recent_attempts: DashboardRecentAttemptItem[];
  recent_tests: DashboardRecentTestItem[];
  recent_audit_events: DashboardRecentAuditItem[];
}

export interface AdminStudentListItem {
  student_id: string;
  user_id: string;
  username: string;
  display_name: string;
  discord_id: string | null;
  is_active: boolean;
  registered_at: string;
  total_attempts: number;
  completed_attempts: number;
}

export interface PaginatedAdminStudentResponse {
  items: AdminStudentListItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AdminStudentAttemptItem {
  attempt_id: string;
  test_id: string;
  test_title: string;
  subject: string;
  attempt_number: number;
  status: string;
  score: string | number | null;
  percentage: string | number | null;
  started_at: string;
  submitted_at: string | null;
  result_id: string | null;
}

export interface AdminStudentDetailResponse {
  student_id: string;
  user_id: string;
  username: string;
  display_name: string;
  discord_id: string | null;
  is_active: boolean;
  registered_at: string;
  total_attempts: number;
  completed_attempts: number;
  attempts: AdminStudentAttemptItem[];
}

export interface AdminAttemptListItem {
  attempt_id: string;
  student_id: string;
  student_name: string;
  username: string;
  test_id: string;
  test_title: string;
  subject: string;
  attempt_number: number;
  status: string;
  score: string | number | null;
  percentage: string | number | null;
  started_at: string;
  expires_at: string;
  submitted_at: string | null;
  result_id: string | null;
}

export interface PaginatedAdminAttemptResponse {
  items: AdminAttemptListItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AdminAttemptAnswerItem {
  question_id: string;
  sequence_order: number;
  question_text_preview: string;
  selected_answer: string | null;
  is_marked_for_review: boolean;
  answered_at: string | null;
}

export interface AdminAttemptDetailResponse {
  attempt_id: string;
  student_id: string;
  student_name: string;
  username: string;
  test_id: string;
  test_title: string;
  subject: string;
  attempt_number: number;
  status: string;
  started_at: string;
  expires_at: string;
  submitted_at: string | null;
  score: string | number | null;
  percentage: string | number | null;
  result_id: string | null;
  total_questions: number;
  answered_count: number;
  marked_for_review_count: number;
  answers: AdminAttemptAnswerItem[];
}

export interface AdminResultListItem {
  result_id: string;
  attempt_id: string;
  student_id: string;
  student_name: string;
  username: string;
  test_id: string;
  test_title: string;
  subject: string;
  attempt_number: number;
  total_score: string | number;
  max_score: string | number;
  percentage: string | number;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  time_taken_seconds: number;
  submitted_at: string;
}

export interface PaginatedAdminResultResponse {
  items: AdminResultListItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AdminResultDetailResponse {
  result_id: string;
  attempt_id: string;
  student_id: string;
  student_name: string;
  username: string;
  test_id: string;
  test_title: string;
  subject: string;
  attempt_number: number;
  total_score: string | number;
  max_score: string | number;
  percentage: string | number;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  time_taken_seconds: number;
  submitted_at: string;
  created_at: string;
  score_breakdown: Record<string, unknown> | null;
}

export interface AdminAuditLogListItem {
  id: string;
  event_type: string;
  actor_id: string;
  actor_role: string;
  target_type: string | null;
  target_id: string | null;
  ip_address: string | null;
  metadata_json: Record<string, unknown>;
  created_at: string;
}

export interface PaginatedAdminAuditLogResponse {
  items: AdminAuditLogListItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AdminPlatformSettingsResponse {
  app_name: string;
  version: string;
  environment: string;
  database_dialect: string;
  api_prefix: string;
  admin_identities: string[];
  auth_policy: Record<string, unknown>;
  assessment_defaults: Record<string, unknown>;
}
