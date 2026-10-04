"use client";

import React, { useCallback, useEffect, useState } from "react";

import { useDebounce } from "@/hooks";

import {
  listAdminStudents,
  getAdminStudentDetail,
  updateAdminStudentStatus,
  type AdminStudentListItem,
  type AdminStudentDetailResponse,
} from "@/features/admin-ops";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "@/components/ui/pagination";

import {
  UsersIcon,
  SearchIcon,
  RefreshCwIcon,
  AlertCircleIcon,
  CheckCircleIcon,
  XIcon,
  FilterIcon,
} from "@/components/ui/icons";

export default function AdminStudentsPage() {
  const [students, setStudents] = useState<AdminStudentListItem[]>([]);

  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [pageSize] = useState(10);

  // =========================================================
  // FILTERS
  // =========================================================

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);

  const [statusFilter, setStatusFilter] = useState("");

  // =========================================================
  // LOADING / FEEDBACK
  // =========================================================

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // =========================================================
  // DETAIL DRAWER
  // =========================================================

  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  const [studentDetail, setStudentDetail] = useState<AdminStudentDetailResponse | null>(null);

  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // =========================================================
  // FETCH CANDIDATES
  // =========================================================

  const fetchStudents = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const activeParam =
        statusFilter === "ACTIVE" ? true : statusFilter === "INACTIVE" ? false : undefined;

      const data = await listAdminStudents({
        page,
        page_size: pageSize,
        search: debouncedSearch.trim() || undefined,
        is_active: activeParam,
        sort_by: "registered_at",
        sort_dir: "desc",
      });

      setStudents(data.items);
      setTotal(data.total);
      setTotalPages(data.total_pages);
    } catch {
      setErrorMsg("Failed to load candidate student records.");
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, debouncedSearch, statusFilter]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  // =========================================================
  // INSPECT CANDIDATE
  // =========================================================

  const handleInspectStudent = async (studentId: string) => {
    setSelectedStudentId(studentId);
    setStudentDetail(null);
    setIsLoadingDetail(true);
    setErrorMsg(null);

    try {
      const detail = await getAdminStudentDetail(studentId);

      setStudentDetail(detail);
    } catch {
      setErrorMsg("Failed to retrieve candidate profile.");
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const closeDetail = () => {
    setSelectedStudentId(null);
    setStudentDetail(null);
  };

  // =========================================================
  // TOGGLE ACCOUNT STATUS
  // =========================================================

  const handleToggleStatus = async () => {
    if (!studentDetail) return;

    const newStatus = !studentDetail.is_active;

    setIsUpdatingStatus(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const updated = await updateAdminStudentStatus(studentDetail.student_id, newStatus);

      setStudentDetail(updated);

      setSuccessMsg(
        `Candidate @${updated.username} successfully ${newStatus ? "activated" : "deactivated"}.`
      );

      await fetchStudents();
    } catch {
      setErrorMsg("Failed to update candidate account status.");
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // =========================================================
  // FILTER RESET
  // =========================================================

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("");
    setPage(1);
  };

  const hasFilters = search.trim().length > 0 || statusFilter.length > 0;

  return (
    <div className="space-y-8 pb-16">
      {/* =====================================================
          HEADER
      ===================================================== */}

      <header className="flex flex-col gap-6 border-b border-slate-200 pb-7 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400">
            People / Candidates
          </p>

          <h1 className="text-[30px] font-semibold tracking-[-0.035em] text-slate-950">
            Candidates
          </h1>

          <p className="mt-2 max-w-2xl text-[13px] leading-6 text-slate-500">
            Review registered candidates, inspect assessment activity, and manage account access.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-2 border border-slate-200 bg-white px-3 py-2 sm:flex">
            <UsersIcon size={14} className="text-slate-400" />

            <span className="font-mono text-[11px] font-semibold text-slate-800">
              {total.toLocaleString()}
            </span>

            <span className="text-[10px] text-slate-400">candidates</span>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchStudents}
            disabled={isLoading}
            className="h-9"
          >
            <RefreshCwIcon size={14} className={isLoading ? "mr-1.5 animate-spin" : "mr-1.5"} />
            Refresh
          </Button>
        </div>
      </header>

      {/* =====================================================
          FEEDBACK
      ===================================================== */}

      {errorMsg && (
        <Alert variant="error">
          <AlertCircleIcon size={16} />

          <div className="flex-1 text-sm">{errorMsg}</div>

          <Button variant="outline" size="sm" onClick={() => setErrorMsg(null)}>
            Dismiss
          </Button>
        </Alert>
      )}

      {successMsg && (
        <Alert variant="success">
          <CheckCircleIcon size={16} />

          <div className="flex-1 text-sm">{successMsg}</div>

          <Button variant="outline" size="sm" onClick={() => setSuccessMsg(null)}>
            Dismiss
          </Button>
        </Alert>
      )}

      {/* =====================================================
          CANDIDATE SNAPSHOT
      ===================================================== */}

      <section>
        <div className="mb-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
            Candidate Directory
          </p>

          <p className="mt-1 text-xs text-slate-500">
            Registered accounts ordered by most recent registration.
          </p>
        </div>

        <div className="grid grid-cols-1 border-y border-slate-200 sm:grid-cols-3">
          <div className="border-b border-slate-200 px-5 py-6 sm:border-b-0 sm:border-r">
            <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-slate-400">
              Total Candidates
            </p>

            <p className="mt-3 font-mono text-[34px] font-semibold leading-none tracking-[-0.05em] text-slate-950">
              {isLoading ? "—" : total.toLocaleString()}
            </p>

            <p className="mt-3 text-[10px] text-slate-400">Matching the current directory scope</p>
          </div>

          <div className="border-b border-slate-200 px-5 py-6 sm:border-b-0 sm:border-r">
            <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-slate-400">
              Current View
            </p>

            <p className="mt-3 font-mono text-[34px] font-semibold leading-none tracking-[-0.05em] text-slate-950">
              {isLoading ? "—" : students.length}
            </p>

            <p className="mt-3 text-[10px] text-slate-400">Candidates loaded on this page</p>
          </div>

          <div className="px-5 py-6">
            <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-slate-400">
              Account Filter
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("");
                  setPage(1);
                }}
                className={`border px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] transition-colors ${
                  statusFilter === ""
                    ? "border-slate-900 bg-slate-950 text-white"
                    : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                }`}
              >
                All
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter("ACTIVE");
                  setPage(1);
                }}
                className={`border px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] transition-colors ${
                  statusFilter === "ACTIVE"
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                }`}
              >
                Active
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter("INACTIVE");
                  setPage(1);
                }}
                className={`border px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] transition-colors ${
                  statusFilter === "INACTIVE"
                    ? "border-rose-600 bg-rose-600 text-white"
                    : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                }`}
              >
                Inactive
              </button>
            </div>

            <p className="mt-3 text-[10px] text-slate-400">
              {statusFilter === "ACTIVE"
                ? "Showing active accounts"
                : statusFilter === "INACTIVE"
                  ? "Showing deactivated accounts"
                  : "Showing all registered accounts"}
            </p>
          </div>
        </div>
      </section>

      {/* =====================================================
          SEARCH / FILTER
      ===================================================== */}

      <section className="border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <FilterIcon size={15} className="text-slate-400" />

            <div>
              <p className="text-xs font-semibold text-slate-900">Find candidates</p>

              <p className="mt-0.5 text-[10px] text-slate-400">
                Search by username or display name.
              </p>
            </div>
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 transition-colors hover:text-slate-950 sm:text-right"
            >
              Clear filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 p-5 md:grid-cols-[minmax(0,1fr)_200px]">
          <div className="relative">
            <SearchIcon
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              type="text"
              placeholder="Search by username or display name..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              aria-label="Search candidates"
              className="h-10 w-full border border-slate-200 bg-slate-50/50 pl-9 pr-3 text-xs text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:ring-1 focus:ring-slate-200"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Filter candidates by status"
            className="h-10 border border-slate-200 bg-slate-50/50 px-3 text-xs text-slate-700 outline-none transition-all focus:border-slate-400 focus:bg-white focus:ring-1 focus:ring-slate-200"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Deactivated Only</option>
          </select>
        </div>

        <div className="flex min-h-[38px] flex-wrap items-center gap-2 border-t border-slate-100 px-5 py-2.5">
          <span className="mr-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Filters
          </span>

          {search.trim() && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
              className="border border-slate-200 bg-slate-50 px-2.5 py-1 text-[9px] font-medium text-slate-600 transition-colors hover:bg-slate-100"
            >
              Search: {search} ×
            </button>
          )}

          {statusFilter && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("");
                setPage(1);
              }}
              className="border border-slate-200 bg-slate-50 px-2.5 py-1 text-[9px] font-medium text-slate-600 transition-colors hover:bg-slate-100"
            >
              Status: {statusFilter} ×
            </button>
          )}

          {!hasFilters && <span className="text-[10px] text-slate-400">No filters applied</span>}
        </div>
      </section>

      {/* =====================================================
          CANDIDATE TABLE
      ===================================================== */}

      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
              Candidate Directory
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Account status and assessment participation.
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
              <div className="hidden bg-slate-50/70 px-5 py-3 md:block">
                <Skeleton className="h-3 w-full" />
              </div>

              {[1, 2, 3, 4, 5].map((item) => (
                <div key={item} className="px-5 py-5">
                  <Skeleton className="h-10 w-full" />
                </div>
              ))}
            </div>
          ) : students.length === 0 ? (
            <div className="px-6 py-20 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center border border-slate-200 bg-slate-50">
                <UsersIcon size={21} className="text-slate-400" />
              </div>

              <h3 className="mt-5 text-sm font-semibold text-slate-900">No candidates found</h3>

              <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-slate-400">
                No registered candidates match the current search and filter configuration.
              </p>

              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 text-xs font-semibold text-slate-700 underline underline-offset-4 hover:text-blue-600"
                >
                  Clear all filters
                </button>
              )}
            </div>
          ) : (
            <>
              {/* =================================================
                  DESKTOP TABLE
              ================================================= */}

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[900px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70">
                      <th className="px-5 py-3 text-left text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Candidate
                      </th>

                      <th className="px-3 py-3 text-left text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Status
                      </th>

                      <th className="px-3 py-3 text-center text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Attempts
                      </th>

                      <th className="px-3 py-3 text-center text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Completed
                      </th>

                      <th className="px-3 py-3 text-left text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Registered
                      </th>

                      <th className="px-5 py-3 text-right text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {students.map((student) => (
                      <tr
                        key={student.student_id}
                        className="group transition-colors hover:bg-slate-50/80"
                      >
                        {/* Candidate */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${
                                student.is_active
                                  ? "bg-slate-950 text-white"
                                  : "bg-slate-100 text-slate-400"
                              }`}
                            >
                              {(student.display_name || student.username || "?")
                                .charAt(0)
                                .toUpperCase()}
                            </div>

                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-slate-900">
                                {student.display_name}
                              </p>

                              <p className="mt-0.5 truncate font-mono text-[9px] text-slate-400">
                                @{student.username}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Status */}
                        <td className="px-3 py-4">
                          <Badge
                            variant={student.is_active ? "success" : "danger"}
                            size="sm"
                            className="font-mono text-[9px]"
                          >
                            {student.is_active ? "ACTIVE" : "INACTIVE"}
                          </Badge>
                        </td>

                        {/* Attempts */}
                        <td className="px-3 py-4 text-center">
                          <span className="font-mono text-xs font-medium text-slate-800">
                            {student.total_attempts}
                          </span>
                        </td>

                        {/* Completed */}
                        <td className="px-3 py-4 text-center">
                          <span className="font-mono text-xs font-medium text-slate-800">
                            {student.completed_attempts}
                          </span>
                        </td>

                        {/* Registered */}
                        <td className="px-3 py-4">
                          <span className="font-mono text-[10px] text-slate-400">
                            {new Date(student.registered_at).toLocaleDateString()}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="px-5 py-4 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-[10px]"
                            onClick={() => handleInspectStudent(student.student_id)}
                          >
                            Inspect Profile
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* =================================================
                  MOBILE LIST
              ================================================= */}

              <div className="divide-y divide-slate-100 md:hidden">
                {students.map((student) => (
                  <article key={student.student_id} className="p-5">
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                          student.is_active
                            ? "bg-slate-950 text-white"
                            : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {(student.display_name || student.username || "?").charAt(0).toUpperCase()}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {student.display_name}
                            </p>

                            <p className="mt-0.5 truncate font-mono text-[9px] text-slate-400">
                              @{student.username}
                            </p>
                          </div>

                          <Badge
                            variant={student.is_active ? "success" : "danger"}
                            size="sm"
                            className="font-mono text-[9px]"
                          >
                            {student.is_active ? "ACTIVE" : "INACTIVE"}
                          </Badge>
                        </div>

                        <div className="mt-4 grid grid-cols-3 border-y border-slate-100 py-3">
                          <div>
                            <p className="text-[8px] uppercase tracking-[0.12em] text-slate-400">
                              Attempts
                            </p>

                            <p className="mt-1 font-mono text-xs font-semibold text-slate-800">
                              {student.total_attempts}
                            </p>
                          </div>

                          <div>
                            <p className="text-[8px] uppercase tracking-[0.12em] text-slate-400">
                              Completed
                            </p>

                            <p className="mt-1 font-mono text-xs font-semibold text-slate-800">
                              {student.completed_attempts}
                            </p>
                          </div>

                          <div>
                            <p className="text-[8px] uppercase tracking-[0.12em] text-slate-400">
                              Registered
                            </p>

                            <p className="mt-1 font-mono text-[10px] text-slate-500">
                              {new Date(student.registered_at).toLocaleDateString()}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 flex justify-end">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-[10px]"
                            onClick={() => handleInspectStudent(student.student_id)}
                          >
                            Inspect Profile
                          </Button>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          {totalPages > 0 && (
            <div className="border-t border-slate-200 bg-slate-50/50 px-4 py-3">
              <Pagination
                currentPage={page}
                totalPages={totalPages || 1}
                onPageChange={(nextPage) => setPage(nextPage)}
                totalItems={total}
                pageSize={pageSize}
              />
            </div>
          )}
        </div>
      </section>

      {/* =====================================================
          CANDIDATE DETAIL DRAWER
      ===================================================== */}

      {selectedStudentId && (
        <>
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Close candidate profile"
            className="fixed inset-0 z-40 bg-slate-950/30"
            onClick={closeDetail}
          />

          {/* Drawer */}
          <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-3xl flex-col border-l border-slate-200 bg-white shadow-2xl">
            {/* Drawer Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-950 text-white">
                  <UsersIcon size={16} />
                </div>

                <div>
                  <p className="text-sm font-semibold text-slate-950">Candidate Profile</p>

                  <p className="mt-0.5 text-[10px] uppercase tracking-[0.14em] text-slate-400">
                    Activity & Account Record
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeDetail}
                aria-label="Close candidate profile"
                className="flex h-8 w-8 items-center justify-center text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <XIcon size={17} />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto">
              {isLoadingDetail ? (
                <div className="space-y-6 p-6">
                  <Skeleton className="h-20 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-48 w-full" />
                </div>
              ) : studentDetail ? (
                <div className="space-y-7 p-6">
                  {/* Account Overview */}
                  <section>
                    <div className="mb-3">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                        Account
                      </p>
                    </div>

                    <div className="grid grid-cols-1 border-y border-slate-200 sm:grid-cols-2">
                      <div className="border-b border-slate-200 px-4 py-4 sm:border-r">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-slate-400">
                          Username
                        </p>

                        <p className="mt-1.5 font-mono text-xs font-semibold text-slate-900">
                          @{studentDetail.username}
                        </p>
                      </div>

                      <div className="border-b border-slate-200 px-4 py-4">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-slate-400">
                          Display Name
                        </p>

                        <p className="mt-1.5 text-xs font-semibold text-slate-900">
                          {studentDetail.display_name}
                        </p>
                      </div>

                      <div className="px-4 py-4 sm:border-r">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-slate-400">
                          Account Status
                        </p>

                        <div className="mt-1.5">
                          <Badge
                            variant={studentDetail.is_active ? "success" : "danger"}
                            size="sm"
                            className="font-mono text-[9px]"
                          >
                            {studentDetail.is_active ? "ACTIVE" : "DEACTIVATED"}
                          </Badge>
                        </div>
                      </div>

                      <div className="flex items-center px-4 py-4">
                        <Button
                          variant={studentDetail.is_active ? "destructive" : "outline"}
                          size="sm"
                          className="h-8 text-[10px]"
                          onClick={handleToggleStatus}
                          disabled={isUpdatingStatus}
                        >
                          {isUpdatingStatus && (
                            <RefreshCwIcon size={13} className="mr-1.5 animate-spin" />
                          )}

                          {studentDetail.is_active ? "Deactivate Account" : "Activate Account"}
                        </Button>
                      </div>
                    </div>
                  </section>

                  {/* Attempt Summary */}
                  <section>
                    <div className="mb-3 flex items-end justify-between">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                          Assessment Activity
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          Historical attempts associated with this candidate.
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="font-mono text-lg font-semibold text-slate-900">
                          {studentDetail.total_attempts}
                        </p>

                        <p className="text-[9px] uppercase tracking-[0.1em] text-slate-400">
                          Total
                        </p>
                      </div>
                    </div>

                    <div className="mb-4 grid grid-cols-2 border-y border-slate-200">
                      <div className="border-r border-slate-200 px-4 py-4">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-slate-400">
                          Attempts
                        </p>

                        <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900">
                          {studentDetail.total_attempts}
                        </p>
                      </div>

                      <div className="px-4 py-4">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-slate-400">
                          Finalized
                        </p>

                        <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900">
                          {studentDetail.completed_attempts}
                        </p>
                      </div>
                    </div>

                    {studentDetail.attempts.length === 0 ? (
                      <div className="border border-dashed border-slate-200 px-5 py-12 text-center">
                        <UsersIcon size={20} className="mx-auto text-slate-300" />

                        <p className="mt-3 text-xs font-semibold text-slate-800">
                          No Attempts Recorded
                        </p>

                        <p className="mt-1 text-[10px] text-slate-400">
                          This candidate has not attempted an assessment yet.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto border border-slate-200">
                        <table className="w-full min-w-[700px] border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/70">
                              <th className="px-4 py-3 text-left text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                                Assessment
                              </th>

                              <th className="px-3 py-3 text-left text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                                Subject
                              </th>

                              <th className="px-3 py-3 text-center text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                                Attempt
                              </th>

                              <th className="px-3 py-3 text-center text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                                Status
                              </th>

                              <th className="px-3 py-3 text-center text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                                Score
                              </th>

                              <th className="px-3 py-3 text-center text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                                %
                              </th>

                              <th className="px-4 py-3 text-right text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                                Date
                              </th>
                            </tr>
                          </thead>

                          <tbody className="divide-y divide-slate-100">
                            {studentDetail.attempts.map((attempt) => (
                              <tr
                                key={attempt.attempt_id}
                                className="transition-colors hover:bg-slate-50/70"
                              >
                                <td className="px-4 py-4">
                                  <p className="max-w-[200px] truncate text-[10px] font-semibold text-slate-900">
                                    {attempt.test_title}
                                  </p>
                                </td>

                                <td className="px-3 py-4 font-mono text-[9px] text-slate-500">
                                  {attempt.subject}
                                </td>

                                <td className="px-3 py-4 text-center font-mono text-[10px] text-slate-600">
                                  #{attempt.attempt_number}
                                </td>

                                <td className="px-3 py-4 text-center">
                                  <Badge
                                    variant={
                                      attempt.status === "SUBMITTED" ||
                                      attempt.status === "AUTO_SUBMITTED"
                                        ? "success"
                                        : attempt.status === "IN_PROGRESS"
                                          ? "warning"
                                          : "neutral"
                                    }
                                    size="sm"
                                    className="font-mono text-[8px]"
                                  >
                                    {attempt.status}
                                  </Badge>
                                </td>

                                <td className="px-3 py-4 text-center font-mono text-[10px] text-slate-700">
                                  {attempt.score ?? "—"}
                                </td>

                                <td className="px-3 py-4 text-center font-mono text-[10px] font-semibold text-slate-900">
                                  {attempt.percentage !== null ? `${attempt.percentage}%` : "—"}
                                </td>

                                <td className="px-4 py-4 text-right font-mono text-[9px] text-slate-400">
                                  {new Date(attempt.started_at).toLocaleDateString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              ) : (
                <div className="p-6 text-xs text-slate-500">
                  Could not retrieve candidate details.
                </div>
              )}
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
