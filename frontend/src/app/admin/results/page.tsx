"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useDebounce } from "@/hooks";

import {
  listAdminResults,
  getAdminResultDetail,
  type AdminResultListItem,
  type AdminResultDetailResponse,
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
  FileTextIcon,
  SearchIcon,
  RefreshCwIcon,
  AlertCircleIcon,
  XIcon,
} from "@/components/ui/icons";

function formatSeconds(secs: number): string {
  if (!secs || secs <= 0) return "0s";

  const mins = Math.floor(secs / 60);
  const remainingSecs = secs % 60;

  if (mins === 0) return `${remainingSecs}s`;

  return `${mins}m ${remainingSecs}s`;
}

function formatDate(value: string | null) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString([], {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function AdminResultsPage() {
  const [results, setResults] = useState<AdminResultListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const pageSize = 10;

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);
  const [resultDetail, setResultDetail] = useState<AdminResultDetailResponse | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const fetchResults = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const data = await listAdminResults({
        page,
        page_size: pageSize,
        search: debouncedSearch.trim() || undefined,
        sort_by: "submitted_at",
        sort_dir: "desc",
      });

      setResults(data.items);
      setTotal(data.total);
      setTotalPages(data.total_pages);
    } catch {
      setErrorMsg("Failed to load finalized candidate results.");
    } finally {
      setIsLoading(false);
    }
  }, [page, debouncedSearch]);

  useEffect(() => {
    fetchResults();
  }, [fetchResults]);

  const inspectResult = async (resultId: string) => {
    setSelectedResultId(resultId);
    setResultDetail(null);
    setIsLoadingDetail(true);

    try {
      const detail = await getAdminResultDetail(resultId);
      setResultDetail(detail);
    } catch {
      setResultDetail(null);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const closeDrawer = () => {
    setSelectedResultId(null);
    setResultDetail(null);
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
                Operations / Results
              </div>

              <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Results</h1>

              <p className="mt-1 text-sm text-slate-500">
                Review finalized assessment outcomes and authoritative score records.
              </p>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchResults}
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
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
              Results Directory
            </div>

            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-lg font-semibold text-slate-900">{total.toLocaleString()}</span>

              <span className="text-sm text-slate-500">finalized results</span>
            </div>
          </div>
        </div>

        {/* SEARCH */}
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

          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Clear search
            </button>
          )}
        </div>

        {/* RESULTS TABLE */}
        <div className="overflow-hidden border border-slate-200 bg-white">
          {isLoading ? (
            <div className="space-y-3 p-5">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : results.length === 0 ? (
            <div className="p-10">
              <EmptyState
                icon={FileTextIcon}
                title="No Results Found"
                description="No finalized assessment results match the current search."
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
                      <TableHead className="text-center">Score</TableHead>
                      <TableHead className="text-center">Percentage</TableHead>
                      <TableHead className="text-center">C / I / U</TableHead>
                      <TableHead>Duration</TableHead>
                      <TableHead>Finalized</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {results.map((result) => (
                      <TableRow key={result.result_id} className="hover:bg-slate-50">
                        <TableCell>
                          <div className="font-semibold text-slate-900">{result.student_name}</div>

                          <div className="mt-0.5 text-xs text-slate-400">@{result.username}</div>
                        </TableCell>

                        <TableCell>
                          <div className="max-w-[280px] truncate font-medium text-slate-800">
                            {result.test_title}
                          </div>

                          <div className="mt-0.5 text-xs text-slate-400">
                            {result.subject} · Attempt #{result.attempt_number}
                          </div>
                        </TableCell>

                        <TableCell className="text-center">
                          <div className="font-mono text-xs font-semibold text-slate-800">
                            {result.total_score}
                          </div>

                          <div className="text-[11px] text-slate-400">/ {result.max_score}</div>
                        </TableCell>

                        <TableCell className="text-center">
                          <span className="font-mono text-sm font-semibold text-slate-900">
                            {result.percentage}%
                          </span>
                        </TableCell>

                        <TableCell className="text-center">
                          <div className="font-mono text-xs">
                            <span className="font-semibold text-emerald-700">
                              {result.correct_count}
                            </span>
                            <span className="text-slate-300"> / </span>
                            <span className="font-semibold text-rose-600">
                              {result.incorrect_count}
                            </span>
                            <span className="text-slate-300"> / </span>
                            <span className="text-slate-400">{result.unanswered_count}</span>
                          </div>
                        </TableCell>

                        <TableCell>
                          <span className="font-mono text-xs text-slate-600">
                            {formatSeconds(result.time_taken_seconds)}
                          </span>
                        </TableCell>

                        <TableCell>
                          <div className="text-xs font-medium text-slate-700">
                            {formatDate(result.submitted_at)}
                          </div>

                          <div className="text-[11px] text-slate-400">
                            {new Date(result.submitted_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </div>
                        </TableCell>

                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => inspectResult(result.result_id)}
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
                {results.map((result) => (
                  <div key={result.result_id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900">{result.student_name}</div>

                        <div className="text-xs text-slate-400">@{result.username}</div>
                      </div>

                      <div className="text-right">
                        <div className="text-lg font-semibold text-slate-900">
                          {result.percentage}%
                        </div>

                        <div className="text-[11px] text-slate-400">
                          {result.total_score}/{result.max_score}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="truncate text-sm font-medium text-slate-800">
                        {result.test_title}
                      </div>

                      <div className="mt-1 text-xs text-slate-400">
                        {result.subject} · Attempt #{result.attempt_number}
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-3 border-y border-slate-100 py-3">
                      <div>
                        <div className="text-[10px] uppercase tracking-wide text-slate-400">
                          Correct
                        </div>

                        <div className="mt-1 text-sm font-semibold text-emerald-700">
                          {result.correct_count}
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] uppercase tracking-wide text-slate-400">
                          Incorrect
                        </div>

                        <div className="mt-1 text-sm font-semibold text-rose-600">
                          {result.incorrect_count}
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] uppercase tracking-wide text-slate-400">
                          Duration
                        </div>

                        <div className="mt-1 text-sm text-slate-700">
                          {formatSeconds(result.time_taken_seconds)}
                        </div>
                      </div>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3 w-full"
                      onClick={() => inspectResult(result.result_id)}
                    >
                      Inspect Result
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

      {/* RESULT DETAIL DRAWER */}
      {selectedResultId && (
        <>
          <button
            type="button"
            aria-label="Close result inspection"
            onClick={closeDrawer}
            className="fixed inset-0 z-40 cursor-default bg-slate-950/20 backdrop-blur-[1px]"
          />

          <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-2xl">
            {/* DRAWER HEADER */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                  Result Inspection
                </div>

                <div className="mt-1 text-base font-semibold text-slate-900">
                  Evaluation scorecard
                </div>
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
                  <Skeleton className="h-48 w-full" />
                </div>
              ) : resultDetail ? (
                <div className="p-5">
                  {/* CANDIDATE */}
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-semibold text-slate-950">
                        {resultDetail.student_name}
                      </h2>

                      <div className="mt-1 text-sm text-slate-400">@{resultDetail.username}</div>
                    </div>

                    <Badge variant="success" size="sm" className="font-mono text-[10px]">
                      FINALIZED
                    </Badge>
                  </div>

                  {/* ASSESSMENT */}
                  <div className="mt-6 border-y border-slate-200 py-4">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                      Assessment
                    </div>

                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {resultDetail.test_title}
                    </div>

                    <div className="mt-1 text-xs text-slate-500">
                      {resultDetail.subject} · Attempt #{resultDetail.attempt_number}
                    </div>
                  </div>

                  {/* SCORE */}
                  <div className="grid grid-cols-2 divide-x divide-slate-200 border-b border-slate-200 sm:grid-cols-4">
                    <div className="py-5 pr-4">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                        Percentage
                      </div>

                      <div className="mt-1 text-2xl font-semibold text-slate-950">
                        {resultDetail.percentage}%
                      </div>
                    </div>

                    <div className="py-5 px-4">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                        Score
                      </div>

                      <div className="mt-1 text-xl font-semibold text-slate-950">
                        {resultDetail.total_score}
                      </div>

                      <div className="text-xs text-slate-400">/ {resultDetail.max_score}</div>
                    </div>

                    <div className="py-5 px-4">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                        Duration
                      </div>

                      <div className="mt-1 text-sm font-semibold text-slate-800">
                        {formatSeconds(resultDetail.time_taken_seconds)}
                      </div>
                    </div>

                    <div className="py-5 pl-4">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                        Accuracy
                      </div>

                      <div className="mt-1 text-sm font-semibold text-slate-800">
                        {resultDetail.correct_count} correct
                      </div>

                      <div className="text-xs text-slate-400">
                        {resultDetail.incorrect_count} incorrect · {resultDetail.unanswered_count}{" "}
                        unanswered
                      </div>
                    </div>
                  </div>

                  {/* SCORE BREAKDOWN */}
                  {resultDetail.score_breakdown && (
                    <div className="mt-6">
                      <div className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                        Scoring Breakdown
                      </div>

                      <div className="overflow-hidden border border-slate-200">
                        <pre className="max-h-80 overflow-auto bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-100">
                          {JSON.stringify(resultDetail.score_breakdown, null, 2)}
                        </pre>
                      </div>
                    </div>
                  )}

                  {/* RECORD INFO */}
                  <div className="mt-6 border-t border-slate-200 pt-5">
                    <div className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                      Record
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <div className="text-[10px] uppercase tracking-wide text-slate-400">
                          Finalized
                        </div>

                        <div className="mt-1 text-slate-700">
                          {formatDate(resultDetail.submitted_at)}
                        </div>
                      </div>

                      <div>
                        <div className="text-[10px] uppercase tracking-wide text-slate-400">
                          Attempt
                        </div>

                        <div className="mt-1 text-slate-700">#{resultDetail.attempt_number}</div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-5 text-sm text-slate-500">Could not retrieve result details.</div>
              )}
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
