"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";

import { useDebounce } from "@/hooks";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert } from "@/components/ui/alert";
import { Pagination } from "@/components/ui/pagination";

import {
  PlusIcon,
  SearchIcon,
  EditIcon,
  TrashIcon,
  LockIcon,
  LayersIcon,
  RefreshCwIcon,
  FilterIcon,
} from "@/components/ui/icons";

import { listAdminTests, publishTest } from "@/features/tests/tests-service";

import type { TestAdmin, TestDifficulty, TestStatus } from "@/features/tests/types";

import { DeleteTestModal } from "@/features/tests/components/DeleteTestModal";
import { CloseTestModal } from "@/features/tests/components/CloseTestModal";

import { normalizeError } from "@/lib/error-utils";

export default function TestsCatalogPage() {
  const [tests, setTests] = useState<TestAdmin[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);

  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);

  const [statusFilter, setStatusFilter] = useState<TestStatus | "ALL">("ALL");

  const [difficultyFilter, setDifficultyFilter] = useState<TestDifficulty | "ALL">("ALL");

  const [subjectFilter, setSubjectFilter] = useState("");

  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Modals
  const [testToDelete, setTestToDelete] = useState<TestAdmin | null>(null);

  const [testToClose, setTestToClose] = useState<TestAdmin | null>(null);

  const fetchTests = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setServerErrors([]);

    try {
      const resp = await listAdminTests({
        search: debouncedSearch.trim() || undefined,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        difficulty: difficultyFilter === "ALL" ? undefined : difficultyFilter,
        subject: subjectFilter.trim() || undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: pageSize,
      });

      setTests(resp.items);
      setTotalCount(resp.total);
      setTotalPages(resp.total_pages);
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to load assessments.");

      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setIsLoading(false);
    }
  }, [
    debouncedSearch,
    statusFilter,
    difficultyFilter,
    subjectFilter,
    sortBy,
    sortOrder,
    page,
    pageSize,
  ]);

  useEffect(() => {
    fetchTests();
  }, [fetchTests]);

  const handleTestDeleted = (deletedId: string) => {
    setTests((prev) => prev.filter((test) => test.id !== deletedId));

    setTotalCount((prev) => Math.max(0, prev - 1));
  };

  const handleTestClosed = (closedId: string) => {
    setTests((prev) =>
      prev.map((test) => (test.id === closedId ? { ...test, status: "CLOSED" } : test))
    );
  };

  const handlePublish = async (test: TestAdmin) => {
    if (publishingId) return;

    const confirmed = window.confirm(
      `Publish "${test.title}"?\n\nOnce published, candidates may be able to access this assessment according to its availability and visibility rules.`
    );

    if (!confirmed) return;

    setPublishError(null);
    setPublishingId(test.id);

    try {
      const response = await publishTest(test.id);

      setTests((prev) =>
        prev.map((item) =>
          item.id === test.id
            ? {
                ...item,
                status: response.status === "PUBLISHED" ? response.status : "PUBLISHED",
              }
            : item
        )
      );
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to publish assessment.");

      setPublishError(normalized.message);
    } finally {
      setPublishingId(null);
    }
  };

  const getStatusBadge = (status: TestStatus) => {
    switch (status) {
      case "DRAFT":
        return (
          <Badge variant="draft" size="sm">
            DRAFT
          </Badge>
        );

      case "PUBLISHED":
        return (
          <Badge variant="published" size="sm">
            PUBLISHED
          </Badge>
        );

      case "CLOSED":
        return (
          <Badge variant="closed" size="sm">
            CLOSED
          </Badge>
        );

      default:
        return null;
    }
  };

  const getDifficultyBadge = (difficulty: TestDifficulty) => {
    switch (difficulty) {
      case "EASY":
        return (
          <Badge variant="easy" size="sm">
            EASY
          </Badge>
        );

      case "MEDIUM":
        return (
          <Badge variant="medium" size="sm">
            MEDIUM
          </Badge>
        );

      case "HARD":
        return (
          <Badge variant="hard" size="sm">
            HARD
          </Badge>
        );

      case "MIXED":
        return (
          <Badge variant="mixed" size="sm">
            MIXED
          </Badge>
        );

      default:
        return null;
    }
  };

  const renderDesktopActions = (test: TestAdmin) => {
    const isPublishing = publishingId === test.id;

    return (
      <div className="flex items-center justify-end gap-1.5">
        <Link href={`/admin/tests/${test.id}/edit`}>
          <Button
            variant="outline"
            size="sm"
            className="h-8 px-2.5 text-[10px]"
            title={test.status === "DRAFT" ? "Edit Assessment" : "View Configuration"}
          >
            <EditIcon size={13} className="mr-1.5" />
            {test.status === "DRAFT" ? "Edit" : "View"}
          </Button>
        </Link>

        <Link href={`/admin/tests/${test.id}/preview`}>
          <Button variant="outline" size="sm" className="h-8 px-2.5 text-[10px]">
            Preview
          </Button>
        </Link>

        {test.status === "DRAFT" && (
          <Button
            variant="primary"
            size="sm"
            className="h-8 px-2.5 text-[10px]"
            onClick={() => handlePublish(test)}
            disabled={isPublishing || publishingId !== null}
          >
            {isPublishing ? (
              <>
                <RefreshCwIcon size={12} className="mr-1.5 animate-spin" />
                Publishing
              </>
            ) : (
              "Publish"
            )}
          </Button>
        )}

        {test.status === "PUBLISHED" && (
          <Button
            variant="outline"
            size="sm"
            className="h-8 border-amber-200 px-2.5 text-[10px] text-amber-700 hover:bg-amber-50"
            onClick={() => setTestToClose(test)}
          >
            <LockIcon size={12} className="mr-1.5" />
            Close
          </Button>
        )}

        {test.status === "DRAFT" && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-[10px] text-red-500 hover:bg-red-50 hover:text-red-700"
            title="Delete Assessment Draft"
            onClick={() => setTestToDelete(test)}
          >
            <TrashIcon size={13} className="mr-1.5" />
            Delete
          </Button>
        )}
      </div>
    );
  };

  const renderMobileActions = (test: TestAdmin) => {
    const isPublishing = publishingId === test.id;

    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <Link href={`/admin/tests/${test.id}/edit`}>
          <Button variant="outline" size="sm" className="h-8 px-2.5 text-[10px]">
            <EditIcon size={12} className="mr-1.5" />
            {test.status === "DRAFT" ? "Edit" : "View"}
          </Button>
        </Link>

        <Link href={`/admin/tests/${test.id}/preview`}>
          <Button variant="outline" size="sm" className="h-8 px-2.5 text-[10px]">
            Preview
          </Button>
        </Link>

        {test.status === "DRAFT" && (
          <Button
            variant="primary"
            size="sm"
            className="h-8 px-2.5 text-[10px]"
            onClick={() => handlePublish(test)}
            disabled={isPublishing || publishingId !== null}
          >
            {isPublishing ? "Publishing..." : "Publish"}
          </Button>
        )}

        {test.status === "PUBLISHED" && (
          <Button
            variant="outline"
            size="sm"
            className="h-8 border-amber-200 px-2.5 text-[10px] text-amber-700"
            onClick={() => setTestToClose(test)}
          >
            <LockIcon size={12} className="mr-1.5" />
            Close
          </Button>
        )}

        {test.status === "DRAFT" && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2.5 text-[10px] text-red-500 hover:bg-red-50"
            onClick={() => setTestToDelete(test)}
          >
            <TrashIcon size={12} className="mr-1.5" />
            Delete
          </Button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-8 pb-16">
      {/* =========================================================
          PAGE HEADER
      ========================================================= */}

      <header className="flex flex-col gap-6 border-b border-slate-200 pb-7 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400">
            Workspace / Assessments
          </p>

          <h1 className="text-[30px] font-semibold tracking-[-0.035em] text-slate-950">
            Assessments
          </h1>

          <p className="mt-2 max-w-2xl text-[13px] leading-6 text-slate-500">
            Create, configure, publish, and manage examination lifecycles from one workspace.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchTests}
            disabled={isLoading}
            className="h-9"
          >
            <RefreshCwIcon size={14} className={isLoading ? "mr-1.5 animate-spin" : "mr-1.5"} />
            Refresh
          </Button>

          <Link href="/admin/tests/new">
            <Button variant="primary" size="sm" className="h-9">
              <PlusIcon size={14} className="mr-1.5" />
              Create Assessment
            </Button>
          </Link>
        </div>
      </header>

      {/* =========================================================
          ERROR
      ========================================================= */}

      {errorMsg && (
        <Alert variant="error" title="Unable to load assessments">
          <p>{errorMsg}</p>

          {serverErrors.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
              {serverErrors.map((error, index) => (
                <li key={index}>{error}</li>
              ))}
            </ul>
          )}

          <div className="mt-3">
            <Button variant="outline" size="sm" onClick={fetchTests}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {publishError && (
        <Alert variant="error" title="Unable to publish assessment">
          <div className="flex items-center justify-between gap-4">
            <p>{publishError}</p>

            <button
              type="button"
              onClick={() => setPublishError(null)}
              className="shrink-0 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Dismiss
            </button>
          </div>
        </Alert>
      )}

      {/* =========================================================
          CATALOG SUMMARY
      ========================================================= */}

      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
              Assessment Catalog
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Manage the complete examination inventory.
            </p>
          </div>

          {!isLoading && (
            <span className="font-mono text-[10px] text-slate-400">
              {totalCount.toLocaleString()} total
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 border-y border-slate-200 sm:grid-cols-4 sm:divide-y-0">
          <button
            type="button"
            onClick={() => {
              setStatusFilter("ALL");
              setPage(1);
            }}
            className={`group px-5 py-5 text-left transition-colors hover:bg-white ${
              statusFilter === "ALL" ? "bg-white" : "bg-transparent"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.17em] text-slate-400">
                All
              </span>

              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  statusFilter === "ALL" ? "bg-blue-600" : "bg-slate-200"
                }`}
              />
            </div>

            <div className="mt-3 font-mono text-2xl font-semibold tracking-tight text-slate-950">
              {isLoading ? "—" : totalCount}
            </div>

            <p className="mt-1 text-[10px] text-slate-400">All assessments</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("DRAFT");
              setPage(1);
            }}
            className={`group px-5 py-5 text-left transition-colors hover:bg-white ${
              statusFilter === "DRAFT" ? "bg-white" : "bg-transparent"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.17em] text-slate-400">
                Draft
              </span>

              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  statusFilter === "DRAFT" ? "bg-slate-900" : "bg-slate-200"
                }`}
              />
            </div>

            <div className="mt-3 font-mono text-2xl font-semibold tracking-tight text-slate-950">
              {isLoading ? "—" : tests.filter((test) => test.status === "DRAFT").length}
            </div>

            <p className="mt-1 text-[10px] text-slate-400">Work in progress</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("PUBLISHED");
              setPage(1);
            }}
            className={`group px-5 py-5 text-left transition-colors hover:bg-white ${
              statusFilter === "PUBLISHED" ? "bg-white" : "bg-transparent"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.17em] text-slate-400">
                Published
              </span>

              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  statusFilter === "PUBLISHED" ? "bg-emerald-500" : "bg-slate-200"
                }`}
              />
            </div>

            <div className="mt-3 font-mono text-2xl font-semibold tracking-tight text-slate-950">
              {isLoading ? "—" : tests.filter((test) => test.status === "PUBLISHED").length}
            </div>

            <p className="mt-1 text-[10px] text-slate-400">Available to candidates</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("CLOSED");
              setPage(1);
            }}
            className={`group px-5 py-5 text-left transition-colors hover:bg-white ${
              statusFilter === "CLOSED" ? "bg-white" : "bg-transparent"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.17em] text-slate-400">
                Closed
              </span>

              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  statusFilter === "CLOSED" ? "bg-slate-500" : "bg-slate-200"
                }`}
              />
            </div>

            <div className="mt-3 font-mono text-2xl font-semibold tracking-tight text-slate-950">
              {isLoading ? "—" : tests.filter((test) => test.status === "CLOSED").length}
            </div>

            <p className="mt-1 text-[10px] text-slate-400">No longer accepting attempts</p>
          </button>
        </div>
      </section>

      {/* =========================================================
          FILTER TOOLBAR
      ========================================================= */}

      <section className="border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <FilterIcon size={14} className="text-slate-400" />

            <div>
              <p className="text-xs font-semibold text-slate-900">Find assessments</p>

              <p className="mt-0.5 text-[10px] text-slate-400">Search and narrow the catalog.</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 sm:block">
              Sort
            </span>

            <select
              value={`${sortBy}:${sortOrder}`}
              onChange={(event) => {
                const [nextSortBy, nextSortOrder] = event.target.value.split(":");

                setSortBy(nextSortBy);
                setSortOrder(nextSortOrder as "asc" | "desc");
                setPage(1);
              }}
              aria-label="Sort assessments"
              className="h-8 border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 outline-none transition-colors focus:border-slate-400"
            >
              <option value="created_at:desc">Newest First</option>

              <option value="created_at:asc">Oldest First</option>

              <option value="title:asc">Title A-Z</option>

              <option value="duration_minutes:asc">Shortest Duration</option>

              <option value="duration_minutes:desc">Longest Duration</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 p-5 md:grid-cols-2 xl:grid-cols-[minmax(0,1.7fr)_180px_180px_180px]">
          <div className="relative">
            <SearchIcon
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              type="text"
              placeholder="Search by assessment title or topic..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              aria-label="Search assessments"
              className="h-10 w-full border border-slate-200 bg-slate-50/50 pl-9 pr-3 text-xs text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:ring-1 focus:ring-slate-200"
            />
          </div>

          <Select
            value={difficultyFilter}
            onChange={(event) => {
              setDifficultyFilter(event.target.value as TestDifficulty | "ALL");
              setPage(1);
            }}
            aria-label="Filter by difficulty"
            className="h-10 border-slate-200 bg-slate-50/50 text-xs"
          >
            <option value="ALL">All Difficulties</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
            <option value="MIXED">Mixed</option>
          </Select>

          <input
            type="text"
            placeholder="Filter by subject..."
            value={subjectFilter}
            onChange={(event) => {
              setSubjectFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by subject"
            className="h-10 w-full border border-slate-200 bg-slate-50/50 px-3 text-xs text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:ring-1 focus:ring-slate-200"
          />

          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStatusFilter("ALL");
              setDifficultyFilter("ALL");
              setSubjectFilter("");
              setSortBy("created_at");
              setSortOrder("desc");
              setPage(1);
            }}
            className="flex h-10 items-center justify-center gap-2 border border-slate-200 bg-white text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <FilterIcon size={13} />
            Reset Filters
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1 border-t border-slate-100 px-5 py-2.5">
          {(["ALL", "DRAFT", "PUBLISHED", "CLOSED"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => {
                setStatusFilter(status);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                statusFilter === status
                  ? "bg-slate-950 text-white"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </section>

      {/* =========================================================
          ASSESSMENT TABLE
      ========================================================= */}

      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
              Catalog
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Assessment configuration and availability.
            </p>
          </div>

          {!isLoading && totalPages > 0 && (
            <span className="font-mono text-[10px] text-slate-400">
              Page {page} / {totalPages}
            </span>
          )}
        </div>

        <div className="overflow-hidden border border-slate-200 bg-white">
          {isLoading ? (
            <div className="divide-y divide-slate-100">
              <div className="hidden px-5 py-3 md:block">
                <Skeleton className="h-3 w-full" />
              </div>

              {[1, 2, 3, 4, 5].map((item) => (
                <div key={item} className="px-5 py-5">
                  <Skeleton className="h-10 w-full" />
                </div>
              ))}
            </div>
          ) : tests.length === 0 ? (
            <div className="px-6 py-20 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center border border-slate-200 bg-slate-50">
                <LayersIcon size={21} className="text-slate-400" />
              </div>

              <h3 className="mt-5 text-sm font-semibold text-slate-900">No assessments found</h3>

              <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-slate-400">
                No assessments match the current search and filter configuration.
              </p>

              <div className="mt-5">
                <Link href="/admin/tests/new">
                  <Button variant="primary" size="sm">
                    <PlusIcon size={14} className="mr-1.5" />
                    Create Assessment
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[1180px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70">
                      <th className="px-5 py-3 text-left text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Assessment
                      </th>

                      <th className="px-3 py-3 text-left text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Status
                      </th>

                      <th className="px-3 py-3 text-left text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Difficulty
                      </th>

                      <th className="px-3 py-3 text-center text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Questions
                      </th>

                      <th className="px-3 py-3 text-center text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Marks
                      </th>

                      <th className="px-3 py-3 text-center text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Duration
                      </th>

                      <th className="px-3 py-3 text-left text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Availability
                      </th>

                      <th className="px-5 py-3 text-right text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {tests.map((test) => {
                      const questionCount = Number(
                        test.question_count || test.questions?.length || 0
                      );

                      const marks = Number(test.max_marks || 0);

                      return (
                        <tr key={test.id} className="group transition-colors hover:bg-slate-50/80">
                          <td className="px-5 py-4">
                            <div className="min-w-0 max-w-[330px]">
                              <Link
                                href={`/admin/tests/${test.id}/edit`}
                                className="block truncate text-xs font-semibold text-slate-900 transition-colors hover:text-blue-600"
                              >
                                {test.title}
                              </Link>

                              <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[10px] text-slate-400">
                                <span className="shrink-0">{test.subject}</span>

                                {test.topics && test.topics.length > 0 && (
                                  <>
                                    <span className="text-slate-200">/</span>

                                    <span className="truncate">{test.topics.join(", ")}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="px-3 py-4">{getStatusBadge(test.status)}</td>

                          <td className="px-3 py-4">{getDifficultyBadge(test.difficulty)}</td>

                          <td className="px-3 py-4 text-center">
                            <span className="font-mono text-xs font-medium text-slate-800">
                              {questionCount}
                            </span>
                          </td>

                          <td className="px-3 py-4 text-center">
                            <span className="font-mono text-xs font-medium text-slate-800">
                              {marks}
                            </span>

                            <span className="ml-1 text-[9px] text-slate-400">pts</span>
                          </td>

                          <td className="px-3 py-4 text-center">
                            <span className="font-mono text-xs text-slate-600">
                              {test.duration_minutes}m
                            </span>
                          </td>

                          <td className="px-3 py-4">
                            {test.start_time && test.end_time ? (
                              <div className="font-mono text-[10px] text-slate-500">
                                <div>{new Date(test.start_time).toLocaleDateString()}</div>

                                <div className="mt-0.5 text-[9px] text-slate-400">
                                  {new Date(test.start_time).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                  {" – "}
                                  {new Date(test.end_time).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-400">Always available</span>
                            )}
                          </td>

                          <td className="px-5 py-4">{renderDesktopActions(test)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile assessment list */}
              <div className="divide-y divide-slate-100 md:hidden">
                {tests.map((test) => {
                  const questionCount = Number(test.question_count || test.questions?.length || 0);

                  const marks = Number(test.max_marks || 0);

                  return (
                    <div key={test.id} className="p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <Link
                            href={`/admin/tests/${test.id}/edit`}
                            className="block truncate text-sm font-semibold text-slate-900 hover:text-blue-600"
                          >
                            {test.title}
                          </Link>

                          <p className="mt-1 text-[10px] text-slate-400">{test.subject}</p>
                        </div>

                        {getStatusBadge(test.status)}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        {getDifficultyBadge(test.difficulty)}

                        <span className="text-[10px] text-slate-300">/</span>

                        <span className="font-mono text-[10px] text-slate-500">
                          {questionCount} questions
                        </span>

                        <span className="text-[10px] text-slate-300">/</span>

                        <span className="font-mono text-[10px] text-slate-500">{marks} pts</span>

                        <span className="text-[10px] text-slate-300">/</span>

                        <span className="font-mono text-[10px] text-slate-500">
                          {test.duration_minutes}m
                        </span>
                      </div>

                      <div className="mt-4 border-t border-slate-100 pt-3">
                        <div className="mb-3">
                          {test.start_time && test.end_time ? (
                            <p className="font-mono text-[9px] text-slate-400">
                              {new Date(test.start_time).toLocaleDateString()} ·{" "}
                              {new Date(test.start_time).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </p>
                          ) : (
                            <p className="text-[9px] text-slate-400">Always available</p>
                          )}
                        </div>

                        {renderMobileActions(test)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Pagination */}
          {totalPages > 0 && (
            <div className="border-t border-slate-200 bg-slate-50/50 px-4 py-3">
              <Pagination
                currentPage={page}
                totalPages={totalPages || 1}
                onPageChange={(nextPage) => setPage(nextPage)}
                totalItems={totalCount}
                pageSize={pageSize}
              />
            </div>
          )}
        </div>
      </section>

      {/* =========================================================
          MODALS
      ========================================================= */}

      <DeleteTestModal
        test={testToDelete}
        isOpen={!!testToDelete}
        onClose={() => setTestToDelete(null)}
        onDeleted={handleTestDeleted}
      />

      <CloseTestModal
        test={testToClose}
        isOpen={!!testToClose}
        onClose={() => setTestToClose(null)}
        onClosed={handleTestClosed}
      />
    </div>
  );
}
