/**
 * TypeScript types for the Question Bank domain.
 */

export type QuestionDifficulty = "EASY" | "MEDIUM" | "HARD";
export type QuestionStatus = "ACTIVE" | "ARCHIVED" | "INACTIVE";
export type CorrectAnswer = "A" | "B" | "C" | "D";

export interface QuestionAdmin {
  id: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: CorrectAnswer;
  marks: string | number;
  negative_marks: string | number;
  subject: string;
  topic: string | null;
  subtopic: string | null;
  difficulty: QuestionDifficulty;
  tags: string[];
  source: string | null;
  explanation: string | null;
  status: QuestionStatus;
  created_at: string;
  updated_at: string;
}

export interface QuestionCandidate {
  id: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  marks: string | number;
  negative_marks: string | number;
  subject: string;
  difficulty: QuestionDifficulty;
}

export interface QuestionCreatePayload {
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: CorrectAnswer;
  marks?: string | number;
  negative_marks?: string | number;
  subject: string;
  topic?: string | null;
  subtopic?: string | null;
  difficulty?: QuestionDifficulty;
  tags?: string[] | string;
  source?: string | null;
  explanation?: string | null;
  status?: QuestionStatus;
}

export interface QuestionUpdatePayload {
  question_text?: string;
  option_a?: string;
  option_b?: string;
  option_c?: string;
  option_d?: string;
  correct_answer?: CorrectAnswer;
  marks?: string | number;
  negative_marks?: string | number;
  subject?: string;
  topic?: string | null;
  subtopic?: string | null;
  difficulty?: QuestionDifficulty;
  tags?: string[] | string;
  source?: string | null;
  explanation?: string | null;
  status?: QuestionStatus;
}

export interface QuestionFilters {
  search?: string;
  subject?: string;
  topic?: string;
  subtopic?: string;
  difficulty?: QuestionDifficulty;
  status?: QuestionStatus;
  tag?: string;
  sort_by?: string;
  sort_order?: "asc" | "desc";
  page?: number;
  page_size?: number;
}

export interface PaginatedQuestions {
  items: QuestionAdmin[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}
