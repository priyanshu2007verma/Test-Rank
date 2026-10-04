"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";

import { useAuth } from "@/features/auth/AuthContext";
import { listCandidateTests } from "@/features/tests/tests-service";
import type { TestCandidateSummary } from "@/features/tests/types";

import {
  getStudentOverview,
  getStudentHistory,
} from "@/features/analytics/analytics-service";

import type {
  StudentOverviewAnalytics,
  StudentHistoryItem,
} from "@/features/analytics/analytics-types";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";

import {
  LayersIcon,
  ClockIcon,
  BookOpenIcon,
  CheckCircleIcon,
  AlertCircleIcon,
  BarChartIcon,
  AwardIcon,
} from "@/components/ui/icons";

function formatDate(value: string | null | undefined) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getPerformanceLabel(value: number | null | undefined) {
  if (value == null) return "No data";
  if (value >= 85) return "Excellent";
  if (value >= 70) return "Strong";
  if (value >= 50) return "Developing";
  return "Needs attention";
}

export default function StudentDashboardPage() {
  const { user } = useAuth();

  const [tests, setTests] = useState<TestCandidateSummary[]>([]);
  const [totalTests, setTotalTests] = useState(0);

  const [overview, setOverview] =
    useState<StudentOverviewAnalytics | null>(null);

  const [recentHistory, setRecentHistory] = useState<StudentHistoryItem[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchDashboardData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const [testsResp, overviewData, historyData] = await Promise.allSettled([
        listCandidateTests({
          page: 1,
          page_size: 6,
        }),

        getStudentOverview(),

        getStudentHistory({
          page: 1,
          page_size: 3,
          sort_by: "submitted_at",
          sort_dir: "desc",
        }),
      ]);

      if (testsResp.status === "fulfilled") {
        setTests(testsResp.value.items);
        setTotalTests(testsResp.value.total);
      } else {
        setErrorMsg(
          "Failed to load assessments. Please check your connection and retry.",
        );
      }

      if (overviewData.status === "fulfilled") {
        setOverview(overviewData.value);
      }

      if (historyData.status === "fulfilled") {
        setRecentHistory(historyData.value.items);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const displayName =
    user && "display_name" in user
      ? user.display_name
      : user?.username || "Candidate";

  const averageAccuracy =
    overview?.average_accuracy != null
      ? Number(overview.average_accuracy)
      : null;

  const averagePercentage =
    overview?.average_percentage != null
      ? Number(overview.average_percentage)
      : null;

  const firstAvailableTest =
    tests.find((test) => test.is_available) ?? tests[0] ?? null;

  return (
    <div className="space-y-8 pb-16">
      {/* =========================================================
          HERO / CANDIDATE COMMAND CENTER
      ========================================================= */}

      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-sm">
        {/* Background geometry */}
        <div className="pointer-events-none absolute right-[-100px] top-[-130px] h-[320px] w-[320px] rounded-full border-[32px] border-slate-800/80" />

        <div className="pointer-events-none absolute bottom-[-160px] left-[40%] h-[300px] w-[300px] rounded-full border border-slate-700/60" />

        <div className="pointer-events-none absolute right-[22%] top-[35%] h-2 w-2 rounded-full bg-blue-400/70" />

        <div className="relative grid lg:grid-cols-[1fr_360px]">
          {/* Main hero */}
          <div className="p-7 sm:p-9 lg:p-10">
            <div className="mb-6 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.7)]" />

              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-emerald-400">
                Candidate Workspace
              </span>

              <span className="h-px w-8 bg-slate-700" />

              <span className="text-[11px] font-medium tracking-[0.04em] text-slate-500">
                TESTRANK V2
              </span>
            </div>

            <h1 className="max-w-3xl text-[34px] font-bold leading-[1.08] tracking-[-0.035em] text-white sm:text-[40px] lg:text-[44px]">
              Welcome back,
              <br />
              <span className="text-white">{displayName}</span>
            </h1>

            <p className="mt-5 max-w-2xl text-sm font-normal leading-6 text-slate-400 sm:text-[15px] sm:leading-7">
              Your assessment workspace for scheduled examinations, official
              scorecards, and performance tracking.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/student/tests">
                <span className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-[13px] font-semibold text-slate-950 transition hover:bg-slate-100">
                  <LayersIcon size={15} />
                  Browse Assessments
                  <span className="ml-1">→</span>
                </span>
              </Link>

              <Link href="/student/analytics">
                <span className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/80 px-4 text-[13px] font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800">
                  <BarChartIcon size={15} />
                  Performance
                </span>
              </Link>
            </div>
          </div>

          {/* Next assessment panel */}
          <div className="border-t border-slate-800 bg-slate-900/70 p-6 lg:border-l lg:border-t-0 lg:p-7">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                Next Assessment
              </span>

              {firstAvailableTest ? (
                <span
                  className={`rounded-md border px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.05em] ${
                    firstAvailableTest.is_available
                      ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                      : "border-amber-500/20 bg-amber-500/10 text-amber-400"
                  }`}
                >
                  {firstAvailableTest.is_available ? "Available" : "Scheduled"}
                </span>
              ) : (
                <span className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.05em] text-slate-500">
                  Waiting
                </span>
              )}
            </div>

            {firstAvailableTest ? (
              <div className="mt-8">
                <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-300">
                  <BookOpenIcon size={19} />
                </div>

                <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-slate-500">
                  {firstAvailableTest.subject}
                </div>

                <h2 className="mt-2 line-clamp-2 text-[18px] font-semibold leading-6 tracking-[-0.015em] text-white">
                  {firstAvailableTest.title}
                </h2>

                <div className="mt-5 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                    <div className="text-[11px] font-medium uppercase tracking-[0.05em] text-slate-500">
                      Duration
                    </div>

                    <div className="mt-1 text-sm font-semibold tabular-nums text-slate-200">
                      {firstAvailableTest.duration_minutes} min
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                    <div className="text-[11px] font-medium uppercase tracking-[0.05em] text-slate-500">
                      Questions
                    </div>

                    <div className="mt-1 text-sm font-semibold tabular-nums text-slate-200">
                      {firstAvailableTest.question_count}
                    </div>
                  </div>
                </div>

                <Link
                  href={`/student/tests/${firstAvailableTest.id}`}
                  className="mt-5 block"
                >
                  <span className="flex h-10 w-full items-center justify-center rounded-lg bg-white text-[13px] font-semibold text-slate-950 transition hover:bg-slate-100">
                    Review Assessment
                    <span className="ml-2">→</span>
                  </span>
                </Link>
              </div>
            ) : (
              <div className="mt-8">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-slate-600">
                  <BookOpenIcon size={19} />
                </div>

                <h2 className="mt-5 text-base font-semibold tracking-[-0.01em] text-slate-200">
                  No assessment available
                </h2>

                <p className="mt-2 text-[13px] leading-5 text-slate-500">
                  New assessments will appear here when they become accessible
                  to your account.
                </p>

                <div className="mt-8 flex items-center justify-between border-t border-slate-800 pt-4">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.07em] text-slate-600">
                    Assessment Inventory
                  </span>

                  <span className="text-sm font-semibold tabular-nums text-slate-300">
                    {totalTests}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* =========================================================
          PERFORMANCE SNAPSHOT
      ========================================================= */}

      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              Performance Snapshot
            </div>

            <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-slate-950">
              Your assessment record
            </h2>
          </div>

          <Link
            href="/student/analytics"
            className="hidden text-[12px] font-semibold text-slate-500 transition hover:text-slate-950 sm:block"
          >
            Full analytics →
          </Link>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
            {/* Available */}
            <div className="relative p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400">
                  Available
                </span>

                <LayersIcon size={15} className="text-slate-300" />
              </div>

              <div className="mt-4 text-[32px] font-bold leading-none tracking-[-0.03em] tabular-nums text-slate-950">
                {isLoading ? "—" : totalTests}
              </div>

              <p className="mt-2 text-xs text-slate-500">
                assessments accessible to you
              </p>

              {totalTests > 0 && (
                <div className="absolute bottom-0 left-0 h-0.5 w-full bg-blue-600" />
              )}
            </div>

            {/* Completed */}
            <div className="p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400">
                  Completed
                </span>

                <CheckCircleIcon size={15} className="text-emerald-500" />
              </div>

              <div className="mt-4 text-[32px] font-bold leading-none tracking-[-0.03em] tabular-nums text-slate-950">
                {isLoading ? "—" : (overview?.completed_attempts ?? 0)}
              </div>

              <p className="mt-2 text-xs text-slate-500">
                finalized assessment attempts
              </p>
            </div>

            {/* Accuracy */}
            <div className="p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400">
                  Accuracy
                </span>

                <span
                  className={`text-[10px] font-semibold uppercase tracking-[0.05em] ${
                    averageAccuracy != null && averageAccuracy >= 70
                      ? "text-emerald-600"
                      : averageAccuracy != null
                        ? "text-amber-600"
                        : "text-slate-400"
                  }`}
                >
                  {getPerformanceLabel(averageAccuracy)}
                </span>
              </div>

              <div className="mt-4 text-[32px] font-bold leading-none tracking-[-0.03em] tabular-nums text-slate-950">
                {isLoading
                  ? "—"
                  : averageAccuracy != null
                    ? `${averageAccuracy.toFixed(1)}%`
                    : "N/A"}
              </div>

              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-slate-900 transition-all"
                  style={{
                    width: `${Math.min(
                      Math.max(averageAccuracy ?? 0, 0),
                      100,
                    )}%`,
                  }}
                />
              </div>

              <p className="mt-2 text-xs text-slate-500">
                across attempted questions
              </p>
            </div>

            {/* Average score */}
            <div className="p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400">
                  Average Score
                </span>

                <AwardIcon size={15} className="text-slate-300" />
              </div>

              <div className="mt-4 text-[32px] font-bold leading-none tracking-[-0.03em] tabular-nums text-slate-950">
                {isLoading
                  ? "—"
                  : averagePercentage != null
                    ? `${averagePercentage.toFixed(1)}%`
                    : "N/A"}
              </div>

              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all"
                  style={{
                    width: `${Math.min(
                      Math.max(averagePercentage ?? 0, 0),
                      100,
                    )}%`,
                  }}
                />
              </div>

              <p className="mt-2 text-xs text-slate-500">
                aggregate performance percentage
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================
          ERROR
      ========================================================= */}

      {errorMsg && (
        <Alert variant="error" title="Assessment Data Unavailable">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{errorMsg}</span>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchDashboardData}
            >
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {/* =========================================================
          ASSESSMENT WORKSPACE
      ========================================================= */}

      <section>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              Assessment Workspace
            </div>

            <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-slate-950">
              Upcoming & available
            </h2>

            <p className="mt-1 text-[13px] leading-5 text-slate-500">
              Review assessment requirements before starting an attempt.
            </p>
          </div>

          <Link
            href="/student/tests"
            className="inline-flex items-center text-[12px] font-semibold text-slate-500 transition hover:text-slate-950"
          >
            View catalog
            <span className="ml-1">→</span>
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="rounded-2xl border border-slate-200 bg-white p-5"
              >
                <Skeleton className="h-5 w-24" />
                <Skeleton className="mt-5 h-6 w-3/4" />
                <Skeleton className="mt-3 h-10 w-full" />
                <Skeleton className="mt-5 h-20 w-full" />
                <Skeleton className="mt-5 h-10 w-full" />
              </div>
            ))}
          </div>
        ) : tests.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white">
            <EmptyState
              icon={BookOpenIcon}
              title="No Assessments Available"
              description="There are no published assessments accessible for your account at this moment."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {tests.slice(0, 3).map((test, index) => (
              <article
                key={test.id}
                className="group flex min-h-[330px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-lg"
              >
                <div
                  className={`h-1 ${
                    test.is_available ? "bg-blue-600" : "bg-slate-300"
                  }`}
                />

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-3">
                    <Badge
                      variant="neutral"
                      size="sm"
                      className="text-[10px] font-medium"
                    >
                      {test.subject}
                    </Badge>

                    <span
                      className={`text-[10px] font-semibold uppercase tracking-[0.05em] ${
                        test.is_available
                          ? "text-emerald-600"
                          : "text-amber-600"
                      }`}
                    >
                      {test.is_available ? "Available now" : "Scheduled"}
                    </span>
                  </div>

                  <div className="mt-5 flex items-start justify-between gap-4">
                    <div>
                      <span className="text-[11px] font-medium tabular-nums text-slate-400">
                        0{index + 1}
                      </span>

                      <h3 className="mt-1 line-clamp-2 text-[17px] font-semibold leading-6 tracking-[-0.015em] text-slate-950">
                        {test.title}
                      </h3>
                    </div>

                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400 transition group-hover:border-slate-300 group-hover:text-slate-700">
                      <BookOpenIcon size={16} />
                    </div>
                  </div>

                  {test.description ? (
                    <p className="mt-3 line-clamp-2 text-[13px] leading-5 text-slate-500">
                      {test.description}
                    </p>
                  ) : (
                    <p className="mt-3 text-[13px] leading-5 text-slate-400">
                      Review the assessment instructions before beginning.
                    </p>
                  )}

                  {test.topics && test.topics.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {test.topics.slice(0, 3).map((topic, topicIndex) => (
                        <span
                          key={topicIndex}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-medium text-slate-600"
                        >
                          {topic}
                        </span>
                      ))}

                      {test.topics.length > 3 && (
                        <span className="self-center text-[10px] text-slate-400">
                          +{test.topics.length - 3}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-auto pt-5">
                    <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-slate-50">
                      <div className="px-3 py-3">
                        <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.05em] text-slate-400">
                          <ClockIcon size={11} />
                          Time
                        </div>

                        <div className="mt-1 text-[13px] font-semibold tabular-nums text-slate-900">
                          {test.duration_minutes}m
                        </div>
                      </div>

                      <div className="px-3 py-3">
                        <div className="text-[10px] font-medium uppercase tracking-[0.05em] text-slate-400">
                          Questions
                        </div>

                        <div className="mt-1 text-[13px] font-semibold tabular-nums text-slate-900">
                          {test.question_count}
                        </div>
                      </div>

                      <div className="px-3 py-3">
                        <div className="text-[10px] font-medium uppercase tracking-[0.05em] text-slate-400">
                          Marks
                        </div>

                        <div className="mt-1 text-[13px] font-semibold tabular-nums text-slate-900">
                          {test.max_marks}
                        </div>
                      </div>
                    </div>

                    <Link
                      href={`/student/tests/${test.id}`}
                      className="mt-3 block"
                    >
                      <span className="flex h-10 w-full items-center justify-center rounded-lg bg-slate-950 text-[13px] font-semibold text-white transition hover:bg-slate-800">
                        Review Assessment
                        <span className="ml-2 transition-transform group-hover:translate-x-0.5">
                          →
                        </span>
                      </span>
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* =========================================================
          RECENT SCORECARDS
      ========================================================= */}

      {recentHistory.length > 0 && (
        <section>
          <div className="mb-4 flex items-end justify-between">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Performance History
              </div>

              <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-slate-950">
                Recent scorecards
              </h2>
            </div>

            <Link
              href="/student/analytics"
              className="text-[12px] font-semibold text-slate-500 transition hover:text-slate-950"
            >
              Full history →
            </Link>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="hidden grid-cols-[1fr_130px_130px_150px_130px] border-b border-slate-200 bg-slate-50 px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-400 md:grid">
              <span>Assessment</span>
              <span>Score</span>
              <span>Performance</span>
              <span>Submitted</span>
              <span className="text-right">Action</span>
            </div>

            <div className="divide-y divide-slate-100">
              {recentHistory.map((item) => (
                <div
                  key={item.attempt_id}
                  className="grid gap-4 px-5 py-4 transition hover:bg-slate-50/70 md:grid-cols-[1fr_130px_130px_150px_130px] md:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {item.test_title}
                      </span>

                      <Badge
                        variant="neutral"
                        size="sm"
                        className="hidden shrink-0 text-[10px] font-medium sm:inline-flex"
                      >
                        {item.subject}
                      </Badge>
                    </div>

                    <div className="mt-1 text-[12px] text-slate-400">
                      Finalized assessment result
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-[0.05em] text-slate-400 md:hidden">
                      Score
                    </div>

                    <span className="text-sm font-semibold tabular-nums text-slate-900">
                      {item.score}{" "}
                      <span className="font-normal text-slate-400">
                        / {item.max_score}
                      </span>
                    </span>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-[0.05em] text-slate-400 md:hidden">
                      Performance
                    </div>

                    <span
                      className={`text-sm font-semibold tabular-nums ${
                        Number(item.percentage) >= 70
                          ? "text-emerald-600"
                          : "text-slate-900"
                      }`}
                    >
                      {item.percentage}%
                    </span>
                  </div>

                  <div className="text-[12px] text-slate-400">
                    {formatDateTime(item.submitted_at)}
                  </div>

                  <div className="md:text-right">
                    <Link
                      href={`/student/attempts/${item.attempt_id}/result`}
                    >
                      <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-[11px] font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950">
                        <AwardIcon size={13} />
                        Scorecard →
                      </span>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* =========================================================
          INTEGRITY / PLATFORM TRUST
      ========================================================= */}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="grid lg:grid-cols-[1fr_auto]">
          <div className="p-6 sm:p-7">
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
                <AlertCircleIcon size={18} />
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-slate-950">
                    Assessment integrity
                  </h3>

                  <span className="rounded-md bg-emerald-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.05em] text-emerald-700">
                    Server authoritative
                  </span>
                </div>

                <p className="mt-2 max-w-3xl text-[13px] leading-5 text-slate-500">
                  Assessment timing, attempt validation, answer synchronization,
                  and final scoring are controlled by the TestRank assessment
                  platform.
                </p>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 bg-slate-50 px-6 py-5 lg:flex lg:min-w-[230px] lg:items-center lg:border-l lg:border-t-0">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-slate-400">
                Platform state
              </div>

              <div className="mt-2 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />

                <span className="text-[13px] font-semibold text-slate-800">
                  Operational
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================
          MOBILE ANALYTICS LINK
      ========================================================= */}

      <div className="sm:hidden">
        <Link
          href="/student/analytics"
          className="flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          Open Performance Analytics →
        </Link>
      </div>
    </div>
  );
}