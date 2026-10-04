/**
 * TypeScript types for Assessment Attempts, Answers, and Results (Phase 4B).
 */

export type AttemptStatus = "IN_PROGRESS" | "SUBMITTED" | "AUTO_SUBMITTED" | "EXPIRED" | "VOIDED";

export interface AttemptQuestionCandidate {
  sequence_order: number;
  question_id: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  marks: string | number;
  negative_marks: string | number;
  selected_answer: string | null;
  is_marked_for_review: boolean;
}

export interface AttemptDetail {
  id: string;
  test_id: string;
  test_title: string;
  status: AttemptStatus;
  attempt_number: number;
  started_at: string;
  expires_at: string;
  server_time: string;
  duration_seconds: number;
  time_remaining_seconds: number;
  question_count: number;
  questions: AttemptQuestionCandidate[];
}

export interface AttemptStartResponse {
  attempt_id: string;
  test_id: string;
  status: AttemptStatus;
  started_at: string;
  expires_at: string;
  server_time: string;
  duration_seconds: number;
  time_remaining_seconds: number;
  question_count: number;
  questions: AttemptQuestionCandidate[];
}

export interface AnswerSavePayload {
  selected_answer: string | null;
}

export interface AnswerReviewPayload {
  is_marked_for_review: boolean;
}

export interface AnswerResponse {
  question_id: string;
  selected_answer: string | null;
  is_marked_for_review: boolean;
  answered_at: string | null;
}

export interface AttemptSubmitResponse {
  attempt_id: string;
  test_id: string;
  status: AttemptStatus;
  submitted_at: string;
  result_available: boolean;
  message?: string | null;
}

export interface ResultResponse {
  id: string | null;
  attempt_id: string;
  test_id: string;
  student_id: string;
  test_title: string;
  total_score: string | number | null;
  max_score: string | number | null;
  percentage: string | number | null;
  correct_count: number | null;
  incorrect_count: number | null;
  unanswered_count: number | null;
  time_taken_seconds: number | null;
  submitted_at: string | null;
  result_available: boolean;
  message?: string | null;
}
