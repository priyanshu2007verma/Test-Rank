/**
 * Frontend Analytics service client for Student and Administrator intelligence.
 */

import { apiClient } from "@/lib/api-client";
import type {
  AdminOverviewAnalytics,
  AdminQuestionBankAnalyticsItem,
  AdminSubjectAnalyticsItem,
  AdminTestDetailAnalytics,
  PaginatedAdminQuestionAnalyticsResponse,
  PaginatedAdminTestAnalyticsResponse,
  PaginatedStudentHistoryResponse,
  StudentOverviewAnalytics,
  StudentSubjectAnalytics,
  StudentTestAnalytics,
} from "./analytics-types";

// ==============================================================================
// Student Analytics API
// ==============================================================================

export async function getStudentOverview(): Promise<StudentOverviewAnalytics> {
  const response = await apiClient<StudentOverviewAnalytics>("/analytics/student/overview");
  return response.data as StudentOverviewAnalytics;
}

export interface StudentHistoryQuery {
  page?: number;
  page_size?: number;
  subject?: string;
  sort_by?: "submitted_at" | "percentage" | "score" | "test_title";
  sort_dir?: "asc" | "desc";
}

export async function getStudentHistory(
  query: StudentHistoryQuery = {}
): Promise<PaginatedStudentHistoryResponse> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.page_size) params.set("page_size", String(query.page_size));
  if (query.subject) params.set("subject", query.subject);
  if (query.sort_by) params.set("sort_by", query.sort_by);
  if (query.sort_dir) params.set("sort_dir", query.sort_dir);

  const qs = params.toString() ? `?${params.toString()}` : "";
  const response = await apiClient<PaginatedStudentHistoryResponse>(
    `/analytics/student/history${qs}`
  );
  return response.data as PaginatedStudentHistoryResponse;
}

export async function getStudentSubjects(): Promise<StudentSubjectAnalytics[]> {
  const response = await apiClient<StudentSubjectAnalytics[]>("/analytics/student/subjects");
  return (response.data as StudentSubjectAnalytics[]) || [];
}

export async function getStudentTestAnalytics(testId: string): Promise<StudentTestAnalytics> {
  const response = await apiClient<StudentTestAnalytics>(`/analytics/student/tests/${testId}`);
  return response.data as StudentTestAnalytics;
}

// ==============================================================================
// Admin Analytics API
// ==============================================================================

export async function getAdminOverview(): Promise<AdminOverviewAnalytics> {
  const response = await apiClient<AdminOverviewAnalytics>("/admin/analytics/overview");
  return response.data as AdminOverviewAnalytics;
}

export interface AdminTestAnalyticsQuery {
  page?: number;
  page_size?: number;
  subject?: string;
  status?: string;
  search?: string;
}

export async function getAdminTestsAnalytics(
  query: AdminTestAnalyticsQuery = {}
): Promise<PaginatedAdminTestAnalyticsResponse> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.page_size) params.set("page_size", String(query.page_size));
  if (query.subject) params.set("subject", query.subject);
  if (query.status) params.set("status", query.status);
  if (query.search) params.set("search", query.search);

  const qs = params.toString() ? `?${params.toString()}` : "";
  const response = await apiClient<PaginatedAdminTestAnalyticsResponse>(
    `/admin/analytics/tests${qs}`
  );
  return response.data as PaginatedAdminTestAnalyticsResponse;
}

export async function getAdminTestDetail(testId: string): Promise<AdminTestDetailAnalytics> {
  const response = await apiClient<AdminTestDetailAnalytics>(`/admin/analytics/tests/${testId}`);
  return response.data as AdminTestDetailAnalytics;
}

export interface AdminQuestionAnalyticsQuery {
  page?: number;
  page_size?: number;
  subject?: string;
  difficulty?: string;
  search?: string;
}

export async function getAdminQuestionsAnalytics(
  query: AdminQuestionAnalyticsQuery = {}
): Promise<PaginatedAdminQuestionAnalyticsResponse> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.page_size) params.set("page_size", String(query.page_size));
  if (query.subject) params.set("subject", query.subject);
  if (query.difficulty) params.set("difficulty", query.difficulty);
  if (query.search) params.set("search", query.search);

  const qs = params.toString() ? `?${params.toString()}` : "";
  const response = await apiClient<PaginatedAdminQuestionAnalyticsResponse>(
    `/admin/analytics/questions${qs}`
  );
  return response.data as PaginatedAdminQuestionAnalyticsResponse;
}

export async function getAdminSubjectsAnalytics(): Promise<AdminSubjectAnalyticsItem[]> {
  const response = await apiClient<AdminSubjectAnalyticsItem[]>("/admin/analytics/subjects");
  return (response.data as AdminSubjectAnalyticsItem[]) || [];
}
