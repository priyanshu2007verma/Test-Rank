"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

import { useDebounce } from "@/hooks";

import {
  getAdminOverview,
  getAdminTestsAnalytics,
  getAdminTestDetail,
  getAdminQuestionsAnalytics,
  getAdminSubjectsAnalytics,
  type AdminOverviewAnalytics,
  type AdminTestAnalyticsSummary,
  type AdminTestDetailAnalytics,
  type AdminQuestionBankAnalyticsItem,
  type AdminSubjectAnalyticsItem,
} from "@/features/analytics";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

import {
  BarChartIcon,
  LayersIcon,
  BookOpenIcon,
  SearchIcon,
  CheckCircleIcon,
  AlertCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  RefreshCwIcon,
  ClockIcon,
} from "@/components/ui/icons";

type AnalyticsTab = "tests" | "questions" | "subjects";

function formatSeconds(secs: number): string {
  if (!secs || secs <= 0) return "0s";

  const mins = Math.floor(secs / 60);
  const remainingSecs = secs % 60;

  if (mins === 0) return `${remainingSecs}s`;

  return `${mins}m ${remainingSecs}s`;
}

function metricTone(value: number) {
  if (value >= 70) return "text-emerald-600";
  if (value >= 40) return "text-amber-600";
  return "text-red-500";
}

function progressWidth(value: number) {
  return `${Math.min(100, Math.max(0, Number(value) || 0))}%`;
}

