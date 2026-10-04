/**
 * TypeScript definitions for Phase 7 Analytics & Performance Intelligence.
 */

export interface StudentOverviewAnalytics {
  total_attempts: number;
  completed_attempts: number;
  average_score: string | number;
  average_percentage: string | number;
  highest_score: string | number;
  lowest_score: string | number;
  average_accuracy: string | number;
  total_answered_questions: number;
  total_correct_answers: number;
  total_incorrect_answers: number;
  total_unanswered_questions: number;
  average_completion_time_seconds: number;
}

export interface StudentHistoryItem {
  result_id: string;
  attempt_id: string;
  test_id: string;
  test_title: string;
  subject: string;
  attempt_number: number;
  score: string | number;
  max_score: string | number;
  percentage: string | number;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  time_taken_seconds: number;
  submitted_at: string;
  attempt_status: string;
}

export interface PaginatedStudentHistoryResponse {
  items: StudentHistoryItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface StudentSubjectAnalytics {
  subject: string;
  total_attempts: number;
  completed_attempts: number;
  average_score: string | number;
  average_percentage: string | number;
  accuracy: string | number;
  total_correct: number;
  total_incorrect: number;
  total_unanswered: number;
  average_time_taken_seconds: number;
}

export interface StudentTestAttemptRecord {
  attempt_number: number;
  attempt_id: string;
  result_id: string | null;
  score: string | number | null;
  max_score: string | number | null;
  percentage: string | number | null;
  time_taken_seconds: number | null;
  submitted_at: string | null;
  status: string;
}

export interface StudentTestAnalytics {
  test_id: string;
  test_title: string;
  subject: string;
  total_attempts: number;
  completed_attempts: number;
  best_score: string | number | null;
  best_percentage: string | number | null;
  latest_score: string | number | null;
  latest_percentage: string | number | null;
  average_score: string | number;
  average_percentage: string | number;
  accuracy: string | number;
  total_correct: number;
  total_incorrect: number;
  total_unanswered: number;
  average_time_taken_seconds: number;
  attempts: StudentTestAttemptRecord[];
}

export interface RecentActivityItem {
  result_id: string;
  test_id: string;
  test_title: string;
  student_display_name: string;
  percentage: string | number;
  score: string | number;
  submitted_at: string;
}

export interface AdminOverviewAnalytics {
  total_students: number;
  total_tests: number;
  published_tests: number;
  total_attempts: number;
  completed_attempts: number;
  completion_rate: string | number;
  average_score: string | number;
  average_percentage: string | number;
  average_accuracy: string | number;
  average_time_taken_seconds: number;
  recent_activity: RecentActivityItem[];
}

export interface ScoreDistributionBin {
  bin_label: string;
  min_percentage: string | number;
  max_percentage: string | number;
  count: number;
  percentage_of_total: string | number;
}

export interface AdminQuestionPerformanceItem {
  question_id: string;
  sequence_order: number;
  question_text_preview: string;
  subject: string;
  topic: string | null;
  difficulty: string;
  effective_marks: string | number;
  effective_negative_marks: string | number;
  answered_count: number;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  accuracy: string | number;
  average_marks_earned: string | number;
}

export interface AdminTestAnalyticsSummary {
  test_id: string;
  title: string;
  subject: string;
  status: string;
  duration_minutes: number;
  max_marks: string | number;
  question_count: number;
  total_attempts: number;
  completed_attempts: number;
  completion_rate: string | number;
  average_score: string | number;
  average_percentage: string | number;
  highest_score: string | number;
  lowest_score: string | number;
  average_accuracy: string | number;
  average_time_taken_seconds: number;
}

export interface AdminTestDetailAnalytics {
  summary: AdminTestAnalyticsSummary;
  score_distribution: ScoreDistributionBin[];
  question_performance: AdminQuestionPerformanceItem[];
}

export interface PaginatedAdminTestAnalyticsResponse {
  items: AdminTestAnalyticsSummary[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AdminQuestionBankAnalyticsItem {
  question_id: string;
  question_text_preview: string;
  subject: string;
  topic: string | null;
  difficulty: string;
  status: string;
  test_usage_count: number;
  total_attempts_exposed: number;
  answered_count: number;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  accuracy: string | number;
}

export interface PaginatedAdminQuestionAnalyticsResponse {
  items: AdminQuestionBankAnalyticsItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface AdminSubjectAnalyticsItem {
  subject: string;
  test_count: number;
  total_attempts: number;
  completed_attempts: number;
  average_score: string | number;
  average_percentage: string | number;
  average_accuracy: string | number;
  total_correct: number;
  total_incorrect: number;
  total_unanswered: number;
}
