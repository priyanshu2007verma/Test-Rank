"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useDebounce } from "@/hooks";

import {
  listAdminAttempts,
  getAdminAttemptDetail,
  type AdminAttemptListItem,
  type AdminAttemptDetailResponse,
} from "@/features/admin-ops";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";

import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";

import {
  ClipboardListIcon,
  SearchIcon,
  RefreshCwIcon,
  AlertCircleIcon,
  XIcon,
} from "@/components/ui/icons";

export default function AdminAttemptsPage() {
  const [attempts, setAttempts] = useState<AdminAttemptListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const pageSize = 10;

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null);
  const [attemptDetail, setAttemptDetail] = useState<AdminAttemptDetailResponse | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const fetchAttempts = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const data = await listAdminAttempts({
        page,
        page_size: pageSize,
        search: debouncedSearch.trim() || undefined,
        status: statusFilter || undefined,
        sort_by: "started_at",
        sort_dir: "desc",
      });

      setAttempts(data.items);
      setTotal(data.total);
      setTotalPages(data.total_pages);
    } catch {
      setErrorMsg("Failed to load candidate assessment attempts.");
    } finally {
      setIsLoading(false);
    }
  }, [page, debouncedSearch, statusFilter]);

  useEffect(() => {
    fetchAttempts();
  }, [fetchAttempts]);

  const inspectAttempt = async (attemptId: string) => {
    setSelectedAttemptId(attemptId);
    setAttemptDetail(null);
    setIsLoadingDetail(true);

    try {
      const detail = await getAdminAttemptDetail(attemptId);
      setAttemptDetail(detail);
    } catch {
      setAttemptDetail(null);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const closeDrawer = () => {
    setSelectedAttemptId(null);
    setAttemptDetail(null);
  };

  const statusVariant = (status: string) => {
    if (status === "SUBMITTED" || status === "AUTO_SUBMITTED") return "success";
    if (status === "IN_PROGRESS") return "warning";
    return "neutral";
  };

  const formatTime = (value: string | null) => {
    if (!value) return "—";

    return new Date(value).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatDate = (value: string | null) => {
    if (!value) return "—";

    return new Date(value).toLocaleDateString([], {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div
      className="min-h-full bg-[#f5f7fa] pb-16"
      style={{
        fontFamily:
          'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      {/* HEADER */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-[1440px] px-5 py-6 sm:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Operations / Attempts
              </div>

              <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
                Assessment Attempts
              </h1>

              <p className="mt-1 text-sm text-slate-500">
                Monitor candidate sessions, submissions, and answer activity.
              </p>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchAttempts}
              disabled={isLoading}
              className="self-start sm:self-auto"
            >
              <RefreshCwIcon size={14} className={isLoading ? "mr-1.5 animate-spin" : "mr-1.5"} />
              Refresh
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-5 py-6 sm:px-8">
        {/* ERROR */}
        {errorMsg && (
          <Alert variant="error" className="mb-5">
            <AlertCircleIcon size={16} />
            <div className="flex-1 text-sm">{errorMsg}</div>

            <Button variant="outline" size="sm" onClick={() => setErrorMsg(null)}>
              Dismiss
            </Button>
          </Alert>
        )}

        {/* DIRECTORY HEADER */}
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
              Attempt Directory
            </div>

            <div className="mt-1 flex items-center gap-2">
              <span className="text-lg font-semibold text-slate-900">{total.toLocaleString()}</span>

              <span className="text-sm text-slate-500">total attempts</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              ["", "All"],
              ["IN_PROGRESS", "In Progress"],
              ["SUBMITTED", "Submitted"],
              ["AUTO_SUBMITTED", "Auto Submitted"],
              ["EXPIRED", "Expired"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setStatusFilter(value);
                  setPage(1);
                }}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                  statusFilter === value
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* FILTER BAR */}
        <div className="mb-5 flex flex-col gap-3 border-y border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <SearchIcon size={15} className="absolute left-3 top-2.5 text-slate-400" />

            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search candidate, username, or assessment..."
              className="w-full rounded-md border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {statusFilter && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("");
                setPage(1);
              }}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Clear filter
            </button>
          )}
        </div>

        {/* TABLE */}
        <div className="overflow-hidden border border-slate-200 bg-white">
          {isLoading ? (
            <div className="space-y-3 p-5">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : attempts.length === 0 ? (
            <div className="p-10">
              <EmptyState
                icon={ClipboardListIcon}
                title="No Assessment Attempts"
                description="No candidate attempts match the current search or status filter."
              />
            </div>
          ) : (
            <>
              {/* DESKTOP */}
              <div className="hidden overflow-x-auto md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Candidate</TableHead>
                      <TableHead>Assessment</TableHead>
                      <TableHead className="text-center">Attempt</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                      <TableHead className="text-center">Result</TableHead>
                      <TableHead>Started</TableHead>
                      <TableHead>Submitted</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {attempts.map((att) => (
                      <TableRow key={att.attempt_id} className="hover:bg-slate-50">
                        <TableCell>
                          <div className="font-semibold text-slate-900">{att.student_name}</div>
                          <div className="mt-0.5 text-xs text-slate-400">@{att.username}</div>
                        </TableCell>

                        <TableCell>
                          <div className="max-w-[280px] truncate font-medium text-slate-800">
                            {att.test_title}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-400">{att.subject}</div>
                        </TableCell>

                        <TableCell className="text-center font-mono text-xs text-slate-500">
                          #{att.attempt_number}
                        </TableCell>

                        <TableCell className="text-center">
                          <Badge
                            variant={statusVariant(att.status)}
                            size="sm"
                            className="font-mono text-[10px]"
                          >
                            {att.status.replaceAll("_", " ")}
                          </Badge>
                        </TableCell>

                        <TableCell className="text-center">
                          {att.percentage !== null ? (
                            <div>
                              <div className="font-semibold text-slate-900">{att.percentage}%</div>

                              {att.score !== null && (
                                <div className="text-[11px] text-slate-400">{att.score} pts</div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </TableCell>

                        <TableCell>
                          <div className="text-xs font-medium text-slate-700">
                            {formatTime(att.started_at)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {formatDate(att.started_at)}
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="text-xs text-slate-600">
                            {formatTime(att.submitted_at)}
                          </div>
                        </TableCell>

                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => inspectAttempt(att.attempt_id)}
                          >
                            Inspect
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* MOBILE */}
              <div className="divide-y divide-slate-200 md:hidden">
                {attempts.map((att) => (
                  <div key={att.attempt_id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">{att.student_name}</div>
                        <div className="text-xs text-slate-400">@{att.username}</div>
                      </div>

                      <Badge
                        variant={statusVariant(att.status)}
                        size="sm"
                        className="shrink-0 font-mono text-[10px]"
                      >
                        {att.status.replaceAll("_", " ")}
                      </Badge>
                    </div>

                    <div className="mt-4">
                      <div className="truncate text-sm font-medium text-slate-800">
                        {att.test_title}
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        {att.subject} · Attempt #{att.attempt_number}
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-3 border-y border-slate-100 py-3">
                      <div>
                        <div className="text-[10px] uppercase tracking-wide text-slate-400">
                          Result
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-900">
                          {att.percentage !== null ? `${att.percentage}%` : "—"}
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] uppercase tracking-wide text-slate-400">
                          Started
                        </div>
                        <div className="mt-1 text-sm text-slate-700">
                          {formatTime(att.started_at)}
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] uppercase tracking-wide text-slate-400">
                          Submitted
                        </div>
                        <div className="mt-1 text-sm text-slate-700">
                          {formatTime(att.submitted_at)}
                        </div>
                      </div>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3 w-full"
                      onClick={() => inspectAttempt(att.attempt_id)}
                    >
                      Inspect Attempt
                    </Button>
                  </div>
                ))}
              </div>
            </>
          )}

          {!isLoading && totalPages > 0 && (
            <div className="border-t border-slate-200 bg-slate-50 px-4 py-3">
              <Pagination
                currentPage={page}
                totalPages={totalPages || 1}
                onPageChange={setPage}
                totalItems={total}
                pageSize={pageSize}
              />
            </div>
          )}
        </div>
      </div>

      {/* DRAWER */}
      {selectedAttemptId && (
        <>
          <button
            type="button"
            aria-label="Close attempt inspection"
            onClick={closeDrawer}
            className="fixed inset-0 z-40 cursor-default bg-slate-950/20 backdrop-blur-[1px]"
          />

          <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-2xl">
            {/* DRAWER HEADER */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                  Attempt Inspection
                </div>

                <div className="mt-1 text-base font-semibold text-slate-900">Session record</div>
              </div>

              <button
                type="button"
                onClick={closeDrawer}
                className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
              >
                <XIcon size={18} />
              </button>
            </div>

            {/* DRAWER CONTENT */}
            <div className="flex-1 overflow-y-auto">
              {isLoadingDetail ? (
                <div className="space-y-4 p-5">
                  <Skeleton className="h-20 w-full" />
                  <Skeleton className="h-28 w-full" />
                  <Skeleton className="h-64 w-full" />
                </div>
              ) : attemptDetail ? (
                <div className="p-5">
                  {/* IDENTITY */}
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-semibold text-slate-950">
                        {attemptDetail.student_name}
                      </h2>

                      <div className="mt-1 text-sm text-slate-400">@{attemptDetail.username}</div>
                    </div>

                    <Badge
                      variant={statusVariant(attemptDetail.status)}
                      size="sm"
                      className="font-mono text-[10px]"
                    >
                      {attemptDetail.status.replaceAll("_", " ")}
                    </Badge>
                  </div>

                  {/* ASSESSMENT */}
                  <div className="mt-6 border-y border-slate-200 py-4">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                      Assessment
                    </div>

                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {attemptDetail.test_title}
                    </div>

                    <div className="mt-1 text-xs text-slate-500">
                      {attemptDetail.subject} · Attempt #{attemptDetail.attempt_number}
                    </div>
                  </div>

                  {/* STATS */}
                  <div className="grid grid-cols-2 divide-x divide-slate-200 border-b border-slate-200">
                    <div className="py-5 pr-5">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                        Result
                      </div>

                      <div className="mt-1 text-2xl font-semibold text-slate-950">
                        {attemptDetail.percentage !== null ? `${attemptDetail.percentage}%` : "—"}
                      </div>

                      {attemptDetail.score !== null && (
                        <div className="mt-1 text-xs text-slate-500">
                          {attemptDetail.score} points
                        </div>
                      )}
                    </div>

                    <div className="py-5 pl-5">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                        Response Progress
                      </div>

                      <div className="mt-1 text-2xl font-semibold text-slate-950">
                        {attemptDetail.answered_count}/{attemptDetail.total_questions}
                      </div>

                      <div className="mt-1 text-xs text-slate-500">
                        {attemptDetail.marked_for_review_count} marked for review
                      </div>
                    </div>
                  </div>

                  {/* ANSWERS */}
                  <div className="mt-6">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                        Question Activity
                      </div>

                      <div className="text-xs text-slate-400">
                        {attemptDetail.answers.length} records
                      </div>
                    </div>

                    <div className="overflow-hidden border border-slate-200">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-12">#</TableHead>
                            <TableHead>Question</TableHead>
                            <TableHead>Selection</TableHead>
                            <TableHead className="text-center">Flag</TableHead>
                          </TableRow>
                        </TableHeader>

                        <TableBody>
                          {attemptDetail.answers.map((ans) => (
                            <TableRow key={ans.question_id}>
                              <TableCell className="font-mono text-xs font-semibold text-slate-400">
                                {ans.sequence_order}
                              </TableCell>

                              <TableCell className="max-w-[220px]">
                                <div className="truncate text-xs font-medium text-slate-800">
                                  {ans.question_text_preview}
                                </div>
                              </TableCell>

                              <TableCell>
                                {ans.selected_answer ? (
                                  <span className="font-mono text-xs font-semibold text-slate-700">
                                    {ans.selected_answer}
                                  </span>
                                ) : (
                                  <span className="text-xs italic text-slate-400">Unanswered</span>
                                )}
                              </TableCell>

                              <TableCell className="text-center">
                                {ans.is_marked_for_review ? (
                                  <Badge variant="warning" size="sm" className="text-[10px]">
                                    Flag
                                  </Badge>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-5 text-sm text-slate-500">
                  Could not retrieve attempt details.
                </div>
              )}
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
