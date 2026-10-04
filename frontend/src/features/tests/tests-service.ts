/**
 * Frontend Test Management & Assessment Delivery service.
 */

import { apiClient } from "@/lib/api-client";
import type {
  PaginatedTestsAdmin,
  PaginatedTestsCandidate,
  TestAdmin,
  TestCandidateDetail,
  TestCloseResponse,
  TestCreatePayload,
  TestPublishResponse,
  TestQuestionAdmin,
  TestQuestionCreatePayload,
  TestQuestionUpdatePayload,
  TestUpdatePayload,
} from "./types";

export interface AdminTestFilters {
  search?: string;
  subject?: string;
  difficulty?: string;
  status?: string;
  sort_by?: string;
  sort_order?: "asc" | "desc";
  page?: number;
  page_size?: number;
}

export interface CandidateTestFilters {
  search?: string;
  subject?: string;
  page?: number;
  page_size?: number;
}

// ==============================================================================
// Admin Operations
// ==============================================================================

export async function createTest(payload: TestCreatePayload): Promise<TestAdmin> {
  const response = await apiClient<TestAdmin>("/admin/tests", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return response.data as TestAdmin;
}

export async function listAdminTests(filters: AdminTestFilters = {}): Promise<PaginatedTestsAdmin> {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.subject) params.set("subject", filters.subject);
  if (filters.difficulty) params.set("difficulty", filters.difficulty);
  if (filters.status) params.set("status", filters.status);
  if (filters.sort_by) params.set("sort_by", filters.sort_by);
  if (filters.sort_order) params.set("sort_order", filters.sort_order);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.page_size) params.set("page_size", String(filters.page_size));

  const qs = params.toString();
  const path = qs ? `/admin/tests?${qs}` : "/admin/tests";

  const response = await apiClient<PaginatedTestsAdmin>(path, {
    method: "GET",
  });
  return response.data as PaginatedTestsAdmin;
}

export async function getAdminTest(testId: string): Promise<TestAdmin> {
  const response = await apiClient<TestAdmin>(`/admin/tests/${testId}`, {
    method: "GET",
  });
  return response.data as TestAdmin;
}

export async function updateTest(testId: string, payload: TestUpdatePayload): Promise<TestAdmin> {
  const response = await apiClient<TestAdmin>(`/admin/tests/${testId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return response.data as TestAdmin;
}

export async function deleteTest(
  testId: string,
  permanent: boolean = false
): Promise<{ id: string }> {
  const path = permanent ? `/admin/tests/${testId}?permanent=true` : `/admin/tests/${testId}`;
  const response = await apiClient<{ id: string }>(path, {
    method: "DELETE",
  });
  return response.data as { id: string };
}

export async function attachQuestionToTest(
  testId: string,
  payload: TestQuestionCreatePayload
): Promise<TestQuestionAdmin> {
  const response = await apiClient<TestQuestionAdmin>(`/admin/tests/${testId}/questions`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return response.data as TestQuestionAdmin;
}

export async function listTestQuestions(testId: string): Promise<TestQuestionAdmin[]> {
  const response = await apiClient<TestQuestionAdmin[]>(`/admin/tests/${testId}/questions`, {
    method: "GET",
  });
  return response.data as TestQuestionAdmin[];
}

export async function updateTestQuestion(
  testId: string,
  testQuestionId: string,
  payload: TestQuestionUpdatePayload
): Promise<TestQuestionAdmin> {
  const response = await apiClient<TestQuestionAdmin>(
    `/admin/tests/${testId}/questions/${testQuestionId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
  return response.data as TestQuestionAdmin;
}

export async function removeTestQuestion(
  testId: string,
  testQuestionId: string
): Promise<{ test_id: string; removed_id: string }> {
  const response = await apiClient<{ test_id: string; removed_id: string }>(
    `/admin/tests/${testId}/questions/${testQuestionId}`,
    {
      method: "DELETE",
    }
  );
  return response.data as { test_id: string; removed_id: string };
}

export async function reorderTestQuestions(
  testId: string,
  questionIds: string[]
): Promise<TestQuestionAdmin[]> {
  const response = await apiClient<TestQuestionAdmin[]>(
    `/admin/tests/${testId}/questions/reorder`,
    {
      method: "POST",
      body: JSON.stringify({ question_ids: questionIds }),
    }
  );
  return response.data as TestQuestionAdmin[];
}

export async function publishTest(testId: string): Promise<TestPublishResponse> {
  const response = await apiClient<TestPublishResponse>(`/admin/tests/${testId}/publish`, {
    method: "POST",
  });
  return response.data as TestPublishResponse;
}

export async function closeTest(testId: string): Promise<TestCloseResponse> {
  const response = await apiClient<TestCloseResponse>(`/admin/tests/${testId}/close`, {
    method: "POST",
  });
  return response.data as TestCloseResponse;
}

// ==============================================================================
// Candidate Operations
// ==============================================================================

export async function listCandidateTests(
  filters: CandidateTestFilters = {}
): Promise<PaginatedTestsCandidate> {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.subject) params.set("subject", filters.subject);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.page_size) params.set("page_size", String(filters.page_size));

  const qs = params.toString();
  const path = qs ? `/tests?${qs}` : "/tests";

  const response = await apiClient<PaginatedTestsCandidate>(path, {
    method: "GET",
  });
  return response.data as PaginatedTestsCandidate;
}

export async function getCandidateTest(testId: string): Promise<TestCandidateDetail> {
  const response = await apiClient<TestCandidateDetail>(`/tests/${testId}`, {
    method: "GET",
  });
  return response.data as TestCandidateDetail;
}