export default function AdminAnalyticsPage() {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>("tests");

  const [overview, setOverview] = useState<AdminOverviewAnalytics | null>(null);

  const [tests, setTests] = useState<AdminTestAnalyticsSummary[]>([]);
  const [testTotal, setTestTotal] = useState(0);
  const [testPage, setTestPage] = useState(1);
  const [testTotalPages, setTestTotalPages] = useState(1);
  const [testSearch, setTestSearch] = useState("");
  const debouncedTestSearch = useDebounce(testSearch, 300);
  const [testSubject, setTestSubject] = useState("");
  const debouncedTestSubject = useDebounce(testSubject, 300);
  const [testStatus, setTestStatus] = useState("");

  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [testDetail, setTestDetail] = useState<AdminTestDetailAnalytics | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const [questions, setQuestions] = useState<AdminQuestionBankAnalyticsItem[]>([]);
  const [qTotal, setQTotal] = useState(0);
  const [qPage, setQPage] = useState(1);
  const [qTotalPages, setQTotalPages] = useState(1);
  const [qSearch, setQSearch] = useState("");
  const debouncedQSearch = useDebounce(qSearch, 300);
  const [qSubject, setQSubject] = useState("");
  const debouncedQSubject = useDebounce(qSubject, 300);
  const [qDifficulty, setQDifficulty] = useState("");

  const [subjects, setSubjects] = useState<AdminSubjectAnalyticsItem[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isTestsLoading, setIsTestsLoading] = useState(false);
  const [isQuestionsLoading, setIsQuestionsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setTestPage(1);
  }, [debouncedTestSearch, debouncedTestSubject, testStatus]);

  useEffect(() => {
    setQPage(1);
  }, [debouncedQSearch, debouncedQSubject, qDifficulty]);

  const fetchOverview = useCallback(async () => {
    try {
      const data = await getAdminOverview();
      setOverview(data);
    } catch {
      setErrorMsg("Failed to load platform overview metrics.");
    }
  }, []);

  const fetchTests = useCallback(async () => {
    setIsTestsLoading(true);

    try {
      const data = await getAdminTestsAnalytics({
        page: testPage,
        page_size: 10,
        search: debouncedTestSearch || undefined,
        subject: debouncedTestSubject || undefined,
        status: testStatus || undefined,
      });

      setTests(data.items);
      setTestTotal(data.total);
      setTestTotalPages(data.total_pages);
    } catch {
      setErrorMsg("Failed to load test analytics catalog.");
    } finally {
      setIsTestsLoading(false);
    }
  }, [testPage, debouncedTestSearch, debouncedTestSubject, testStatus]);

  const fetchQuestions = useCallback(async () => {
    setIsQuestionsLoading(true);

    try {
      const data = await getAdminQuestionsAnalytics({
        page: qPage,
        page_size: 10,
        search: debouncedQSearch || undefined,
        subject: debouncedQSubject || undefined,
        difficulty: qDifficulty || undefined,
      });

      setQuestions(data.items);
      setQTotal(data.total);
      setQTotalPages(data.total_pages);
    } catch {
      setErrorMsg("Failed to load question bank analytics.");
    } finally {
      setIsQuestionsLoading(false);
    }
  }, [qPage, debouncedQSearch, debouncedQSubject, qDifficulty]);

  const fetchSubjects = useCallback(async () => {
    try {
      const data = await getAdminSubjectsAnalytics();
      setSubjects(data);
    } catch {
      setErrorMsg("Failed to load subject aggregates.");
    }
  }, []);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);

    await Promise.all([fetchOverview(), fetchTests(), fetchQuestions(), fetchSubjects()]);

    setIsLoading(false);
  }, [fetchOverview, fetchTests, fetchQuestions, fetchSubjects]);

  const hasMounted = useRef(false);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      loadAll();
    }
  }, [loadAll]);

  useEffect(() => {
    if (hasMounted.current) {
      fetchTests();
    }
  }, [fetchTests]);

  useEffect(() => {
    if (hasMounted.current) {
      fetchQuestions();
    }
  }, [fetchQuestions]);

  const handleInspectTest = async (testId: string) => {
    setSelectedTestId(testId);
    setTestDetail(null);
    setIsLoadingDetail(true);

    try {
      const detail = await getAdminTestDetail(testId);
      setTestDetail(detail);
    } catch {
      setTestDetail(null);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const closeInspector = () => {
    setSelectedTestId(null);
    setTestDetail(null);
  };

  const topSubjectScore =
    subjects.length > 0
      ? Math.max(...subjects.map((subject) => Number(subject.average_percentage) || 0))
      : 0;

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
        {/* HEADER                                                           */}
        {/* ================================================================ */}

        <header className="flex flex-col gap-5 border-b border-slate-200 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-600">
              <BarChartIcon size={13} />
              <span>Analytics / Platform Intelligence</span>
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              Analytics
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Assessment performance, candidate behavior, and question-level signals across
              TestRank.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={loadAll}
            disabled={isLoading}
            className="w-fit"
          >
            <RefreshCwIcon size={14} className={isLoading ? "mr-2 animate-spin" : "mr-2"} />
            Refresh
          </Button>
        </header>

        {errorMsg && (
          <Alert variant="error">
            <AlertCircleIcon size={16} />

            <div className="flex-1 text-sm">{errorMsg}</div>

            <Button variant="outline" size="sm" onClick={loadAll}>
              Retry
            </Button>
          </Alert>
        )}

        {/* ================================================================ */}
        {/* PLATFORM PULSE                                                   */}
        {/* ================================================================ */}

        {isLoading ? (
          <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr_1fr]">
            <div className="h-56 rounded-2xl border border-slate-200 bg-white p-6">
              <Skeleton className="mb-4 h-3 w-28" />
              <Skeleton className="mb-3 h-12 w-32" />
              <Skeleton className="h-3 w-64" />
            </div>

            {[1, 2].map((item) => (
              <div key={item} className="h-56 rounded-2xl border border-slate-200 bg-white p-6">
                <Skeleton className="mb-5 h-3 w-28" />
                <Skeleton className="mb-3 h-9 w-20" />
                <Skeleton className="h-3 w-40" />
              </div>
            ))}
          </div>
        ) : overview ? (
          <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr_1fr]">
            {/* Main score */}
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6">
              <div className="absolute right-0 top-0 h-32 w-32 translate-x-1/3 -translate-y-1/3 rounded-full border-[18px] border-blue-50" />

              <div className="relative">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    Platform Average
                  </span>

                  <span className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-700">
                    SCORE
                  </span>
                </div>

                <div className="mt-5 flex items-end gap-2">
                  <span className="text-5xl font-semibold tracking-[-0.04em] text-slate-950">
                    {overview.average_percentage}
                  </span>
                  <span className="mb-2 text-lg text-slate-400">%</span>
                </div>

                <div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all"
                    style={{
                      width: progressWidth(Number(overview.average_percentage)),
                    }}
                  />
                </div>

                <div className="mt-4 flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    Average marks:{" "}
                    <strong className="text-slate-800">{overview.average_score}</strong>
                  </span>

                  <span className="text-slate-400">{overview.total_tests} assessments</span>
                </div>
              </div>
            </div>

            {/* Completion */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  Completion
                </span>

                <CheckCircleIcon size={16} className="text-emerald-500" />
              </div>

              <div className="mt-6">
                <div className="flex items-end gap-2">
                  <span className="text-4xl font-semibold tracking-tight text-slate-950">
                    {overview.completion_rate}
                  </span>
                  <span className="mb-1.5 text-base text-slate-400">%</span>
                </div>

                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{
                      width: progressWidth(Number(overview.completion_rate)),
                    }}
                  />
                </div>

                <p className="mt-4 text-xs text-slate-500">
                  <strong className="text-slate-700">{overview.completed_attempts}</strong>{" "}
                  finalized of <strong className="text-slate-700">{overview.total_attempts}</strong>{" "}
                  started attempts.
                </p>
              </div>
            </div>

            {/* Accuracy */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  Accuracy
                </span>

                <span className="text-xs text-slate-400">
                  Avg duration{" "}
                  <strong className="text-slate-700">
                    {formatSeconds(overview.average_time_taken_seconds)}
                  </strong>
                </span>
              </div>

              <div className="mt-6 flex items-end gap-2">
                <span
                  className={`text-4xl font-semibold tracking-tight ${metricTone(
                    Number(overview.average_accuracy)
                  )}`}
                >
                  {overview.average_accuracy}
                </span>
                <span className="mb-1.5 text-base text-slate-400">%</span>
              </div>

              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-slate-900"
                  style={{
                    width: progressWidth(Number(overview.average_accuracy)),
                  }}
                />
              </div>

              <p className="mt-4 text-xs text-slate-500">
                Across <strong className="text-slate-700">{overview.total_students}</strong>{" "}
                registered candidates.
              </p>
            </div>
          </section>
        ) : null}

        {/* ================================================================ */}
        {/* RECENT ACTIVITY + PLATFORM COUNTS                               */}
        {/* ================================================================ */}

        {!isLoading && overview && (
          <section className="grid gap-4 xl:grid-cols-[1fr_360px]">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Recent activity</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Latest finalized assessment submissions.
                  </p>
                </div>

                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Live record
                </span>
              </div>

              {overview.recent_activity.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {overview.recent_activity.map((activity) => (
                    <div
                      key={activity.result_id}
                      className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
                          {activity.student_display_name?.slice(0, 1).toUpperCase() || "C"}
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-800">
                            {activity.student_display_name}
                          </p>

                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            completed{" "}
                            <span className="font-medium text-slate-700">
                              {activity.test_title}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 pl-12 sm:pl-0">
                        <Badge
                          variant={Number(activity.percentage) >= 70 ? "success" : "neutral"}
                          size="sm"
                        >
                          {activity.percentage}%
                        </Badge>

                        <span className="text-[11px] text-slate-400">
                          {new Date(activity.submitted_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-5 py-12 text-center text-sm text-slate-400">
                  No recent assessment activity.
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-950 p-5 text-white">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  Platform footprint
                </span>

                <LayersIcon size={16} className="text-blue-400" />
              </div>

              <div className="mt-6 grid grid-cols-2 divide-x divide-slate-800">
                <div className="pr-4">
                  <div className="text-3xl font-semibold">{overview.total_tests}</div>
                  <div className="mt-1 text-xs text-slate-400">Assessments</div>
                </div>

                <div className="pl-4">
                  <div className="text-3xl font-semibold">{overview.total_students}</div>
                  <div className="mt-1 text-xs text-slate-400">Candidates</div>
                </div>
              </div>

              <div className="mt-7 border-t border-slate-800 pt-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Published assessments</span>
                  <span className="font-semibold text-white">{overview.published_tests}</span>
                </div>

                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-blue-500"
                    style={{
                      width: progressWidth(
                        overview.total_tests
                          ? (overview.published_tests / overview.total_tests) * 100
                          : 0
                      ),
                    }}
                  />
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ================================================================ */}
        {/* INTELLIGENCE NAVIGATION                                          */}
        {/* ================================================================ */}

        <section>
          <div className="mb-5 flex flex-col gap-4 border-b border-slate-200 pb-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                Intelligence
              </p>

              <h2 className="mt-1 text-lg font-semibold text-slate-950">Assessment signals</h2>
            </div>

            <div className="flex overflow-x-auto rounded-lg border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setActiveTab("tests")}
                className={`flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold transition ${
                  activeTab === "tests"
                    ? "bg-slate-950 text-white shadow-sm"
                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                }`}
              >
                <BarChartIcon size={14} />
                Tests
                <span className={activeTab === "tests" ? "text-slate-400" : "text-slate-400"}>
                  {testTotal}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("questions")}
                className={`flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold transition ${
                  activeTab === "questions"
                    ? "bg-slate-950 text-white shadow-sm"
                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                }`}
              >
                <BookOpenIcon size={14} />
                Questions
                <span className={activeTab === "questions" ? "text-slate-400" : "text-slate-400"}>
                  {qTotal}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("subjects")}
                className={`flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold transition ${
                  activeTab === "subjects"
                    ? "bg-slate-950 text-white shadow-sm"
                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                }`}
              >
                <LayersIcon size={14} />
                Subjects
                <span className={activeTab === "subjects" ? "text-slate-400" : "text-slate-400"}>
                  {subjects.length}
                </span>
              </button>
            </div>
          </div>

          {/* ============================================================ */}
          {/* TEST ANALYTICS                                               */}
          {/* ============================================================ */}

          {activeTab === "tests" && (
            <div className="space-y-5">
              <div className="grid gap-3 lg:grid-cols-[1fr_220px_180px]">
                <div className="relative">
                  <SearchIcon size={15} className="absolute left-3 top-3 text-slate-400" />

                  <input
                    type="text"
                    placeholder="Search assessment title..."
                    value={testSearch}
                    onChange={(event) => {
                      setTestSearch(event.target.value);
                      setTestPage(1);
                    }}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-50"
                  />
                </div>

                <input
                  type="text"
                  placeholder="Subject"
                  value={testSubject}
                  onChange={(event) => {
                    setTestSubject(event.target.value);
                    setTestPage(1);
                  }}
                  className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-50"
                />

                <select
                  aria-label="Filter tests by lifecycle status"
                  value={testStatus}
                  onChange={(event) => {
                    setTestStatus(event.target.value);
                    setTestPage(1);
                  }}
                  className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-50"
                >
                  <option value="">All statuses</option>
                  <option value="DRAFT">Draft</option>
                  <option value="PUBLISHED">Published</option>
                  <option value="CLOSED">Closed</option>
                </select>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Assessment performance</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Compare completion, scores, accuracy, and time.
                    </p>
                  </div>

                  {isTestsLoading && (
                    <RefreshCwIcon size={14} className="animate-spin text-slate-400" />
                  )}
                </div>

                {isTestsLoading && tests.length === 0 ? (
                  <div className="space-y-3 p-5">
                    {[1, 2, 3, 4].map((item) => (
                      <Skeleton key={item} className="h-14 w-full" />
                    ))}
                  </div>
                ) : tests.length === 0 ? (
                  <div className="px-5 py-16 text-center">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100">
                      <BarChartIcon size={17} className="text-slate-400" />
                    </div>
                    <p className="mt-4 text-sm font-medium text-slate-700">No assessments found</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Adjust the current search or filters.
                    </p>
                  </div>
                ) : (
                  <>
                    <div
                      className={`overflow-x-auto transition-opacity ${
                        isTestsLoading ? "pointer-events-none opacity-50" : ""
                      }`}
                    >
                      <table className="w-full min-w-[1000px] text-left">
                        <thead>
                          <tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                            <th className="px-5 py-3">Assessment</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Attempts</th>
                            <th className="px-4 py-3">Completion</th>
                            <th className="px-4 py-3">Average</th>
                            <th className="px-4 py-3">Accuracy</th>
                            <th className="px-4 py-3">Duration</th>
                            <th className="px-5 py-3 text-right">Inspect</th>
                          </tr>
                        </thead>

                        <tbody className="divide-y divide-slate-100">
                          {tests.map((test) => (
                            <tr
                              key={test.test_id}
                              className="group transition-colors hover:bg-slate-50"
                            >
                              <td className="px-5 py-4">
                                <div className="max-w-[280px]">
                                  <div className="truncate text-sm font-semibold text-slate-900">
                                    {test.title}
                                  </div>

                                  <div className="mt-1 text-xs text-slate-400">{test.subject}</div>
                                </div>
                              </td>

                              <td className="px-4 py-4">
                                <Badge
                                  variant={
                                    test.status === "PUBLISHED"
                                      ? "success"
                                      : test.status === "CLOSED"
                                        ? "danger"
                                        : "neutral"
                                  }
                                  size="sm"
                                >
                                  {test.status}
                                </Badge>
                              </td>

                              <td className="px-4 py-4">
                                <div className="text-sm font-medium text-slate-800">
                                  {test.completed_attempts}
                                  <span className="text-slate-400"> / {test.total_attempts}</span>
                                </div>
                              </td>

                              <td className="px-4 py-4">
                                <div className="w-28">
                                  <div className="mb-1.5 flex justify-between text-[11px]">
                                    <span className="text-slate-500">{test.completion_rate}%</span>
                                  </div>

                                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className="h-full rounded-full bg-blue-500"
                                      style={{
                                        width: progressWidth(Number(test.completion_rate)),
                                      }}
                                    />
                                  </div>
                                </div>
                              </td>

                              <td className="px-4 py-4">
                                <div className="text-sm font-semibold text-slate-900">
                                  {test.average_percentage}%
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-400">
                                  {test.average_score} pts
                                </div>
                              </td>

                              <td className="px-4 py-4">
                                <span
                                  className={`text-sm font-semibold ${metricTone(
                                    Number(test.average_accuracy)
                                  )}`}
                                >
                                  {test.average_accuracy}%
                                </span>
                              </td>

                              <td className="px-4 py-4 text-xs text-slate-500">
                                {formatSeconds(test.average_time_taken_seconds)}
                              </td>

                              <td className="px-5 py-4 text-right">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleInspectTest(test.test_id)}
                                  className="opacity-70 transition-opacity group-hover:opacity-100"
                                >
                                  Inspect
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {testTotalPages > 1 && (
                      <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
                        <span>
                          Page {testPage} of {testTotalPages}
                        </span>

                        <div className="flex gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={testPage <= 1}
                            onClick={() => setTestPage((page) => Math.max(1, page - 1))}
                          >
                            <ChevronLeftIcon size={14} />
                          </Button>

                          <Button
                            variant="outline"
                            size="sm"
                            disabled={testPage >= testTotalPages}
                            onClick={() =>
                              setTestPage((page) => Math.min(testTotalPages, page + 1))
                            }
                          >
                            <ChevronRightIcon size={14} />
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* QUESTION ANALYTICS                                           */}
          {/* ============================================================ */}

          {activeTab === "questions" && (
            <div className="space-y-5">
              <div className="grid gap-3 lg:grid-cols-[1fr_220px_180px]">
                <div className="relative">
                  <SearchIcon size={15} className="absolute left-3 top-3 text-slate-400" />

                  <input
                    type="text"
                    placeholder="Search question text or topic..."
                    value={qSearch}
                    onChange={(event) => {
                      setQSearch(event.target.value);
                      setQPage(1);
                    }}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-50"
                  />
                </div>

                <input
                  type="text"
                  placeholder="Subject"
                  value={qSubject}
                  onChange={(event) => {
                    setQSubject(event.target.value);
                    setQPage(1);
                  }}
                  className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-50"
                />

                <select
                  aria-label="Filter questions by difficulty"
                  value={qDifficulty}
                  onChange={(event) => {
                    setQDifficulty(event.target.value);
                    setQPage(1);
                  }}
                  className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-50"
                >
                  <option value="">All difficulties</option>
                  <option value="EASY">Easy</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                </select>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Question intelligence</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Identify heavily used and difficult question items.
                    </p>
                  </div>

                  {isQuestionsLoading && (
                    <RefreshCwIcon size={14} className="animate-spin text-slate-400" />
                  )}
                </div>

                {isQuestionsLoading && questions.length === 0 ? (
                  <div className="space-y-3 p-5">
                    {[1, 2, 3, 4].map((item) => (
                      <Skeleton key={item} className="h-14 w-full" />
                    ))}
                  </div>
                ) : questions.length === 0 ? (
                  <div className="px-5 py-16 text-center text-sm text-slate-400">
                    No question analytics found.
                  </div>
                ) : (
                  <>
                    <div
                      className={`overflow-x-auto transition-opacity ${
                        isQuestionsLoading ? "pointer-events-none opacity-50" : ""
                      }`}
                    >
                      <table className="w-full min-w-[1050px] text-left">
                        <thead>
                          <tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                            <th className="px-5 py-3">Question</th>
                            <th className="px-4 py-3">Difficulty</th>
                            <th className="px-4 py-3">Usage</th>
                            <th className="px-4 py-3">Exposure</th>
                            <th className="px-4 py-3">Answered</th>
                            <th className="px-4 py-3">Correct</th>
                            <th className="px-4 py-3">Incorrect</th>
                            <th className="px-5 py-3">Accuracy</th>
                          </tr>
                        </thead>

                        <tbody className="divide-y divide-slate-100">
                          {questions.map((question) => (
                            <tr
                              key={question.question_id}
                              className="transition-colors hover:bg-slate-50"
                            >
                              <td className="px-5 py-4">
                                <div className="max-w-[360px]">
                                  <p className="truncate text-sm font-medium text-slate-900">
                                    {question.question_text_preview}
                                  </p>

                                  <p className="mt-1 text-xs text-slate-400">{question.subject}</p>
                                </div>
                              </td>

                              <td className="px-4 py-4">
                                <Badge variant="neutral" size="sm">
                                  {question.difficulty}
                                </Badge>
                              </td>

                              <td className="px-4 py-4 text-sm font-medium text-slate-800">
                                {question.test_usage_count}
                              </td>

                              <td className="px-4 py-4 text-sm text-slate-600">
                                {question.total_attempts_exposed}
                              </td>

                              <td className="px-4 py-4 text-sm text-slate-600">
                                {question.answered_count}
                              </td>

                              <td className="px-4 py-4 text-sm font-semibold text-emerald-600">
                                {question.correct_count}
                              </td>

                              <td className="px-4 py-4 text-sm font-medium text-red-500">
                                {question.incorrect_count}
                              </td>

                              <td className="px-5 py-4">
                                <div className="flex items-center gap-3">
                                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className={`h-full rounded-full ${
                                        Number(question.accuracy) >= 70
                                          ? "bg-emerald-500"
                                          : Number(question.accuracy) >= 40
                                            ? "bg-amber-500"
                                            : "bg-red-500"
                                      }`}
                                      style={{
                                        width: progressWidth(Number(question.accuracy)),
                                      }}
                                    />
                                  </div>

                                  <span
                                    className={`text-xs font-semibold ${metricTone(
                                      Number(question.accuracy)
                                    )}`}
                                  >
                                    {question.accuracy}%
                                  </span>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {qTotalPages > 1 && (
                      <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
                        <span>
                          Page {qPage} of {qTotalPages}
                        </span>

                        <div className="flex gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={qPage <= 1}
                            onClick={() => setQPage((page) => Math.max(1, page - 1))}
                          >
                            <ChevronLeftIcon size={14} />
                          </Button>

                          <Button
                            variant="outline"
                            size="sm"
                            disabled={qPage >= qTotalPages}
                            onClick={() => setQPage((page) => Math.min(qTotalPages, page + 1))}
                          >
                            <ChevronRightIcon size={14} />
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* SUBJECT ANALYTICS                                            */}
          {/* ============================================================ */}

          {activeTab === "subjects" && (
            <div className="space-y-5">
              <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">Subject performance</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Average score across each subject.
                      </p>
                    </div>

                    <BookOpenIcon size={17} className="text-slate-400" />
                  </div>

                  <div className="mt-6 space-y-5">
                    {isLoading ? (
                      [1, 2, 3].map((item) => (
                        <div key={item}>
                          <Skeleton className="mb-2 h-3 w-32" />
                          <Skeleton className="h-2 w-full" />
                        </div>
                      ))
                    ) : subjects.length === 0 ? (
                      <div className="py-10 text-center text-sm text-slate-400">
                        No subject aggregates available.
                      </div>
                    ) : (
                      subjects.map((subject) => (
                        <div key={subject.subject}>
                          <div className="mb-2 flex items-center justify-between gap-4">
                            <div className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-slate-800">
                                {subject.subject}
                              </span>

                              <span className="text-[11px] text-slate-400">
                                {subject.test_count} tests · {subject.completed_attempts} completed
                              </span>
                            </div>

                            <span
                              className={`shrink-0 text-sm font-semibold ${metricTone(
                                Number(subject.average_percentage)
                              )}`}
                            >
                              {subject.average_percentage}%
                            </span>
                          </div>

                          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-blue-600 transition-all"
                              style={{
                                width: progressWidth(Number(subject.average_percentage)),
                              }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-950 p-5 text-white">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    Subject snapshot
                  </div>

                  <div className="mt-7">
                    <div className="text-5xl font-semibold tracking-tight">{subjects.length}</div>

                    <p className="mt-2 text-sm text-slate-400">
                      tracked subject{subjects.length === 1 ? "" : "s"}
                    </p>
                  </div>

                  <div className="mt-8 border-t border-slate-800 pt-5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Highest average score</span>

                      <span className="font-semibold text-white">{topSubjectScore}%</span>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <ClockIcon size={14} className="text-slate-500" />

                      <span className="text-xs text-slate-400">
                        Based on finalized assessment results.
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="border-b border-slate-100 px-5 py-4">
                  <h3 className="text-sm font-semibold text-slate-900">Subject detail</h3>

                  <p className="mt-0.5 text-xs text-slate-500">
                    Aggregate assessment and response performance.
                  </p>
                </div>

                {subjects.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[850px] text-left">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                          <th className="px-5 py-3">Subject</th>
                          <th className="px-4 py-3">Tests</th>
                          <th className="px-4 py-3">Attempts</th>
                          <th className="px-4 py-3">Average Score</th>
                          <th className="px-4 py-3">Correct</th>
                          <th className="px-4 py-3">Incorrect</th>
                          <th className="px-5 py-3">Accuracy</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {subjects.map((subject) => (
                          <tr key={subject.subject} className="transition-colors hover:bg-slate-50">
                            <td className="px-5 py-4">
                              <span className="text-sm font-semibold text-slate-900">
                                {subject.subject}
                              </span>
                            </td>

                            <td className="px-4 py-4 text-sm text-slate-600">
                              {subject.test_count}
                            </td>

                            <td className="px-4 py-4 text-sm text-slate-600">
                              {subject.completed_attempts}
                              <span className="text-slate-400"> / {subject.total_attempts}</span>
                            </td>

                            <td className="px-4 py-4">
                              <div className="text-sm font-semibold text-slate-900">
                                {subject.average_percentage}%
                              </div>

                              <div className="mt-0.5 text-[11px] text-slate-400">
                                {subject.average_score} pts
                              </div>
                            </td>

                            <td className="px-4 py-4 text-sm font-semibold text-emerald-600">
                              {subject.total_correct}
                            </td>

                            <td className="px-4 py-4 text-sm font-medium text-red-500">
                              {subject.total_incorrect}
                            </td>

                            <td className="px-5 py-4">
                              <Badge
                                variant={
                                  Number(subject.average_accuracy) >= 70
                                    ? "success"
                                    : Number(subject.average_accuracy) >= 40
                                      ? "neutral"
                                      : "danger"
                                }
                                size="sm"
                              >
                                {subject.average_accuracy}%
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="px-5 py-14 text-center text-sm text-slate-400">
                    No subject aggregates available.
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* ================================================================ */}
      {/* TEST INTELLIGENCE DRAWER                                         */}
      {/* ================================================================ */}

      {selectedTestId && (
        <>
          <button
            type="button"
            aria-label="Close test inspection"
            onClick={closeInspector}
            className="fixed inset-0 z-40 cursor-default bg-slate-950/30 backdrop-blur-[1px]"
          />

          <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-5">
              <div className="min-w-0 pr-5">
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-blue-600">
                  Assessment intelligence
                </div>

                <h2 className="truncate text-lg font-semibold text-slate-950">
                  {testDetail?.summary.title || "Loading assessment..."}
                </h2>

                {testDetail && (
                  <p className="mt-1 text-xs text-slate-500">{testDetail.summary.subject}</p>
                )}
              </div>

              <Button variant="outline" size="sm" onClick={closeInspector}>
                Close
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {isLoadingDetail ? (
                <div className="space-y-4 p-5">
                  <Skeleton className="h-28 w-full" />
                  <Skeleton className="h-48 w-full" />
                  <Skeleton className="h-64 w-full" />
                </div>
              ) : testDetail ? (
                <div className="space-y-6 p-5">
                  {/* Summary */}
                  <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-5">
                    {[
                      [
                        "Completed",
                        `${testDetail.summary.completed_attempts}/${testDetail.summary.total_attempts}`,
                      ],
                      ["Completion", `${testDetail.summary.completion_rate}%`],
                      ["Avg score", `${testDetail.summary.average_percentage}%`],
                      [
                        "Range",
                        `${testDetail.summary.lowest_score}–${testDetail.summary.highest_score}`,
                      ],
                      ["Accuracy", `${testDetail.summary.average_accuracy}%`],
                    ].map(([label, value]) => (
                      <div key={label} className="bg-white p-3">
                        <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                          {label}
                        </div>

                        <div className="mt-2 text-sm font-semibold text-slate-900">{value}</div>
                      </div>
                    ))}
                  </div>

                  {/* Distribution */}
                  <section className="rounded-xl border border-slate-200 bg-white">
                    <div className="border-b border-slate-100 px-4 py-4">
                      <h3 className="text-sm font-semibold text-slate-900">Score distribution</h3>

                      <p className="mt-1 text-xs text-slate-500">
                        Distribution of finalized results across score bands.
                      </p>
                    </div>

                    <div className="p-4">
                      <div className="flex h-48 items-end gap-2">
                        {testDetail.score_distribution.map((bin) => {
                          const percentage = Number(bin.percentage_of_total) || 0;

                          return (
                            <div
                              key={bin.bin_label}
                              className="flex min-w-0 flex-1 flex-col items-center justify-end gap-2"
                            >
                              <span className="text-[10px] font-semibold text-slate-600">
                                {bin.count}
                              </span>

                              <div className="flex h-32 w-full items-end">
                                <div
                                  className="w-full rounded-t-md bg-blue-500 transition-all"
                                  style={{
                                    height: `${Math.max(percentage, bin.count > 0 ? 5 : 1)}%`,
                                  }}
                                />
                              </div>

                              <span className="truncate text-[8px] font-medium text-slate-400">
                                {bin.bin_label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </section>

                  {/* Question performance */}
                  <section className="rounded-xl border border-slate-200 bg-white">
                    <div className="border-b border-slate-100 px-4 py-4">
                      <h3 className="text-sm font-semibold text-slate-900">Question performance</h3>

                      <p className="mt-1 text-xs text-slate-500">
                        Accuracy and scoring behavior for each question.
                      </p>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {testDetail.question_performance.map((question) => (
                        <div key={question.question_id} className="p-4">
                          <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0">
                              <div className="mb-1 flex items-center gap-2">
                                <span className="text-[10px] font-mono font-semibold text-slate-400">
                                  Q{question.sequence_order}
                                </span>

                                <Badge variant="neutral" size="sm">
                                  {question.difficulty}
                                </Badge>
                              </div>

                              <p className="line-clamp-2 text-xs font-medium leading-5 text-slate-800">
                                {question.question_text_preview}
                              </p>
                            </div>

                            <div className="shrink-0 text-right">
                              <div
                                className={`text-sm font-semibold ${metricTone(
                                  Number(question.accuracy)
                                )}`}
                              >
                                {question.accuracy}%
                              </div>

                              <div className="mt-1 text-[10px] text-slate-400">accuracy</div>
                            </div>
                          </div>

                          <div className="mt-4">
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  Number(question.accuracy) >= 70
                                    ? "bg-emerald-500"
                                    : Number(question.accuracy) >= 40
                                      ? "bg-amber-500"
                                      : "bg-red-500"
                                }`}
                                style={{
                                  width: progressWidth(Number(question.accuracy)),
                                }}
                              />
                            </div>
                          </div>

                          <div className="mt-3 grid grid-cols-4 gap-2 text-[10px]">
                            <div>
                              <span className="block text-slate-400">Answered</span>
                              <span className="font-semibold text-slate-700">
                                {question.answered_count}
                              </span>
                            </div>

                            <div>
                              <span className="block text-slate-400">Correct</span>
                              <span className="font-semibold text-emerald-600">
                                {question.correct_count}
                              </span>
                            </div>

                            <div>
                              <span className="block text-slate-400">Incorrect</span>
                              <span className="font-semibold text-red-500">
                                {question.incorrect_count}
                              </span>
                            </div>

                            <div>
                              <span className="block text-slate-400">Avg marks</span>
                              <span className="font-semibold text-slate-700">
                                {question.average_marks_earned}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              ) : (
                <div className="p-8 text-center text-sm text-slate-500">
                  Could not retrieve assessment intelligence.
                </div>
              )}
            </div>
          </aside>
        </>
      )}
    </div>
  );
}
