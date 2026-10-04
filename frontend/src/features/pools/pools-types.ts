/**
 * TypeScript types for Assessment Question Pools (Module 9A).
 */

export interface PoolResponse {
  id: string;
  test_id: string;
  name: string;
  subject: string;
  topic?: string | null;
  difficulty?: string | null;
  tags?: string | null;
  select_count: number;
  sequence_order: number;
  marks_per_question?: number | null;
  negative_marks_per_question?: number | null;
  eligible_questions_count: number;
  created_at: string;
  updated_at: string;
}

export interface PoolCreatePayload {
  name: string;
  subject: string;
  topic?: string;
  difficulty?: string;
  tags?: string;
  select_count: number;
  sequence_order?: number;
  marks_per_question?: number;
  negative_marks_per_question?: number;
}

export interface PoolValidationItem {
  pool_id: string;
  pool_name: string;
  select_count: number;
  eligible_count: number;
  is_sufficient: boolean;
  shortfall: number;
}

export interface PoolValidationResponse {
  test_id: string;
  is_valid: boolean;
  total_pools: number;
  total_select_count: number;
  pool_reports: PoolValidationItem[];
}
