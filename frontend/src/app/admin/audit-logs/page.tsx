"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";

import { listAdminAuditLogs, type AdminAuditLogListItem } from "@/features/admin-ops";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";

import {
  ShieldIcon,
  SearchIcon,
  RefreshCwIcon,
  AlertCircleIcon,
  XIcon,
  CheckCircleIcon,
} from "@/components/ui/icons";

function formatTimestamp(value: string) {
  const date = new Date(value);

  return {
    date: date.toLocaleDateString([], {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }),
    time: date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
    full: date.toLocaleString(),
  };
}

function eventTone(eventType: string) {
  const value = eventType.toUpperCase();

  if (value.includes("LOGIN") || value.includes("AUTH") || value.includes("SESSION")) {
    return {
      dot: "bg-blue-500",
      badge: "info" as const,
      background: "bg-blue-50",
      text: "text-blue-700",
    };
  }

  if (
    value.includes("SECURITY") ||
    value.includes("BLOCK") ||
    value.includes("FAIL") ||
    value.includes("DENIED")
  ) {
    return {
      dot: "bg-red-500",
      badge: "danger" as const,
      background: "bg-red-50",
      text: "text-red-700",
    };
  }

  if (value.includes("CREATE") || value.includes("PUBLISH") || value.includes("ENABLE")) {
    return {
      dot: "bg-emerald-500",
      badge: "success" as const,
      background: "bg-emerald-50",
      text: "text-emerald-700",
    };
  }

  if (value.includes("DELETE") || value.includes("CLOSE") || value.includes("DISABLE")) {
    return {
      dot: "bg-amber-500",
      badge: "neutral" as const,
      background: "bg-amber-50",
      text: "text-amber-700",
    };
  }

  return {
    dot: "bg-slate-400",
    badge: "neutral" as const,
    background: "bg-slate-50",
    text: "text-slate-700",
  };
}

