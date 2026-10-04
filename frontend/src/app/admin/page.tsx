"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import { getAdminDashboard, type AdminDashboardResponse } from "@/features/admin-ops";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

import {
  LayersIcon,
  BookOpenIcon,
  ShieldIcon,
  BarChartIcon,
  PlusIcon,
  RefreshCwIcon,
  AlertCircleIcon,
  CheckCircleIcon,
  ClipboardListIcon,
} from "@/components/ui/icons";

function formatTime(date: string) {
  return new Date(date).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString([], {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getStatusVariant(status: string) {
  if (status === "PUBLISHED") return "success";
  if (status === "CLOSED") return "danger";
  if (status === "IN_PROGRESS") return "warning";
  if (status === "SUBMITTED" || status === "AUTO_SUBMITTED") {
    return "success";
  }

  return "neutral";
}

export default function AdminDashboardPage() {
  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const data = await getAdminDashboard();
      setDashboard(data);
    } catch {
      setErrorMsg("Failed to load dashboard data. Please verify the backend connection.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const metrics = dashboard?.metrics;

  return (
    <div
      className="min-h-full pb-16"
      style={{
        fontFamily:
          'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      <div className="space-y-8">
        {/* ================================================================ */}
        {/* COMMAND HEADER                                                    */}
        {/* ================================================================ */}

        <header className="flex flex-col gap-5 border-b border-slate-200 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />

              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                TestRank / Admin Command Center
              </span>
            </div>

            <h1 className="text-3xl font-semibold tracking-[-0.04em] text-slate-950">Overview</h1>

            <p className="mt-2 max-w-2xl text-[13px] leading-6 text-slate-500">
              Monitor assessments, candidates, evaluation activity, and platform operations from one
              workspace.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchDashboard}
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

        {/* ================================================================ */}
        {/* ERROR                                                             */}
        {/* ================================================================ */}

        {errorMsg && (
          <Alert variant="error">
            <AlertCircleIcon size={16} />

            <div className="flex-1 text-sm">{errorMsg}</div>

            <Button variant="outline" size="sm" onClick={fetchDashboard}>
              Retry
            </Button>
          </Alert>
        )}

        {/* ================================================================ */}
        {/* PLATFORM COMMAND PANEL                                            */}
        {/* ================================================================ */}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="grid lg:grid-cols-[1.15fr_2fr]">
            {/* System status */}
            <div className="relative overflow-hidden bg-slate-950 px-6 py-7 text-white lg:px-8">
              <div className="absolute right-[-45px] top-[-45px] h-40 w-40 rounded-full border-[24px] border-slate-800" />

              <div className="relative">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_0_4px_rgba(52,211,153,0.08)]" />

                    <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                      Platform status
                    </span>
                  </div>

                  <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">
                    Live data
                  </span>
                </div>

                <div className="mt-8">
                  <h2 className="text-2xl font-semibold tracking-tight">Operational</h2>

                  <p className="mt-2 max-w-xs text-xs leading-5 text-slate-400">
                    TestRank assessment infrastructure is ready for administration.
                  </p>
                </div>

                <div className="mt-8 border-t border-white/10 pt-4">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-500">Last synchronized</span>

                    <span className="font-mono text-slate-300">
                      {new Date().toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Primary metrics */}
            <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 xl:grid-cols-4 xl:divide-y-0">
              {/* Candidates */}
              <Link
                href="/admin/students"
                className="group px-5 py-6 transition-colors hover:bg-slate-50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                    Candidates
                  </span>

                  <span className="text-slate-300 transition-colors group-hover:text-blue-500">
                    →
                  </span>
                </div>

                {isLoading ? (
                  <Skeleton className="mt-5 h-10 w-24" />
                ) : (
                  <p className="mt-5 font-mono text-[34px] font-semibold leading-none tracking-[-0.05em] text-slate-950">
                    {metrics?.total_students?.toLocaleString() ?? "—"}
                  </p>
                )}

                <p className="mt-3 text-[10px] text-slate-500">
                  <span className="font-semibold text-slate-800">
                    {metrics?.active_students ?? "—"}
                  </span>{" "}
                  active
                </p>
              </Link>

              {/* Assessments */}
              <Link
                href="/admin/tests"
                className="group px-5 py-6 transition-colors hover:bg-slate-50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                    Assessments
                  </span>

                  <LayersIcon
                    size={14}
                    className="text-slate-300 transition-colors group-hover:text-blue-500"
                  />
                </div>

                {isLoading ? (
                  <Skeleton className="mt-5 h-10 w-24" />
                ) : (
                  <p className="mt-5 font-mono text-[34px] font-semibold leading-none tracking-[-0.05em] text-slate-950">
                    {metrics?.total_tests?.toLocaleString() ?? "—"}
                  </p>
                )}

                <p className="mt-3 text-[10px] text-slate-500">
                  <span className="font-semibold text-slate-800">
                    {metrics?.published_tests ?? "—"}
                  </span>{" "}
                  published
                </p>
              </Link>

              {/* Attempts */}
              <Link
                href="/admin/attempts"
                className="group px-5 py-6 transition-colors hover:bg-slate-50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                    Attempts
                  </span>

                  <ClipboardListIcon
                    size={14}
                    className="text-slate-300 transition-colors group-hover:text-blue-500"
                  />
                </div>

                {isLoading ? (
                  <Skeleton className="mt-5 h-10 w-24" />
                ) : (
                  <p className="mt-5 font-mono text-[34px] font-semibold leading-none tracking-[-0.05em] text-slate-950">
                    {metrics?.total_attempts?.toLocaleString() ?? "—"}
                  </p>
                )}

                <p className="mt-3 text-[10px] text-slate-500">
                  <span className="font-semibold text-slate-800">
                    {metrics?.in_progress_attempts ?? "—"}
                  </span>{" "}
                  in progress
                </p>
              </Link>

              {/* Results */}
              <Link
                href="/admin/results"
                className="group px-5 py-6 transition-colors hover:bg-slate-50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                    Results
                  </span>

                  <CheckCircleIcon
                    size={14}
                    className="text-slate-300 transition-colors group-hover:text-emerald-500"
                  />
                </div>

                {isLoading ? (
                  <Skeleton className="mt-5 h-10 w-24" />
                ) : (
                  <p className="mt-5 font-mono text-[34px] font-semibold leading-none tracking-[-0.05em] text-slate-950">
                    {metrics?.total_results?.toLocaleString() ?? "—"}
                  </p>
                )}

                <p className="mt-3 text-[10px] text-slate-500">finalized result snapshots</p>
              </Link>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* OPERATIONS                                                        */}
        {/* ================================================================ */}

        <section>
          <div className="mb-4 flex items-end justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Operations
              </p>

              <h2 className="mt-1 text-lg font-semibold tracking-[-0.02em] text-slate-950">
                Platform activity
              </h2>
            </div>

            <Link
              href="/admin/attempts"
              className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 transition-colors hover:text-slate-900"
            >
              Open attempts →
            </Link>
          </div>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_360px]">
            {/* Recent candidate activity */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100">
                    <ClipboardListIcon size={15} className="text-slate-600" />
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-slate-950">
                      Recent candidate activity
                    </h3>

                    <p className="mt-0.5 text-[10px] text-slate-400">
                      Latest attempts and submissions
                    </p>
                  </div>
                </div>

                <span className="font-mono text-[9px] text-slate-400">
                  {dashboard?.recent_attempts.length ?? 0} events
                </span>
              </div>

              {isLoading ? (
                <div className="divide-y divide-slate-100">
                  {[1, 2, 3, 4].map((item) => (
                    <div key={item} className="px-5 py-4">
                      <Skeleton className="h-9 w-full" />
                    </div>
                  ))}
                </div>
              ) : !dashboard || dashboard.recent_attempts.length === 0 ? (
                <div className="px-5 py-14 text-center">
                  <ClipboardListIcon size={22} className="mx-auto mb-3 text-slate-300" />

                  <p className="text-sm font-medium text-slate-700">No candidate activity yet</p>

                  <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-400">
                    Student attempts and submissions will appear here as the platform is used.
                  </p>
                </div>
              ) : (
                <>
                  <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_120px_70px] gap-4 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 sm:grid">
                    <span>Candidate</span>
                    <span>Assessment</span>
                    <span>Status</span>
                    <span className="text-right">Score</span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {dashboard.recent_attempts.map((attempt) => (
                      <div
                        key={attempt.attempt_id}
                        className="grid grid-cols-1 gap-3 px-5 py-4 transition-colors hover:bg-slate-50 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_120px_70px] sm:items-center sm:gap-4"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {attempt.student_name}
                          </p>

                          <p className="mt-1 truncate font-mono text-[9px] text-slate-400">
                            @{attempt.username}
                          </p>
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-xs text-slate-600">{attempt.test_title}</p>
                        </div>

                        <div>
                          <Badge
                            variant={getStatusVariant(attempt.status)}
                            size="sm"
                            className="font-mono text-[9px]"
                          >
                            {attempt.status}
                          </Badge>
                        </div>

                        <div className="text-left sm:text-right">
                          {attempt.percentage !== null ? (
                            <span className="font-mono text-xs font-semibold text-slate-900">
                              {attempt.percentage}%
                            </span>
                          ) : (
                            <span className="font-mono text-xs text-slate-300">—</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Command rail */}
            <aside className="overflow-hidden rounded-2xl bg-slate-950 text-white">
              <div className="border-b border-white/10 px-5 py-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Command rail
                    </p>

                    <h3 className="mt-1 text-base font-semibold">Operate TestRank</h3>
                  </div>

                  <span className="h-2 w-2 rounded-full bg-blue-400" />
                </div>
              </div>

              <div className="divide-y divide-white/10">
                <Link
                  href="/admin/tests/new"
                  className="group flex items-center justify-between px-5 py-5 transition-colors hover:bg-white/[0.04]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]">
                      <PlusIcon size={15} />
                    </div>

                    <div>
                      <p className="text-xs font-semibold">Create Assessment</p>

                      <p className="mt-0.5 text-[10px] text-slate-500">Build a new examination</p>
                    </div>
                  </div>

                  <span className="text-slate-600 transition-transform group-hover:translate-x-1 group-hover:text-slate-300">
                    →
                  </span>
                </Link>

                <Link
                  href="/admin/questions"
                  className="group flex items-center justify-between px-5 py-5 transition-colors hover:bg-white/[0.04]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]">
                      <BookOpenIcon size={15} />
                    </div>

                    <div>
                      <p className="text-xs font-semibold">Question Bank</p>

                      <p className="mt-0.5 text-[10px] text-slate-500">
                        {metrics?.active_questions ?? 0} active questions
                      </p>
                    </div>
                  </div>

                  <span className="text-slate-600 transition-transform group-hover:translate-x-1 group-hover:text-slate-300">
                    →
                  </span>
                </Link>

                <Link
                  href="/admin/analytics"
                  className="group flex items-center justify-between px-5 py-5 transition-colors hover:bg-white/[0.04]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]">
                      <BarChartIcon size={15} />
                    </div>

                    <div>
                      <p className="text-xs font-semibold">Performance Intelligence</p>

                      <p className="mt-0.5 text-[10px] text-slate-500">
                        Distributions and accuracy
                      </p>
                    </div>
                  </div>

                  <span className="text-slate-600 transition-transform group-hover:translate-x-1 group-hover:text-slate-300">
                    →
                  </span>
                </Link>

                <Link
                  href="/admin/audit-logs"
                  className="group flex items-center justify-between px-5 py-5 transition-colors hover:bg-white/[0.04]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04]">
                      <ShieldIcon size={15} />
                    </div>

                    <div>
                      <p className="text-xs font-semibold">Audit Trail</p>

                      <p className="mt-0.5 text-[10px] text-slate-500">Security and admin events</p>
                    </div>
                  </div>

                  <span className="text-slate-600 transition-transform group-hover:translate-x-1 group-hover:text-slate-300">
                    →
                  </span>
                </Link>
              </div>
            </aside>
          </div>
        </section>

        {/* ================================================================ */}
        {/* ASSESSMENTS                                                       */}
        {/* ================================================================ */}

        <section>
          <div className="mb-4 flex items-end justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Assessment workspace
              </p>

              <h2 className="mt-1 text-lg font-semibold tracking-[-0.02em] text-slate-950">
                Recently authored
              </h2>
            </div>

            <Link
              href="/admin/tests"
              className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 transition-colors hover:text-slate-900"
            >
              Manage assessments →
            </Link>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="hidden grid-cols-[minmax(0,1.6fr)_120px_190px_155px] gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-3 text-[9px] font-semibold uppercase tracking-[0.15em] text-slate-400 md:grid">
              <span>Assessment</span>
              <span>Status</span>
              <span>Configuration</span>
              <span className="text-right">Actions</span>
            </div>

            {isLoading ? (
              <div className="divide-y divide-slate-100">
                {[1, 2, 3].map((item) => (
                  <div key={item} className="px-5 py-5">
                    <Skeleton className="h-9 w-full" />
                  </div>
                ))}
              </div>
            ) : !dashboard || dashboard.recent_tests.length === 0 ? (
              <div className="px-5 py-14 text-center">
                <LayersIcon size={22} className="mx-auto mb-3 text-slate-300" />

                <p className="text-sm font-medium text-slate-700">No assessments created yet</p>

                <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-400">
                  Create an assessment to begin building the examination catalog.
                </p>

                <Link href="/admin/tests/new" className="mt-5 inline-block">
                  <Button variant="outline" size="sm">
                    <PlusIcon size={14} className="mr-1.5" />
                    Create Assessment
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {dashboard.recent_tests.map((test) => (
                  <div
                    key={test.test_id}
                    className="grid grid-cols-1 gap-4 px-5 py-5 transition-colors hover:bg-slate-50 md:grid-cols-[minmax(0,1.6fr)_120px_190px_155px] md:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            test.status === "PUBLISHED"
                              ? "bg-emerald-500"
                              : test.status === "CLOSED"
                                ? "bg-rose-400"
                                : "bg-slate-300"
                          }`}
                        />

                        <p className="truncate text-xs font-semibold text-slate-900">
                          {test.title}
                        </p>
                      </div>

                      <p className="mt-1 pl-3.5 text-[10px] text-slate-400">{test.subject}</p>
                    </div>

                    <div>
                      <Badge
                        variant={
                          test.status === "PUBLISHED"
                            ? "success"
                            : test.status === "CLOSED"
                              ? "danger"
                              : "neutral"
                        }
                        size="sm"
                        className="font-mono text-[9px]"
                      >
                        {test.status}
                      </Badge>
                    </div>

                    <div className="font-mono text-[10px] text-slate-400">
                      {test.question_count}Q<span className="mx-1.5 text-slate-200">·</span>
                      {test.duration_minutes}m<span className="mx-1.5 text-slate-200">·</span>
                      {test.max_marks} marks
                    </div>

                    <div className="flex items-center gap-2 md:justify-end">
                      <Link href={`/admin/tests/${test.test_id}/edit`}>
                        <Button variant="outline" size="sm">
                          Edit
                        </Button>
                      </Link>

                      <Link href={`/admin/tests/${test.test_id}/preview`}>
                        <Button variant="outline" size="sm">
                          Preview
                        </Button>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ================================================================ */}
        {/* GOVERNANCE                                                        */}
        {/* ================================================================ */}

        <section>
          <div className="mb-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
              Governance
            </p>

            <h2 className="mt-1 text-lg font-semibold tracking-[-0.02em] text-slate-950">
              Platform integrity
            </h2>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            {/* Audit */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100">
                    <ShieldIcon size={15} className="text-slate-600" />
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-slate-950">Audit activity</h3>

                    <p className="mt-0.5 text-[10px] text-slate-400">
                      Latest administrative events
                    </p>
                  </div>
                </div>

                <Link
                  href="/admin/audit-logs"
                  className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 hover:text-slate-900"
                >
                  View logs →
                </Link>
              </div>

              {isLoading ? (
                <div className="space-y-3 p-5">
                  {[1, 2, 3].map((item) => (
                    <Skeleton key={item} className="h-9 w-full" />
                  ))}
                </div>
              ) : !dashboard || dashboard.recent_audit_events.length === 0 ? (
                <div className="px-5 py-12 text-center">
                  <ShieldIcon size={20} className="mx-auto mb-3 text-slate-300" />

                  <p className="text-sm font-medium text-slate-700">No governance events</p>

                  <p className="mt-1 text-xs text-slate-400">
                    Administrative events will appear here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {dashboard.recent_audit_events.map((audit) => (
                    <div
                      key={audit.log_id}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-2">
                          <Badge
                            variant="neutral"
                            size="sm"
                            className="shrink-0 font-mono text-[9px]"
                          >
                            {audit.event_type}
                          </Badge>

                          <span className="truncate text-[10px] text-slate-500">
                            by{" "}
                            <span className="font-mono font-semibold text-slate-800">
                              {audit.actor_id}
                            </span>
                          </span>
                        </div>

                        {audit.target_type && (
                          <p className="mt-1 truncate pl-1 font-mono text-[9px] text-slate-400">
                            Target: {audit.target_type}{" "}
                            {audit.target_id ? `(${audit.target_id.slice(0, 8)}...)` : ""}
                          </p>
                        )}
                      </div>

                      <span className="shrink-0 font-mono text-[9px] text-slate-400">
                        {formatTime(audit.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Evaluation */}
            <div className="overflow-hidden rounded-2xl bg-slate-950 text-white">
              <div className="border-b border-white/10 px-5 py-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-slate-500">
                      Evaluation status
                    </p>

                    <h3 className="mt-1 text-base font-semibold">Result ledger</h3>
                  </div>

                  <CheckCircleIcon size={17} className="text-emerald-400" />
                </div>

                <p className="mt-2 text-[10px] leading-5 text-slate-500">
                  Authoritative finalized result snapshots.
                </p>
              </div>

              <div className="grid grid-cols-2 divide-x divide-white/10">
                <Link
                  href="/admin/results"
                  className="group px-5 py-7 transition-colors hover:bg-white/[0.04]"
                >
                  <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-slate-500">
                    Evaluated
                  </p>

                  <p className="mt-3 font-mono text-3xl font-semibold tracking-[-0.05em]">
                    {metrics?.total_results?.toLocaleString() ?? "—"}
                  </p>

                  <p className="mt-3 text-[10px] text-slate-500 transition-colors group-hover:text-slate-300">
                    Open results →
                  </p>
                </Link>

                <Link
                  href="/admin/security"
                  className="group px-5 py-7 transition-colors hover:bg-white/[0.04]"
                >
                  <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-slate-500">
                    Security
                  </p>

                  <div className="mt-3">
                    <ShieldIcon size={25} className="text-slate-300" />
                  </div>

                  <p className="mt-3 text-[10px] text-slate-500 transition-colors group-hover:text-slate-300">
                    Security signals →
                  </p>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
