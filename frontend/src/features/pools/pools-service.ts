/**
 * API client service for Question Pools management (Admin).
 */

import { apiClient } from "@/lib/api-client";
import type { PoolCreatePayload, PoolResponse, PoolValidationResponse } from "./pools-types";

export async function listTestPools(testId: string): Promise<PoolResponse[]> {
  const res = await apiClient<PoolResponse[]>(`/admin/tests/${testId}/pools`);
  return res.data || [];
}

export async function createTestPool(
  testId: string,
  payload: PoolCreatePayload
): Promise<PoolResponse> {
  const res = await apiClient<PoolResponse>(`/admin/tests/${testId}/pools`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.data as PoolResponse;
}

export async function deleteTestPool(testId: string, poolId: string): Promise<void> {
  await apiClient(`/admin/tests/${testId}/pools/${poolId}`, {
    method: "DELETE",
  });
}

export async function validateTestPools(testId: string): Promise<PoolValidationResponse> {
  const res = await apiClient<PoolValidationResponse>(`/admin/tests/${testId}/pools/validate`, {
    method: "POST",
  });
  return res.data as PoolValidationResponse;
}
