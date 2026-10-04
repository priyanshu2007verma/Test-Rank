/**
 * TypeScript types for Test Management & Assessment Delivery (Phase 4A).
 */

import type { QuestionAdmin } from "../questions/types";

export type TestStatus = "DRAFT" | "PUBLISHED" | "CLOSED";
export type ResultVisibility = "IMMEDIATE" | "DEFERRED";
export type RankingVisibility = "IMMEDIATE" | "DEFERRED" | "NEVER";
export type TestDifficulty = "EASY" | "MEDIUM" | "HARD" | "MIXED";

export interface TestQuestionAdmin {
  id: string;
  test_id: string;
  question_id: string;
  sequence_order: number;
  override_marks: string | number | null;
  override_negative_marks: string | number | null;
  effective_marks: string | number;
  effective_negative_marks: string | number;
  question?: QuestionAdmin | null;
  created_at: string;
}

export interface TestAdmin {
  id: string;
  title: string;
  description: string | null;
  instructions: string | null;
  subject: string;
  topics: string[];
  difficulty: TestDifficulty;
  duration_minutes: number;
  max_marks: string | number;
  negative_marking: boolean;
  default_negative_marks: string | number;
  allow_negative_total: boolean;
  question_count: number;
  attempt_limit: number;
  status: TestStatus;
  result_visibility: ResultVisibility;
  ranking_visibility: RankingVisibility;
  start_time: string | null;
  end_time: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  questions: TestQuestionAdmin[];
}

export interface TestCreatePayload {
  title: string;
  description?: string | null;
  instructions?: string | null;
  subject: string;
  topics?: string[] | string | null;
  difficulty?: TestDifficulty;
  duration_minutes: number;
  negative_marking?: boolean;
  default_negative_marks?: string | number;
  allow_negative_total?: boolean;
  attempt_limit?: number;
  result_visibility?: ResultVisibility;
  ranking_visibility?: RankingVisibility;
  start_time?: string | null;
  end_time?: string | null;
}

export interface TestUpdatePayload {
  title?: string;
  description?: string | null;
  instructions?: string | null;
  subject?: string;
  topics?: string[] | string | null;
  difficulty?: TestDifficulty;
  duration_minutes?: number;
  negative_marking?: boolean;
  default_negative_marks?: string | number;
  allow_negative_total?: boolean;
  attempt_limit?: number;
  result_visibility?: ResultVisibility;
  ranking_visibility?: RankingVisibility;
  start_time?: string | null;
  end_time?: string | null;
}

export interface TestQuestionCreatePayload {
  question_id: string;
  sequence_order?: number | null;
  override_marks?: string | number | null;
  override_negative_marks?: string | number | null;
}

export interface TestQuestionUpdatePayload {
  sequence_order?: number | null;
  override_marks?: string | number | null;
  override_negative_marks?: string | number | null;
}

export interface TestPublishResponse {
  id: string;
  status: "PUBLISHED";
  published_at: string;
  question_count: number;
  max_marks: string | number;
  message: string;
}

export interface TestCloseResponse {
  id: string;
  status: "CLOSED";
  closed_at: string;
  message: string;
}

// ==============================================================================
// Candidate Types (Strictly excludes answer keys and explanations)
// ==============================================================================

export interface TestCandidateQuestion {
  sequence_order: number;
  question_id: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  marks: string | number;
  negative_marks: string | number;
}

export interface TestCandidateSummary {
  id: string;
  title: string;
  description: string | null;
  subject: string;
  topics: string[];
  difficulty: TestDifficulty;
  duration_minutes: number;
  max_marks: string | number;
  negative_marking: boolean;
  default_negative_marks: string | number;
  question_count: number;
  attempt_limit: number;
  allow_negative_total: boolean;
  result_visibility: ResultVisibility;
  start_time: string | null;
  end_time: string | null;
  is_available: boolean;
}

export interface TestCandidateDetail {
  id: string;
  title: string;
  description: string | null;
  instructions: string | null;
  subject: string;
  topics: string[];
  difficulty: TestDifficulty;
  duration_minutes: number;
  max_marks: string | number;
  negative_marking: boolean;
  default_negative_marks: string | number;
  question_count: number;
  attempt_limit: number;
  allow_negative_total: boolean;
  result_visibility: ResultVisibility;
  ranking_visibility: RankingVisibility;
  start_time: string | null;
  end_time: string | null;
  is_available: boolean;
  questions: TestCandidateQuestion[];
}

export interface PaginatedTestsAdmin {
  items: TestAdmin[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface PaginatedTestsCandidate {
  items: TestCandidateSummary[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}
