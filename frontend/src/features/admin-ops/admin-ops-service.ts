/**
 * API service client for Phase 8 Admin Platform & Assessment Operations.
 */

import { apiClient } from "@/lib/api-client";
import type {
  AdminAttemptDetailResponse,
  AdminDashboardResponse,
  AdminPlatformSettingsResponse,
  AdminResultDetailResponse,
  AdminStudentDetailResponse,
  PaginatedAdminAttemptResponse,
  PaginatedAdminAuditLogResponse,
  PaginatedAdminResultResponse,
  PaginatedAdminStudentResponse,
} from "./admin-ops-types";

// ==============================================================================
// 1. Admin Dashboard API
// ==============================================================================

export async function getAdminDashboard(): Promise<AdminDashboardResponse> {
  const response = await apiClient<AdminDashboardResponse>("/admin/dashboard");
  return response.data as AdminDashboardResponse;
}

// ==============================================================================
// 2. Student Management API
// ==============================================================================

export interface AdminStudentListQuery {
  page?: number;
  page_size?: number;
  search?: string;
  is_active?: boolean;
  sort_by?: "registered_at" | "username" | "display_name";
  sort_dir?: "asc" | "desc";
}

export async function listAdminStudents(
  query: AdminStudentListQuery = {}
): Promise<PaginatedAdminStudentResponse> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.page_size) params.set("page_size", String(query.page_size));
  if (query.search) params.set("search", query.search);
  if (query.is_active !== undefined) params.set("is_active", String(query.is_active));
  if (query.sort_by) params.set("sort_by", query.sort_by);
  if (query.sort_dir) params.set("sort_dir", query.sort_dir);

  const qs = params.toString() ? `?${params.toString()}` : "";
  const response = await apiClient<PaginatedAdminStudentResponse>(`/admin/students${qs}`);
  return response.data as PaginatedAdminStudentResponse;
}

export async function getAdminStudentDetail(
  studentId: string
): Promise<AdminStudentDetailResponse> {
  const response = await apiClient<AdminStudentDetailResponse>(`/admin/students/${studentId}`);
  return response.data as AdminStudentDetailResponse;
}

export async function updateAdminStudentStatus(
  studentId: string,
  isActive: boolean
): Promise<AdminStudentDetailResponse> {
  const response = await apiClient<AdminStudentDetailResponse>(
    `/admin/students/${studentId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    }
  );
  return response.data as AdminStudentDetailResponse;
}

// ==============================================================================
// 3. Attempt Management API
// ==============================================================================

export interface AdminAttemptListQuery {
  page?: number;
  page_size?: number;
  student_id?: string;
  test_id?: string;
  status?: string;
  search?: string;
  date_from?: string;
  date_to?: string;
  sort_by?: "started_at" | "submitted_at" | "score" | "percentage" | "attempt_number";
  sort_dir?: "asc" | "desc";
}

export async function listAdminAttempts(
  query: AdminAttemptListQuery = {}
): Promise<PaginatedAdminAttemptResponse> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.page_size) params.set("page_size", String(query.page_size));
  if (query.student_id) params.set("student_id", query.student_id);
  if (query.test_id) params.set("test_id", query.test_id);
  if (query.status) params.set("status", query.status);
  if (query.search) params.set("search", query.search);
  if (query.date_from) params.set("date_from", query.date_from);
  if (query.date_to) params.set("date_to", query.date_to);
  if (query.sort_by) params.set("sort_by", query.sort_by);
  if (query.sort_dir) params.set("sort_dir", query.sort_dir);

  const qs = params.toString() ? `?${params.toString()}` : "";
  const response = await apiClient<PaginatedAdminAttemptResponse>(`/admin/attempts${qs}`);
  return response.data as PaginatedAdminAttemptResponse;
}

export async function getAdminAttemptDetail(
  attemptId: string
): Promise<AdminAttemptDetailResponse> {
  const response = await apiClient<AdminAttemptDetailResponse>(`/admin/attempts/${attemptId}`);
  return response.data as AdminAttemptDetailResponse;
}

// ==============================================================================
// 4. Result Management API
// ==============================================================================

export interface AdminResultListQuery {
  page?: number;
  page_size?: number;
  student_id?: string;
  test_id?: string;
  search?: string;
  date_from?: string;
  date_to?: string;
  sort_by?: "submitted_at" | "total_score" | "percentage" | "time_taken_seconds";
  sort_dir?: "asc" | "desc";
}

export async function listAdminResults(
  query: AdminResultListQuery = {}
): Promise<PaginatedAdminResultResponse> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.page_size) params.set("page_size", String(query.page_size));
  if (query.student_id) params.set("student_id", query.student_id);
  if (query.test_id) params.set("test_id", query.test_id);
  if (query.search) params.set("search", query.search);
  if (query.date_from) params.set("date_from", query.date_from);
  if (query.date_to) params.set("date_to", query.date_to);
  if (query.sort_by) params.set("sort_by", query.sort_by);
  if (query.sort_dir) params.set("sort_dir", query.sort_dir);

  const qs = params.toString() ? `?${params.toString()}` : "";
  const response = await apiClient<PaginatedAdminResultResponse>(`/admin/results${qs}`);
  return response.data as PaginatedAdminResultResponse;
}

export async function getAdminResultDetail(resultId: string): Promise<AdminResultDetailResponse> {
  const response = await apiClient<AdminResultDetailResponse>(`/admin/results/${resultId}`);
  return response.data as AdminResultDetailResponse;
}

// ==============================================================================
// 5. Audit Log Viewer API
// ==============================================================================

export interface AdminAuditLogQuery {
  page?: number;
  page_size?: number;
  event_type?: string;
  actor_id?: string;
  target_type?: string;
  date_from?: string;
  date_to?: string;
}

export async function listAdminAuditLogs(
  query: AdminAuditLogQuery = {}
): Promise<PaginatedAdminAuditLogResponse> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.page_size) params.set("page_size", String(query.page_size));
  if (query.event_type) params.set("event_type", query.event_type);
  if (query.actor_id) params.set("actor_id", query.actor_id);
  if (query.target_type) params.set("target_type", query.target_type);
  if (query.date_from) params.set("date_from", query.date_from);
  if (query.date_to) params.set("date_to", query.date_to);

  const qs = params.toString() ? `?${params.toString()}` : "";
  const response = await apiClient<PaginatedAdminAuditLogResponse>(`/admin/audit-logs${qs}`);
  return response.data as PaginatedAdminAuditLogResponse;
}

// ==============================================================================
// 6. Operational Platform Settings API
// ==============================================================================

export async function getAdminPlatformSettings(): Promise<AdminPlatformSettingsResponse> {
  const response = await apiClient<AdminPlatformSettingsResponse>("/admin/settings");
  return response.data as AdminPlatformSettingsResponse;
}
