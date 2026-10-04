/**
 * API client service for Assessment Leaderboards.
 */

import { apiClient } from "@/lib/api-client";
import type { LeaderboardResponse } from "./leaderboard-types";

export async function getTestLeaderboard(
  testId: string,
  page: number = 1,
  pageSize: number = 20
): Promise<LeaderboardResponse> {
  const res = await apiClient<LeaderboardResponse>(
    `/tests/${testId}/leaderboard?page=${page}&page_size=${pageSize}`
  );
  return res.data as LeaderboardResponse;
}
