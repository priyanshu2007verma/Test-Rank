/**
 * Frontend Question Bank service mediating administrative question operations.
 */

import { apiClient } from "@/lib/api-client";
import type {
  PaginatedQuestions,
  QuestionAdmin,
  QuestionCreatePayload,
  QuestionFilters,
  QuestionUpdatePayload,
} from "./types";

export async function createQuestion(payload: QuestionCreatePayload): Promise<QuestionAdmin> {
  const response = await apiClient<QuestionAdmin>("/questions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return response.data as QuestionAdmin;
}

export async function listQuestions(filters: QuestionFilters = {}): Promise<PaginatedQuestions> {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.subject) params.set("subject", filters.subject);
  if (filters.topic) params.set("topic", filters.topic);
  if (filters.subtopic) params.set("subtopic", filters.subtopic);
  if (filters.difficulty) params.set("difficulty", filters.difficulty);
  if (filters.status) params.set("status", filters.status);
  if (filters.tag) params.set("tag", filters.tag);
  if (filters.sort_by) params.set("sort_by", filters.sort_by);
  if (filters.sort_order) params.set("sort_order", filters.sort_order);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.page_size) params.set("page_size", String(filters.page_size));

  const qs = params.toString();
  const path = qs ? `/questions?${qs}` : "/questions";

  const response = await apiClient<PaginatedQuestions>(path, {
    method: "GET",
  });
  return response.data as PaginatedQuestions;
}

export async function getQuestion(id: string): Promise<QuestionAdmin> {
  const response = await apiClient<QuestionAdmin>(`/questions/${id}`, {
    method: "GET",
  });
  return response.data as QuestionAdmin;
}

export async function updateQuestion(
  id: string,
  payload: QuestionUpdatePayload
): Promise<QuestionAdmin> {
  const response = await apiClient<QuestionAdmin>(`/questions/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return response.data as QuestionAdmin;
}

export async function deleteQuestion(
  id: string,
  permanent: boolean = false
): Promise<{ message: string; id: string }> {
  const path = permanent ? `/questions/${id}?permanent=true` : `/questions/${id}`;
  const response = await apiClient<{ message: string; id: string }>(path, {
    method: "DELETE",
  });
  return response.data as { message: string; id: string };
}

export async function duplicateQuestion(id: string): Promise<QuestionAdmin> {
  const response = await apiClient<QuestionAdmin>(`/questions/${id}/duplicate`, {
    method: "POST",
  });
  return response.data as QuestionAdmin;
}
