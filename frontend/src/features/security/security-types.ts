/**
 * TypeScript types for Security Signals Inspection (Module 9F).
 */

export interface SecuritySignalItem {
  id: string;
  event_type: string;
  actor_id: string;
  actor_role: string;
  target_type: string;
  target_id: string;
  ip_address?: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface SecuritySignalSummary {
  total_signals: number;
  signals_by_type: Record<string, number>;
  unique_actors_flagged: number;
}

export interface PaginatedSecuritySignalsResponse {
  items: SecuritySignalItem[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  summary: SecuritySignalSummary;
}

export interface SecuritySignalsQuery {
  page?: number;
  page_size?: number;
  signal_type?: string;
  actor_id?: string;
  target_id?: string;
}
