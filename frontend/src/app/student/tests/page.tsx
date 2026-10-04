"use client";

import React, { useEffect, useState, useCallback, useTransition } from "react";
import Link from "next/link";

import { useDebounce } from "@/hooks";
import { listCandidateTests } from "@/features/tests/tests-service";
import type { TestCandidateSummary } from "@/features/tests/types";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";

import { LayersIcon, ClockIcon, SearchIcon, BookOpenIcon } from "@/components/ui/icons";

export default function StudentTestsCatalogPage() {
  const [tests, setTests] = useState<TestCandidateSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);

  const [subject, setSubject] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [, startTransition] = useTransition();

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, subject]);

  const fetchTests = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const response = await listCandidateTests({
        page,
        page_size: 9,
        search: debouncedSearch.trim() || undefined,
        subject: subject || undefined,
      });

      setTests(response.items);
      setTotal(response.total);
      setTotalPages(response.total_pages || 1);
    } catch {
      setErrorMsg("Failed to load assessments catalog. Please check your connection.");
    } finally {
      setIsLoading(false);
    }
  }, [page, debouncedSearch, subject]);

  useEffect(() => {
    fetchTests();
  }, [fetchTests]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    setPage(1);

    startTransition(() => {
      fetchTests();
    });
  };

  const handleSubjectChange = (val: string) => {
    setSubject(val);
    setPage(1);
  };

  const clearFilters = () => {
    setSearch("");
    setSubject("");
    setPage(1);
  };

  return (
    <div className="space-y-8 pb-16">
      {/* =========================================================
          HEADER
      ========================================================= */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="absolute inset-y-0 left-0 w-1 bg-blue-600" />

        <div className="px-6 py-7 sm:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <div className="mb-3 flex items-center gap-2">
                <span className="inline-flex h-7 items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Candidate Workspace
                </span>

                <span className="h-1 w-1 rounded-full bg-slate-300" />

                <span className="font-mono text-[11px] text-slate-400">ASSESSMENTS</span>
              </div>

              <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                Assessment Catalog
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                Browse published assessments and review their requirements before starting an
                attempt.
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Available
                </div>

                <div className="mt-1 font-mono text-xl font-semibold text-slate-950">{total}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================
          SEARCH / FILTER WORKSPACE
      ========================================================= */}
      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold text-slate-900">Find an assessment</h2>

            <p className="text-xs text-slate-500">
              Search by assessment title or narrow the catalog by subject.
            </p>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 lg:flex-row">
            {/* Search */}
            <div className="relative min-w-0 flex-1">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                <SearchIcon size={16} />
              </div>

              <input
                type="text"
                placeholder="Search assessments by title..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 placeholder:text-slate-400"
              />
            </div>

            {/* Subject */}
            <div className="w-full lg:w-56">
              <Select
                value={subject}
                onChange={(e) => handleSubjectChange(e.target.value)}
                options={[
                  { label: "All Subjects", value: "" },
                  { label: "Mathematics", value: "Mathematics" },
                  { label: "Physics", value: "Physics" },
                  { label: "Chemistry", value: "Chemistry" },
                  { label: "Computer Science", value: "Computer Science" },
                  { label: "General Knowledge", value: "General Knowledge" },
                ]}
              />
            </div>

            <Button type="submit" variant="primary" size="sm" className="h-10 px-5">
              Search
            </Button>

            {(search || subject) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10"
                onClick={clearFilters}
              >
                Reset
              </Button>
            )}
          </form>

          {/* Active filters */}
          {(search || subject) && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
              <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
                Active filters
              </span>

              {search && (
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600">
                  Search: <span className="font-medium text-slate-900">{search}</span>
                </span>
              )}

              {subject && (
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600">
                  Subject: <span className="font-medium text-slate-900">{subject}</span>
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* =========================================================
          ERROR
      ========================================================= */}
      {errorMsg && (
        <Alert variant="error" title="Catalog Error">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{errorMsg}</span>

            <Button variant="outline" size="sm" onClick={fetchTests} className="shrink-0">
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {/* =========================================================
          CATALOG HEADER
      ========================================================= */}
      <section>
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-slate-950">
                Published Assessments
              </h2>

              <Badge variant="neutral" size="sm" className="font-mono text-[10px]">
                {total}
              </Badge>
            </div>

            <p className="mt-1 text-xs text-slate-500">
              Select an assessment to review its instructions and requirements.
            </p>
          </div>

          {isLoading && tests.length > 0 && (
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400">
              Updating catalog...
            </span>
          )}
        </div>

        {/* =========================================================
            LOADING
        ========================================================= */}
        {isLoading && tests.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="space-y-4">
                  <div className="flex justify-between">
                    <Skeleton className="h-5 w-24" />
                    <Skeleton className="h-5 w-20" />
                  </div>

                  <Skeleton className="h-6 w-3/4" />

                  <Skeleton className="h-10 w-full" />

                  <div className="grid grid-cols-2 gap-3">
                    <Skeleton className="h-8 w-full" />
                    <Skeleton className="h-8 w-full" />
                  </div>

                  <Skeleton className="h-9 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : tests.length === 0 ? (
          /* =========================================================
             EMPTY
          ========================================================= */
          <div className="rounded-2xl border border-slate-200 bg-white">
            <EmptyState
              icon={BookOpenIcon}
              title="No Assessments Match Your Query"
              description="Try adjusting your search criteria or subject filter to find published assessments."
              action={
                search || subject ? (
                  <Button variant="outline" size="sm" onClick={clearFilters}>
                    Clear Filters
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          /* =========================================================
             ASSESSMENT GRID
          ========================================================= */
          <div
            className={`grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3 transition-opacity duration-150 ${
              isLoading ? "pointer-events-none opacity-60" : ""
            }`}
          >
            {tests.map((test) => (
              <article
                key={test.id}
                className="group flex min-h-[360px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition duration-200 hover:border-slate-300 hover:shadow-md"
              >
                {/* Card top accent */}
                <div
                  className={`h-1 w-full ${test.is_available ? "bg-blue-600" : "bg-slate-300"}`}
                />

                <div className="flex flex-1 flex-col">
                  {/* =================================================
                      CARD HEADER
                  ================================================= */}
                  <div className="border-b border-slate-100 px-5 pb-4 pt-5">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <Badge variant="neutral" size="sm" className="font-mono text-[10px]">
                        {test.subject}
                      </Badge>

                      <span
                        className={`inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${
                          test.is_available ? "text-emerald-600" : "text-amber-600"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            test.is_available ? "bg-emerald-500" : "bg-amber-500"
                          }`}
                        />

                        {test.is_available ? "Available now" : "Scheduled"}
                      </span>
                    </div>

                    <h3 className="line-clamp-2 min-h-[48px] text-base font-semibold leading-6 text-slate-950">
                      {test.title}
                    </h3>

                    {test.description ? (
                      <p className="mt-2 line-clamp-2 min-h-[40px] text-xs leading-5 text-slate-500">
                        {test.description}
                      </p>
                    ) : (
                      <p className="mt-2 min-h-[40px] text-xs leading-5 text-slate-400">
                        No additional assessment description provided.
                      </p>
                    )}

                    {/* Topics */}
                    {test.topics && test.topics.length > 0 && (
                      <div className="mt-4 flex min-h-[24px] flex-wrap gap-1.5">
                        {test.topics.slice(0, 3).map((topic, idx) => (
                          <span
                            key={idx}
                            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-medium text-slate-600"
                          >
                            {topic}
                          </span>
                        ))}

                        {test.topics.length > 3 && (
                          <span className="self-center text-[10px] text-slate-400">
                            +{test.topics.length - 3} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* =================================================
                      METADATA
                  ================================================= */}
                  <div className="flex-1 px-5 py-4">
                    <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-slate-200">
                      <div className="border-b border-r border-slate-200 px-3 py-3">
                        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-slate-400">
                          <ClockIcon size={13} />
                          Duration
                        </div>

                        <div className="mt-1 font-mono text-sm font-semibold text-slate-900">
                          {test.duration_minutes} min
                        </div>
                      </div>

                      <div className="border-b border-slate-200 px-3 py-3">
                        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.08em] text-slate-400">
                          <LayersIcon size={13} />
                          Questions
                        </div>

                        <div className="mt-1 font-mono text-sm font-semibold text-slate-900">
                          {test.question_count}
                        </div>
                      </div>

                      <div className="border-r border-slate-200 px-3 py-3">
                        <div className="text-[10px] uppercase tracking-[0.08em] text-slate-400">
                          Total marks
                        </div>

                        <div className="mt-1 font-mono text-sm font-semibold text-slate-900">
                          {test.max_marks}
                        </div>
                      </div>

                      <div className="px-3 py-3">
                        <div className="text-[10px] uppercase tracking-[0.08em] text-slate-400">
                          Difficulty
                        </div>

                        <div className="mt-1 font-mono text-sm font-semibold uppercase text-slate-900">
                          {test.difficulty}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* =================================================
                      ACTION
                  ================================================= */}
                  <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-4">
                    <Link href={`/student/tests/${test.id}`} className="block w-full">
                      <Button variant="primary" size="sm" className="h-10 w-full justify-center">
                        Review Assessment
                        <span className="ml-1 transition-transform duration-200 group-hover:translate-x-0.5">
                          →
                        </span>
                      </Button>
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* =========================================================
          PAGINATION
      ========================================================= */}
      {totalPages > 1 && (
        <div className="border-t border-slate-200 pt-5">
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            onPageChange={(p) => setPage(p)}
            totalItems={total}
            pageSize={9}
          />
        </div>
      )}

      {/* =========================================================
          INTEGRITY NOTE
      ========================================================= */}
      <section className="rounded-2xl border border-slate-200 bg-slate-950 px-5 py-5 text-white sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-white/10">
                <BookOpenIcon size={14} />
              </div>

              <h3 className="text-sm font-semibold">Assessment Integrity</h3>
            </div>

            <p className="mt-2 max-w-2xl text-xs leading-5 text-slate-400">
              Assessment timing, answer synchronization, attempt validation, and final scoring are
              controlled by the assessment platform.
            </p>
          </div>

          <div className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">
            Server-authoritative
          </div>
        </div>
      </section>
    </div>
  );
}
