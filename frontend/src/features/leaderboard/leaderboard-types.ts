/**
 * TypeScript types for Assessment Leaderboards (Module 9D).
 */

export interface LeaderboardEntry {
  rank: number;
  student_id: string;
  display_name: string;
  score: string;
  max_score: string;
  percentage: string;
  time_taken_seconds: number;
  submitted_at: string;
  is_current_student: boolean;
}

export interface LeaderboardResponse {
  test_id: string;
  test_title: string;
  ranking_visibility: string;
  total_participants: number;
  current_student_rank?: number | null;
  current_student_entry?: LeaderboardEntry | null;
  items: LeaderboardEntry[];
  page: number;
  page_size: number;
  total_pages: number;
}
