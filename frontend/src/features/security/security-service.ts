/**
 * API client service for Admin Security Signals Inspection.
 */

import { apiClient } from "@/lib/api-client";
import type { PaginatedSecuritySignalsResponse, SecuritySignalsQuery } from "./security-types";

export async function listSecuritySignals(
  query: SecuritySignalsQuery = {}
): Promise<PaginatedSecuritySignalsResponse> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.page_size) params.set("page_size", String(query.page_size));
  if (query.signal_type) params.set("signal_type", query.signal_type);
  if (query.actor_id) params.set("actor_id", query.actor_id);
  if (query.target_id) params.set("target_id", query.target_id);

  const qs = params.toString() ? `?${params.toString()}` : "";
  const res = await apiClient<PaginatedSecuritySignalsResponse>(`/admin/security/signals${qs}`);
  return res.data as PaginatedSecuritySignalsResponse;
}
