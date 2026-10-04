"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";

import {
  getStudentOverview,
  getStudentHistory,
  getStudentSubjects,
  getStudentTestAnalytics,
  type StudentOverviewAnalytics,
  type StudentHistoryItem,
  type StudentSubjectAnalytics,
  type StudentTestAnalytics,
} from "@/features/analytics";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "@/components/ui/pagination";

import {
  BarChartIcon,
  CheckCircleIcon,
  ClockIcon,
  LayersIcon,
  AlertCircleIcon,
  BookOpenIcon,
  RefreshCwIcon,
  AwardIcon,
} from "@/components/ui/icons";

function formatSeconds(secs: number): string {
  if (!secs || secs <= 0) return "0s";

  const mins = Math.floor(secs / 60);
  const remainingSecs = secs % 60;

  if (mins === 0) return `${remainingSecs}s`;

  return `${mins}m ${remainingSecs}s`;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getPerformanceTone(value: number) {
  if (value >= 80) {
    return {
      label: "Excellent",
      text: "text-emerald-600",
      bg: "bg-emerald-500",
      soft: "bg-emerald-50",
      border: "border-emerald-100",
    };
  }

  if (value >= 65) {
    return {
      label: "Strong",
      text: "text-blue-600",
      bg: "bg-blue-600",
      soft: "bg-blue-50",
      border: "border-blue-100",
    };
  }

  if (value >= 40) {
    return {
      label: "Developing",
      text: "text-amber-600",
      bg: "bg-amber-500",
      soft: "bg-amber-50",
      border: "border-amber-100",
    };
  }

  return {
    label: "Needs attention",
    text: "text-red-600",
    bg: "bg-red-500",
    soft: "bg-red-50",
    border: "border-red-100",
  };
}

export default function StudentAnalyticsPage() {
  const [overview, setOverview] = useState<StudentOverviewAnalytics | null>(null);

  const [subjects, setSubjects] = useState<StudentSubjectAnalytics[]>([]);

  const [historyItems, setHistoryItems] = useState<StudentHistoryItem[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);

  const [selectedSubject, setSelectedSubject] = useState("");
  const [sortBy, setSortBy] = useState<"submitted_at" | "percentage" | "score" | "test_title">(
    "submitted_at"
  );

  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [testDetail, setTestDetail] = useState<StudentTestAnalytics | null>(null);
  const [isLoadingTestDetail, setIsLoadingTestDetail] = useState(false);

  const [isLoadingOverview, setIsLoadingOverview] = useState(true);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isLoading = isLoadingOverview || isLoadingHistory;

  const loadOverviewAndSubjects = useCallback(async () => {
    setIsLoadingOverview(true);

    try {
      const [overviewData, subjectData] = await Promise.all([
        getStudentOverview(),
        getStudentSubjects(),
      ]);

      setOverview(overviewData);
      setSubjects(subjectData);
    } catch {
      setErrorMsg("Failed to load analytics overview. Please verify your network connection.");
    } finally {
      setIsLoadingOverview(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setIsLoadingHistory(true);

    try {
      const historyData = await getStudentHistory({
        page: historyPage,
        page_size: 8,
        subject: selectedSubject || undefined,
        sort_by: sortBy,
        sort_dir: sortDir,
      });

      setHistoryItems(historyData.items);
      setHistoryTotal(historyData.total);
      setHistoryTotalPages(historyData.total_pages);
    } catch {
      setErrorMsg("Failed to load attempt history. Please verify your network connection.");
    } finally {
      setIsLoadingHistory(false);
    }
  }, [historyPage, selectedSubject, sortBy, sortDir]);

  useEffect(() => {
    loadOverviewAndSubjects();
  }, [loadOverviewAndSubjects]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const loadData = useCallback(async () => {
    setErrorMsg(null);

    await Promise.all([loadOverviewAndSubjects(), loadHistory()]);
  }, [loadOverviewAndSubjects, loadHistory]);

  const loadTestDetail = async (testId: string) => {
    setSelectedTestId(testId);
    setIsLoadingTestDetail(true);

    try {
      const detail = await getStudentTestAnalytics(testId);
      setTestDetail(detail);
    } catch {
      setTestDetail(null);
    } finally {
      setIsLoadingTestDetail(false);
    }
  };

  const averagePercentage = Number(overview?.average_percentage ?? 0);
  const averageAccuracy = Number(overview?.average_accuracy ?? 0);

  const scoreTone = getPerformanceTone(averagePercentage);
  const accuracyTone = getPerformanceTone(averageAccuracy);

  const bestSubject =
    subjects.length > 0
      ? [...subjects].sort((a, b) => Number(b.accuracy) - Number(a.accuracy))[0]
      : null;

  const weakestSubject =
    subjects.length > 0
      ? [...subjects].sort((a, b) => Number(a.accuracy) - Number(b.accuracy))[0]
      : null;

  const totalCorrect = Number(overview?.total_correct_answers ?? 0);

  const totalAnswered = Number(overview?.total_answered_questions ?? 0);

  const totalIncorrect = Math.max(totalAnswered - totalCorrect, 0);

  const correctRatio = totalAnswered > 0 ? (totalCorrect / totalAnswered) * 100 : 0;

  const incorrectRatio = totalAnswered > 0 ? (totalIncorrect / totalAnswered) * 100 : 0;

  return (
    <>
      <div className={`space-y-8 pb-16 ${selectedTestId ? "lg:pr-[420px]" : ""}`}>
        {/* =========================================================
            HERO
        ========================================================= */}
        <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white">
          <div className="pointer-events-none absolute right-[-90px] top-[-120px] h-[280px] w-[280px] rounded-full border-[30px] border-slate-800/70" />

          <div className="pointer-events-none absolute bottom-[-150px] left-[45%] h-[270px] w-[270px] rounded-full border border-slate-800" />

          <div className="relative p-7 sm:p-9">
            <div className="flex flex-col gap-8 xl:flex-row xl:items-end xl:justify-between">
              <div>
                <div className="mb-4 flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-blue-400" />

                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-blue-400">
                    Performance Intelligence
                  </span>

                  <span className="h-px w-8 bg-slate-700" />

                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">
                    CANDIDATE ANALYTICS
                  </span>
                </div>

                <h1 className="text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
                  Your performance,
                  <br />
                  <span className="text-slate-500">measured over time.</span>
                </h1>

                <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-400">
                  Review your assessment record, subject mastery, accuracy, completion behavior, and
                  individual test performance.
                </p>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={loadData}
                disabled={isLoading}
                className="w-fit border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white"
              >
                <RefreshCwIcon size={14} className={isLoading ? "mr-1.5 animate-spin" : "mr-1.5"} />
                Refresh
              </Button>
            </div>

            {/* Hero KPI row */}
            <div className="mt-9 grid grid-cols-2 divide-x divide-y divide-slate-800 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 sm:grid-cols-4 sm:divide-y-0">
              <div className="p-4 sm:p-5">
                <div className="font-mono text-[9px] uppercase tracking-[0.13em] text-slate-500">
                  Completed
                </div>

                <div className="mt-2 font-mono text-2xl font-semibold text-white">
                  {isLoadingOverview ? "—" : (overview?.completed_attempts ?? 0)}
                </div>

                <div className="mt-1 text-[10px] text-slate-500">
                  of {overview?.total_attempts ?? 0} started
                </div>
              </div>

              <div className="p-4 sm:p-5">
                <div className="font-mono text-[9px] uppercase tracking-[0.13em] text-slate-500">
                  Average Score
                </div>

                <div className="mt-2 font-mono text-2xl font-semibold text-white">
                  {isLoadingOverview ? "—" : `${averagePercentage.toFixed(1)}%`}
                </div>

                <div className={`mt-1 text-[10px] ${scoreTone.text}`}>{scoreTone.label}</div>
              </div>

              <div className="p-4 sm:p-5">
                <div className="font-mono text-[9px] uppercase tracking-[0.13em] text-slate-500">
                  Accuracy
                </div>

                <div className="mt-2 font-mono text-2xl font-semibold text-white">
                  {isLoadingOverview ? "—" : `${averageAccuracy.toFixed(1)}%`}
                </div>

                <div className={`mt-1 text-[10px] ${accuracyTone.text}`}>{accuracyTone.label}</div>
              </div>

              <div className="p-4 sm:p-5">
                <div className="font-mono text-[9px] uppercase tracking-[0.13em] text-slate-500">
                  Avg Duration
                </div>

                <div className="mt-2 font-mono text-2xl font-semibold text-white">
                  {isLoadingOverview
                    ? "—"
                    : formatSeconds(overview?.average_completion_time_seconds ?? 0)}
                </div>

                <div className="mt-1 text-[10px] text-slate-500">average completion</div>
              </div>
            </div>
          </div>
        </section>

        {/* =========================================================
            ERROR
        ========================================================= */}
        {errorMsg && (
          <Alert variant="error">
            <AlertCircleIcon size={16} />

            <div className="flex-1 text-sm">{errorMsg}</div>

            <Button variant="outline" size="sm" onClick={loadData}>
              Retry
            </Button>
          </Alert>
        )}

        {/* =========================================================
            PERFORMANCE SIGNALS
        ========================================================= */}
        <section>
          <div className="mb-4">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              Performance Signals
            </div>

            <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-950">
              What your data says
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Accuracy distribution */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-950">Answer accuracy</div>

                  <div className="mt-1 text-xs text-slate-500">Correct vs incorrect responses</div>
                </div>

                <CheckCircleIcon size={17} className="text-emerald-500" />
              </div>

              <div className="mt-7 flex items-end gap-3">
                <span className="font-mono text-4xl font-semibold tracking-tight text-slate-950">
                  {isLoadingOverview ? "—" : `${averageAccuracy.toFixed(1)}%`}
                </span>

                <span className="mb-1 rounded-md bg-emerald-50 px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.08em] text-emerald-700">
                  Accuracy
                </span>
              </div>

              <div className="mt-6 h-3 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{
                    width: `${Math.min(Math.max(correctRatio, 0), 100)}%`,
                  }}
                />
              </div>

              <div className="mt-3 flex justify-between font-mono text-[10px]">
                <span className="text-emerald-600">{totalCorrect} correct</span>

                <span className="text-red-500">{totalIncorrect} incorrect</span>
              </div>
            </div>

            {/* Completion */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-950">Completion rate</div>

                  <div className="mt-1 text-xs text-slate-500">
                    Started assessments that reached final submission
                  </div>
                </div>

                <BarChartIcon size={17} className="text-blue-600" />
              </div>

              <div className="mt-7 flex items-end gap-3">
                <span className="font-mono text-4xl font-semibold tracking-tight text-slate-950">
                  {overview?.total_attempts
                    ? `${(
                        ((overview.completed_attempts ?? 0) / overview.total_attempts) *
                        100
                      ).toFixed(1)}%`
                    : "0%"}
                </span>
              </div>

              <div className="mt-6 h-3 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all"
                  style={{
                    width: `${Math.min(
                      overview?.total_attempts
                        ? ((overview.completed_attempts ?? 0) / overview.total_attempts) * 100
                        : 0,
                      100
                    )}%`,
                  }}
                />
              </div>

              <div className="mt-3 flex justify-between font-mono text-[10px]">
                <span className="text-blue-600">{overview?.completed_attempts ?? 0} completed</span>

                <span className="text-slate-400">{overview?.total_attempts ?? 0} started</span>
              </div>
            </div>

            {/* Best / weakest */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-950">Subject signals</div>

                  <div className="mt-1 text-xs text-slate-500">
                    Based on recorded subject accuracy
                  </div>
                </div>

                <BookOpenIcon size={17} className="text-slate-400" />
              </div>

              {bestSubject ? (
                <div className="mt-6 space-y-3">
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3.5">
                    <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-emerald-600">
                      Highest mastery
                    </div>

                    <div className="mt-1 flex items-end justify-between gap-3">
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {bestSubject.subject}
                      </span>

                      <span className="font-mono text-lg font-semibold text-emerald-600">
                        {bestSubject.accuracy}%
                      </span>
                    </div>
                  </div>

                  {weakestSubject && (
                    <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-3.5">
                      <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-amber-600">
                        Review focus
                      </div>

                      <div className="mt-1 flex items-end justify-between gap-3">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {weakestSubject.subject}
                        </span>

                        <span className="font-mono text-lg font-semibold text-amber-600">
                          {weakestSubject.accuracy}%
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-7 rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-400">
                  Complete assessments to generate subject signals.
                </div>
              )}
            </div>
          </div>
        </section>

        {/* =========================================================
            SUBJECT MASTERY
        ========================================================= */}
        <section>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Subject Intelligence
              </div>

              <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-950">
                Mastery by subject
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Compare accuracy, average score, and completed attempts.
              </p>
            </div>
          </div>

          {isLoadingOverview ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <Skeleton className="h-5 w-32" />
                  <Skeleton className="mt-5 h-8 w-20" />
                  <Skeleton className="mt-5 h-2 w-full" />
                  <Skeleton className="mt-4 h-4 w-40" />
                </div>
              ))}
            </div>
          ) : subjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <BookOpenIcon size={28} className="mx-auto text-slate-300" />

              <div className="mt-3 text-sm font-semibold text-slate-700">No subject data yet</div>

              <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-400">
                Complete assessments to generate your subject mastery profile.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {subjects.map((subj, index) => {
                const accuracy = Math.min(Math.max(Number(subj.accuracy) || 0, 0), 100);

                const tone = getPerformanceTone(accuracy);

                return (
                  <div
                    key={subj.subject}
                    className="group rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 font-mono text-[10px] font-semibold text-slate-500">
                          {String(index + 1).padStart(2, "0")}
                        </div>

                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-slate-950">
                            {subj.subject}
                          </h3>

                          <p className="mt-1 text-[10px] text-slate-400">
                            {subj.completed_attempts} completed
                          </p>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 rounded-md px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.08em] ${tone.soft} ${tone.text}`}
                      >
                        {tone.label}
                      </span>
                    </div>

                    <div className="mt-6 flex items-end justify-between">
                      <div>
                        <div className="font-mono text-3xl font-semibold tracking-tight text-slate-950">
                          {subj.accuracy}%
                        </div>

                        <div className="mt-1 text-[10px] uppercase tracking-[0.08em] text-slate-400">
                          Accuracy
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-5 text-right">
                        <div>
                          <div className="font-mono text-sm font-semibold text-slate-900">
                            {subj.average_score}
                          </div>

                          <div className="mt-1 text-[9px] uppercase tracking-[0.08em] text-slate-400">
                            Avg score
                          </div>
                        </div>

                        <div>
                          <div className="font-mono text-sm font-semibold text-slate-900">
                            {subj.average_percentage}%
                          </div>

                          <div className="mt-1 text-[9px] uppercase tracking-[0.08em] text-slate-400">
                            Avg %
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5">
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all ${tone.bg}`}
                          style={{
                            width: `${accuracy}%`,
                          }}
                        />
                      </div>

                      <div className="mt-2 flex justify-between text-[9px] text-slate-400">
                        <span>0</span>
                        <span>50</span>
                        <span>100</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* =========================================================
            HISTORY
        ========================================================= */}
        <section>
          <div className="mb-4 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                Assessment History
              </div>

              <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-950">
                Performance log
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Your finalized assessment results and response breakdown.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by subject"
                value={selectedSubject}
                onChange={(e) => {
                  setSelectedSubject(e.target.value);
                  setHistoryPage(1);
                }}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700 outline-none focus:border-slate-900"
              >
                <option value="">All Subjects</option>

                {subjects.map((subject) => (
                  <option key={subject.subject} value={subject.subject}>
                    {subject.subject}
                  </option>
                ))}
              </select>

              <select
                aria-label="Sort results by"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(
                    e.target.value as "submitted_at" | "percentage" | "score" | "test_title"
                  );

                  setHistoryPage(1);
                }}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700 outline-none focus:border-slate-900"
              >
                <option value="submitted_at">Sort by Date</option>
                <option value="percentage">Sort by Percentage</option>
                <option value="score">Sort by Score</option>
                <option value="test_title">Sort by Title</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setSortDir(sortDir === "asc" ? "desc" : "asc");
                  setHistoryPage(1);
                }}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-mono text-[10px] font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                {sortDir === "desc" ? "DESC ↓" : "ASC ↑"}
              </button>
            </div>
          </div>

          {isLoadingHistory ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-20 w-full rounded-xl" />
              ))}
            </div>
          ) : historyItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <CheckCircleIcon size={30} className="mx-auto text-slate-300" />

              <div className="mt-4 text-sm font-semibold text-slate-700">No assessment results</div>

              <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-400">
                Complete an assessment to start building your performance history.
              </p>

              <Link href="/student/tests">
                <Button variant="primary" size="sm" className="mt-5">
                  Browse Assessments
                </Button>
              </Link>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {/* Desktop heading */}
              <div className="hidden grid-cols-[1fr_100px_110px_145px_125px] border-b border-slate-200 bg-slate-50 px-5 py-3 text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400 lg:grid">
                <span>Assessment</span>
                <span>Score</span>
                <span>Performance</span>
                <span>Submitted</span>
                <span className="text-right">Analysis</span>
              </div>

              <div className="divide-y divide-slate-100">
                {historyItems.map((item) => {
                  const percentage = Number(item.percentage);
                  const tone = getPerformanceTone(percentage);

                  return (
                    <div
                      key={item.result_id}
                      className="group grid gap-4 px-5 py-5 transition hover:bg-slate-50/70 lg:grid-cols-[1fr_100px_110px_145px_125px] lg:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                            <LayersIcon size={14} />
                          </div>

                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-slate-950">
                              {item.test_title}
                            </div>

                            <div className="mt-1 flex items-center gap-2">
                              <span className="text-[10px] text-slate-400">{item.subject}</span>

                              <span className="text-slate-300">•</span>

                              <span className="font-mono text-[10px] text-slate-400">
                                Attempt #{item.attempt_number}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div>
                        <div className="mb-1 text-[9px] uppercase tracking-[0.08em] text-slate-400 lg:hidden">
                          Score
                        </div>

                        <span className="font-mono text-sm font-semibold text-slate-900">
                          {item.score}
                          <span className="text-slate-400"> / {item.max_score}</span>
                        </span>
                      </div>

                      <div>
                        <div className="mb-1 text-[9px] uppercase tracking-[0.08em] text-slate-400 lg:hidden">
                          Performance
                        </div>

                        <span
                          className={`inline-flex rounded-md px-2 py-1 font-mono text-[10px] font-semibold ${tone.soft} ${tone.text}`}
                        >
                          {item.percentage}%
                        </span>
                      </div>

                      <div>
                        <div className="mb-1 text-[9px] uppercase tracking-[0.08em] text-slate-400 lg:hidden">
                          Submitted
                        </div>

                        <div className="font-mono text-[10px] text-slate-500">
                          {formatDate(item.submitted_at)}
                        </div>

                        <div className="mt-1 flex items-center gap-1 text-[9px] text-slate-400">
                          <ClockIcon size={10} />
                          {formatSeconds(item.time_taken_seconds)}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 lg:justify-end">
                        <div className="font-mono text-[10px] text-slate-400 lg:hidden">
                          {item.correct_count}C · {item.incorrect_count}I · {item.unanswered_count}U
                        </div>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => loadTestDetail(item.test_id)}
                          className="text-[10px]"
                        >
                          Test Intelligence →
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {historyTotalPages > 1 && (
            <div className="mt-5">
              <Pagination
                currentPage={historyPage}
                totalPages={historyTotalPages}
                totalItems={historyTotal}
                pageSize={8}
                onPageChange={setHistoryPage}
              />
            </div>
          )}
        </section>

        {/* =========================================================
            TRUST FOOTER
        ========================================================= */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
                <BarChartIcon size={16} className="text-slate-600" />
              </div>

              <div>
                <div className="text-sm font-semibold text-slate-900">Analytics integrity</div>

                <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">
                  Performance metrics are derived from finalized assessment results and
                  authoritative server-side evaluation data.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />

              <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                Data synchronized
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* =========================================================
          TEST INTELLIGENCE DRAWER
      ========================================================= */}
      {selectedTestId && (
        <>
          <button
            type="button"
            aria-label="Close test intelligence"
            onClick={() => setSelectedTestId(null)}
            className="fixed inset-0 z-40 bg-slate-950/20 backdrop-blur-[1px]"
          />

          <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[410px] flex-col border-l border-slate-200 bg-white shadow-2xl">
            {/* Drawer header */}
            <div className="border-b border-slate-200 bg-slate-950 px-6 py-6 text-white">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                    Test Intelligence
                  </div>

                  <h2 className="mt-2 line-clamp-2 text-lg font-semibold leading-6">
                    {testDetail?.test_title ?? "Loading..."}
                  </h2>

                  <p className="mt-1 text-[11px] text-slate-400">
                    Historical performance and attempt progression.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedTestId(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                >
                  ×
                </button>
              </div>
            </div>

            {/* Drawer content */}
            <div className="flex-1 overflow-y-auto p-5">
              {isLoadingTestDetail ? (
                <div className="space-y-4">
                  <Skeleton className="h-28 w-full rounded-xl" />
                  <Skeleton className="h-20 w-full rounded-xl" />
                  <Skeleton className="h-20 w-full rounded-xl" />
                  <Skeleton className="h-20 w-full rounded-xl" />
                </div>
              ) : testDetail ? (
                <div className="space-y-6">
                  {/* Summary */}
                  <div>
                    <div className="mb-3 font-mono text-[9px] font-semibold uppercase tracking-[0.13em] text-slate-400">
                      Performance summary
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="text-[9px] uppercase tracking-[0.08em] text-slate-400">
                          Best score
                        </div>

                        <div className="mt-2 font-mono text-lg font-semibold text-slate-950">
                          {testDetail.best_score ?? "N/A"}
                        </div>

                        <div className="mt-1 font-mono text-[10px] text-emerald-600">
                          {testDetail.best_percentage}%
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="text-[9px] uppercase tracking-[0.08em] text-slate-400">
                          Latest
                        </div>

                        <div className="mt-2 font-mono text-lg font-semibold text-slate-950">
                          {testDetail.latest_score ?? "N/A"}
                        </div>

                        <div className="mt-1 font-mono text-[10px] text-blue-600">
                          {testDetail.latest_percentage}%
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="text-[9px] uppercase tracking-[0.08em] text-slate-400">
                          Accuracy
                        </div>

                        <div className="mt-2 font-mono text-lg font-semibold text-emerald-600">
                          {testDetail.accuracy}%
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="text-[9px] uppercase tracking-[0.08em] text-slate-400">
                          Avg time
                        </div>

                        <div className="mt-2 font-mono text-lg font-semibold text-slate-950">
                          {formatSeconds(testDetail.average_time_taken_seconds)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Performance bar */}
                  <div className="rounded-xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800">
                        Current performance
                      </span>

                      <span className="font-mono text-xs font-semibold text-slate-950">
                        {testDetail.latest_percentage}%
                      </span>
                    </div>

                    <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all"
                        style={{
                          width: `${Math.min(
                            Math.max(Number(testDetail.latest_percentage) || 0, 0),
                            100
                          )}%`,
                        }}
                      />
                    </div>

                    <div className="mt-2 flex justify-between font-mono text-[9px] text-slate-400">
                      <span>0%</span>
                      <span>50%</span>
                      <span>100%</span>
                    </div>
                  </div>

                  {/* Attempt progression */}
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <div>
                        <div className="font-mono text-[9px] font-semibold uppercase tracking-[0.13em] text-slate-400">
                          Attempt progression
                        </div>

                        <div className="mt-1 text-sm font-semibold text-slate-900">
                          Your attempts
                        </div>
                      </div>

                      <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[9px] text-slate-500">
                        {testDetail.attempts.length} total
                      </span>
                    </div>

                    <div className="space-y-2">
                      {testDetail.attempts.map((attempt, index) => (
                        <div
                          key={attempt.attempt_id}
                          className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 font-mono text-[10px] font-semibold text-slate-600">
                                {String(index + 1).padStart(2, "0")}
                              </div>

                              <div>
                                <div className="text-xs font-semibold text-slate-900">
                                  Attempt #{attempt.attempt_number}
                                </div>

                                <div className="mt-1">
                                  <Badge
                                    variant={attempt.status === "SUBMITTED" ? "success" : "neutral"}
                                    size="sm"
                                  >
                                    {attempt.status}
                                  </Badge>
                                </div>
                              </div>
                            </div>

                            {attempt.score !== null ? (
                              <div className="text-right">
                                <div className="font-mono text-sm font-semibold text-slate-950">
                                  {attempt.score}
                                </div>

                                <div className="mt-1 font-mono text-[10px] text-blue-600">
                                  {attempt.percentage}%
                                </div>
                              </div>
                            ) : (
                              <span className="font-mono text-[9px] uppercase text-slate-400">
                                In progress
                              </span>
                            )}
                          </div>

                          {attempt.time_taken_seconds !== null && (
                            <div className="mt-4 flex items-center gap-1.5 border-t border-slate-100 pt-3 font-mono text-[10px] text-slate-400">
                              <ClockIcon size={11} />

                              {formatSeconds(attempt.time_taken_seconds)}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">
                  <AlertCircleIcon size={24} className="mx-auto text-slate-300" />

                  <div className="mt-3 text-sm font-semibold text-slate-700">
                    Test intelligence unavailable
                  </div>

                  <p className="mt-1 text-xs text-slate-400">
                    The requested assessment analytics could not be retrieved.
                  </p>
                </div>
              )}
            </div>
          </aside>
        </>
      )}
    </>
  );
}
