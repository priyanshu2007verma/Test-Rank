/**
 * Frontend Assessment Delivery & Attempt API client service.
 */

import { apiClient } from "@/lib/api-client";
import type {
  AnswerResponse,
  AnswerReviewPayload,
  AnswerSavePayload,
  AttemptDetail,
  AttemptStartResponse,
  AttemptSubmitResponse,
  ResultResponse,
} from "./types";

/**
 * Start a new assessment attempt or resume an active one.
 */
export async function startAttempt(testId: string): Promise<AttemptStartResponse> {
  const response = await apiClient<AttemptStartResponse>(`/tests/${testId}/attempts`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  return response.data as AttemptStartResponse;
}

/**
 * Retrieve active candidate attempt state, questions, and recorded answers.
 */
export async function getAttempt(attemptId: string): Promise<AttemptDetail> {
  const response = await apiClient<AttemptDetail>(`/attempts/${attemptId}`, {
    method: "GET",
  });
  return response.data as AttemptDetail;
}

/**
 * Record or update candidate's chosen answer for a question.
 */
export async function saveAnswer(
  attemptId: string,
  questionId: string,
  payload: AnswerSavePayload
): Promise<AnswerResponse> {
  const response = await apiClient<AnswerResponse>(`/attempts/${attemptId}/answers/${questionId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  return response.data as AnswerResponse;
}

/**
 * Clear candidate's recorded answer for a question.
 */
export async function clearAnswer(attemptId: string, questionId: string): Promise<AnswerResponse> {
  const response = await apiClient<AnswerResponse>(`/attempts/${attemptId}/answers/${questionId}`, {
    method: "DELETE",
  });
  return response.data as AnswerResponse;
}

/**
 * Toggle or set mark-for-review flag on a question.
 */
export async function toggleReview(
  attemptId: string,
  questionId: string,
  payload: AnswerReviewPayload
): Promise<AnswerResponse> {
  const response = await apiClient<AnswerResponse>(
    `/attempts/${attemptId}/answers/${questionId}/review`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
  return response.data as AnswerResponse;
}

/**
 * Finalize assessment attempt and trigger server-side evaluation.
 */
export async function submitAttempt(attemptId: string): Promise<AttemptSubmitResponse> {
  const response = await apiClient<AttemptSubmitResponse>(`/attempts/${attemptId}/submit`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  return response.data as AttemptSubmitResponse;
}

/**
 * Retrieve attempt evaluation result and performance scorecard.
 */
export async function getAttemptResult(attemptId: string): Promise<ResultResponse> {
  const response = await apiClient<ResultResponse>(`/attempts/${attemptId}/result`, {
    method: "GET",
  });
  return response.data as ResultResponse;
}