function getActorInitial(actorId: string) {
  return actorId?.slice(0, 1).toUpperCase() || "A";
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AdminAuditLogListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const pageSize = 20;

  const [eventTypeFilter, setEventTypeFilter] = useState("");
  const [actorFilter, setActorFilter] = useState("");
  const [targetTypeFilter, setTargetTypeFilter] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedLog, setSelectedLog] = useState<AdminAuditLogListItem | null>(null);

  const fetchLogs = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const data = await listAdminAuditLogs({
        page,
        page_size: pageSize,
        event_type: eventTypeFilter.trim() || undefined,
        actor_id: actorFilter.trim() || undefined,
        target_type: targetTypeFilter.trim() || undefined,
      });

      setLogs(data.items);
      setTotal(data.total);
      setTotalPages(data.total_pages);
    } catch {
      setErrorMsg("Failed to load immutable audit log records.");
    } finally {
      setIsLoading(false);
    }
  }, [page, eventTypeFilter, actorFilter, targetTypeFilter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const activeFilters = useMemo(
    () =>
      [
        eventTypeFilter
          ? {
              label: "Event",
              value: eventTypeFilter,
              clear: () => {
                setEventTypeFilter("");
                setPage(1);
              },
            }
          : null,
        actorFilter
          ? {
              label: "Actor",
              value: actorFilter,
              clear: () => {
                setActorFilter("");
                setPage(1);
              },
            }
          : null,
        targetTypeFilter
          ? {
              label: "Target",
              value: targetTypeFilter,
              clear: () => {
                setTargetTypeFilter("");
                setPage(1);
              },
            }
          : null,
      ].filter(Boolean) as {
        label: string;
        value: string;
        clear: () => void;
      }[],
    [eventTypeFilter, actorFilter, targetTypeFilter]
  );

  const clearFilters = () => {
    setEventTypeFilter("");
    setActorFilter("");
    setTargetTypeFilter("");
    setPage(1);
  };

  return (
    <div
      className="min-h-full pb-16"
      style={{
        fontFamily:
          'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      <div className="space-y-7">
        {/* ================================================================ */}
        {/* HEADER                                                           */}
        {/* ================================================================ */}

        <header className="flex flex-col gap-5 border-b border-slate-200 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-600">
              <ShieldIcon size={13} />
              Governance / Audit Trail
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              Audit Logs
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Immutable operational records for administrative actions, candidate activity, and
              security events.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchLogs}
            disabled={isLoading}
            className="w-fit"
          >
            <RefreshCwIcon size={14} className={isLoading ? "mr-2 animate-spin" : "mr-2"} />
            Refresh Trail
          </Button>
        </header>

        {/* ================================================================ */}
        {/* ERROR                                                            */}
        {/* ================================================================ */}

        {errorMsg && (
          <Alert variant="error">
            <AlertCircleIcon size={16} />

            <div className="flex-1 text-sm">{errorMsg}</div>

            <Button variant="outline" size="sm" onClick={() => setErrorMsg(null)}>
              Dismiss
            </Button>
          </Alert>
        )}

        {/* ================================================================ */}
        {/* GOVERNANCE SNAPSHOT                                              */}
        {/* ================================================================ */}

        <section className="grid gap-4 lg:grid-cols-[1.3fr_1fr_1fr]">
          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 p-6 text-white">
            <div className="absolute right-0 top-0 h-36 w-36 translate-x-1/3 -translate-y-1/3 rounded-full border-[20px] border-slate-800" />

            <div className="relative">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                  Governance Record
                </span>

                <ShieldIcon size={17} className="text-blue-400" />
              </div>

              <div className="mt-6 flex items-end gap-3">
                <span className="text-5xl font-semibold tracking-[-0.04em]">{total}</span>

                <span className="mb-2 text-sm text-slate-400">total events</span>
              </div>

              <div className="mt-5 flex items-center gap-2 text-xs text-slate-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Audit trail available
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400">
              Current View
            </div>

            <div className="mt-6 text-4xl font-semibold tracking-tight text-slate-950">
              {logs.length}
            </div>

            <p className="mt-2 text-xs text-slate-500">Events on this page</p>

            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-600"
                style={{
                  width: `${total > 0 ? Math.min(100, (logs.length / total) * 100) : 0}%`,
                }}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400">
              Filters
            </div>

            <div className="mt-6 text-4xl font-semibold tracking-tight text-slate-950">
              {activeFilters.length}
            </div>

            <p className="mt-2 text-xs text-slate-500">
              Active filter{activeFilters.length === 1 ? "" : "s"}
            </p>

            {activeFilters.length > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-5 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Clear all filters
              </button>
            )}
          </div>
        </section>

        {/* ================================================================ */}
        {/* FILTER WORKSPACE                                                 */}
        {/* ================================================================ */}

        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Audit trail filters</h2>

                <p className="text-xs text-slate-500">
                  Narrow the operational record by event, actor, or target.
                </p>
              </div>

              {activeFilters.length > 0 && (
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-blue-600">
                  Filtered view
                </span>
              )}
            </div>
          </div>

          <div className="grid gap-3 p-5 lg:grid-cols-[1.4fr_1fr_1fr_auto]">
            <div className="relative">
              <SearchIcon size={15} className="absolute left-3 top-3 text-slate-400" />

              <input
                type="text"
                placeholder="Event type e.g. TEST_PUBLISHED"
                value={eventTypeFilter}
                onChange={(event) => {
                  setEventTypeFilter(event.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-50"
              />
            </div>

            <input
              type="text"
              placeholder="Actor ID"
              value={actorFilter}
              onChange={(event) => {
                setActorFilter(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-50"
            />

            <input
              type="text"
              placeholder="Target type"
              value={targetTypeFilter}
              onChange={(event) => {
                setTargetTypeFilter(event.target.value);
                setPage(1);
              }}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-50"
            />

            <Button
              variant="outline"
              size="sm"
              onClick={clearFilters}
              disabled={activeFilters.length === 0}
              className="h-10"
            >
              Clear
            </Button>
          </div>

          {activeFilters.length > 0 && (
            <div className="flex flex-wrap gap-2 border-t border-slate-100 px-5 py-3">
              {activeFilters.map((filter) => (
                <button
                  type="button"
                  key={`${filter.label}-${filter.value}`}
                  onClick={filter.clear}
                  className="group flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-[11px] font-medium text-blue-700 transition hover:border-blue-200 hover:bg-blue-100"
                >
                  <span className="text-blue-400">{filter.label}</span>
                  <span className="max-w-[180px] truncate">{filter.value}</span>
                  <XIcon size={12} className="text-blue-400 transition group-hover:text-blue-700" />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* ================================================================ */}
        {/* AUDIT RECORD                                                     */}
        {/* ================================================================ */}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Event stream</h2>

              <p className="mt-0.5 text-xs text-slate-500">Chronological operational record.</p>
            </div>

            {isLoading && <RefreshCwIcon size={14} className="animate-spin text-slate-400" />}
          </div>

          {isLoading ? (
            <div className="space-y-3 p-5">
              {[1, 2, 3, 4, 5, 6].map((item) => (
                <Skeleton key={item} className="h-16 w-full" />
              ))}
            </div>
          ) : logs.length === 0 ? (
            <EmptyState
              icon={ShieldIcon}
              title="No Audit Events Found"
              description="No audit events match the current filters."
            />
          ) : (
            <>
              {/* Desktop */}
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[1050px] text-left">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                      <th className="px-5 py-3">Event</th>
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3">Target</th>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-5 py-3 text-right">Record</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {logs.map((log) => {
                      const tone = eventTone(log.event_type);
                      const timestamp = formatTimestamp(log.created_at);

                      return (
                        <tr key={log.id} className="group transition-colors hover:bg-slate-50">
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${tone.dot}`} />

                              <div className="min-w-0">
                                <div className="font-mono text-xs font-semibold text-slate-900">
                                  {log.event_type}
                                </div>

                                <div className="mt-1 text-[10px] text-slate-400">Audit event</div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-4">
                            <div className="text-xs font-medium text-slate-700">
                              {timestamp.date}
                            </div>

                            <div className="mt-1 font-mono text-[10px] text-slate-400">
                              {timestamp.time}
                            </div>
                          </td>

                          <td className="px-4 py-4">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">
                                {getActorInitial(log.actor_id)}
                              </div>

                              <div className="min-w-0">
                                <div className="max-w-[170px] truncate font-mono text-xs font-semibold text-slate-800">
                                  {log.actor_id}
                                </div>

                                <div className="mt-1">
                                  <Badge
                                    variant={log.actor_role === "ROLE_ADMIN" ? "info" : "neutral"}
                                    size="sm"
                                  >
                                    {log.actor_role}
                                  </Badge>
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-4">
                            {log.target_type ? (
                              <div>
                                <div className="text-xs font-medium text-slate-700">
                                  {log.target_type}
                                </div>

                                <div className="mt-1 font-mono text-[10px] text-slate-400">
                                  {log.target_id ? `${log.target_id.slice(0, 8)}...` : "N/A"}
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">No target</span>
                            )}
                          </td>

                          <td className="px-4 py-4">
                            <div className="flex items-center gap-2">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  log.ip_address ? "bg-slate-400" : "bg-emerald-500"
                                }`}
                              />

                              <span className="font-mono text-[11px] text-slate-500">
                                {log.ip_address || "internal"}
                              </span>
                            </div>
                          </td>

                          <td className="px-5 py-4 text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedLog(log)}
                              className="opacity-70 transition-opacity group-hover:opacity-100"
                            >
                              Inspect
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile */}
              <div className="divide-y divide-slate-100 lg:hidden">
                {logs.map((log) => {
                  const tone = eventTone(log.event_type);
                  const timestamp = formatTimestamp(log.created_at);

                  return (
                    <button
                      key={log.id}
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      className="block w-full text-left transition-colors hover:bg-slate-50"
                    >
                      <div className="p-4">
                        <div className="flex items-start gap-3">
                          <span
                            className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${tone.dot}`}
                          />

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="font-mono text-xs font-semibold text-slate-900">
                                  {log.event_type}
                                </p>

                                <p className="mt-1 text-[10px] text-slate-400">
                                  {timestamp.date} · {timestamp.time}
                                </p>
                              </div>

                              <span className="text-[10px] font-semibold text-blue-600">
                                Inspect
                              </span>
                            </div>

                            <div className="mt-4 grid grid-cols-2 gap-3">
                              <div>
                                <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                                  Actor
                                </span>

                                <p className="mt-1 truncate font-mono text-[11px] text-slate-700">
                                  {log.actor_id}
                                </p>
                              </div>

                              <div>
                                <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                                  Target
                                </span>

                                <p className="mt-1 truncate text-[11px] text-slate-700">
                                  {log.target_type || "No target"}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Pagination */}
              {totalPages > 0 && (
                <div className="border-t border-slate-200 bg-slate-50/50 p-3">
                  <Pagination
                    currentPage={page}
                    totalPages={totalPages || 1}
                    onPageChange={(nextPage) => setPage(nextPage)}
                    totalItems={total}
                    pageSize={pageSize}
                  />
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* ================================================================ */}
      {/* INSPECTOR DRAWER                                                 */}
      {/* ================================================================ */}

      {selectedLog && (
        <>
          <button
            type="button"
            aria-label="Close audit event inspector"
            onClick={() => setSelectedLog(null)}
            className="fixed inset-0 z-40 cursor-default bg-slate-950/30 backdrop-blur-[1px]"
          />

          <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl">
            {/* Drawer Header */}
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-5">
              <div className="min-w-0 pr-5">
                <div className="mb-2 flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100">
                    <ShieldIcon size={15} className="text-slate-700" />
                  </div>

                  <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-blue-600">
                    Event Inspector
                  </span>
                </div>

                <h2 className="break-all font-mono text-sm font-semibold text-slate-950">
                  {selectedLog.event_type}
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Complete sanitized metadata for this audit event.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <XIcon size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <div className="space-y-6 p-5">
                {/* Event identity */}
                <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                      Event identity
                    </span>

                    <CheckCircleIcon size={15} className="text-emerald-500" />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                        Event Type
                      </span>

                      <p className="mt-1 break-all font-mono text-xs font-semibold text-slate-900">
                        {selectedLog.event_type}
                      </p>
                    </div>

                    <div>
                      <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                        Timestamp
                      </span>

                      <p className="mt-1 font-mono text-xs text-slate-700">
                        {formatTimestamp(selectedLog.created_at).full}
                      </p>
                    </div>

                    <div>
                      <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                        Actor
                      </span>

                      <p className="mt-1 break-all font-mono text-xs font-medium text-slate-800">
                        {selectedLog.actor_id}
                      </p>

                      <div className="mt-2">
                        <Badge
                          variant={selectedLog.actor_role === "ROLE_ADMIN" ? "info" : "neutral"}
                          size="sm"
                        >
                          {selectedLog.actor_role}
                        </Badge>
                      </div>
                    </div>

                    <div>
                      <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                        Source
                      </span>

                      <p className="mt-1 font-mono text-xs text-slate-700">
                        {selectedLog.ip_address || "internal"}
                      </p>
                    </div>
                  </div>
                </section>

                {/* Target */}
                <section className="rounded-xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-100 px-4 py-3">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                      Target entity
                    </span>
                  </div>

                  <div className="p-4">
                    {selectedLog.target_type ? (
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-600">
                          ID
                        </div>

                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-800">
                            {selectedLog.target_type}
                          </p>

                          <p className="mt-1 break-all font-mono text-[11px] text-slate-400">
                            {selectedLog.target_id || "N/A"}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-400">This event has no target entity.</p>
                    )}
                  </div>
                </section>

                {/* Metadata */}
                <section>
                  <div className="mb-2 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">Payload metadata</h3>

                      <p className="mt-0.5 text-xs text-slate-500">Sanitized event payload.</p>
                    </div>

                    <span className="rounded-full bg-slate-100 px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                      JSON
                    </span>
                  </div>

                  <pre className="max-h-[420px] overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-[11px] leading-5 text-slate-200">
                    {JSON.stringify(selectedLog.metadata_json, null, 2)}
                  </pre>
                </section>
              </div>
            </div>

            <div className="border-t border-slate-200 bg-white p-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedLog(null)}
                className="w-full"
              >
                Close Inspector
              </Button>
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
