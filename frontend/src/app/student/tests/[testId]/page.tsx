"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getCandidateTest } from "@/features/tests/tests-service";
import { startAttempt } from "@/features/attempts/attempts-service";
import type { TestCandidateDetail } from "@/features/tests/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowLeftIcon,
  ClockIcon,
  LayersIcon,
  CheckCircleIcon,
  AlertCircleIcon,
  PlayIcon,
  LockIcon,
} from "@/components/ui/icons";
import { ApiClientError } from "@/lib/api-client";

interface PageProps {
  params: Promise<{ testId: string }>;
}

export default function StudentTestDetailPage({ params }: PageProps) {
  const resolvedParams = use(params);
  const testId = resolvedParams.testId;
  const router = useRouter();

  const [test, setTest] = useState<TestCandidateDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  useEffect(() => {
    async function loadTest() {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const data = await getCandidateTest(testId);
        setTest(data);
      } catch (err: unknown) {
        if (err instanceof ApiClientError) {
          setErrorMsg(err.message || "Failed to load test specifications.");
        } else {
          setErrorMsg("Failed to load test specifications.");
        }
      } finally {
        setIsLoading(false);
      }
    }
    loadTest();
  }, [testId]);

  const handleStartAttempt = async () => {
    setIsStarting(true);
    setStartError(null);
    try {
      const response = await startAttempt(testId);
      setIsConfirmOpen(false);
      router.push(`/student/attempts/${response.attempt_id}`);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setStartError(err.message || "Unable to start assessment.");
      } else if (err instanceof Error) {
        setStartError(err.message);
      } else {
        setStartError("Failed to initiate attempt. Please try again.");
      }
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Back Link */}
      <Link
        href="/student/tests"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
      >
        <ArrowLeftIcon size={14} />
        <span>Back to Assessment Catalog</span>
      </Link>

      {errorMsg && (
        <Alert variant="error" title="Assessment Unavailable">
          {errorMsg}
        </Alert>
      )}

      {isLoading ? (
        <Card className="p-8 space-y-6">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </Card>
      ) : !test ? (
        <Card className="p-8 text-center">
          <h3 className="text-sm font-semibold text-slate-800">Assessment Not Found</h3>
          <p className="text-xs text-slate-500 mt-1">
            The requested assessment could not be located or is not accessible.
          </p>
        </Card>
      ) : (
        <>
          {/* Header Card */}
          <Card className="border-slate-200">
            <CardHeader className="pb-4">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <Badge variant="neutral" size="sm">
                  {test.subject}
                </Badge>
                <Badge
                  variant={
                    (test.difficulty.toLowerCase() as "easy" | "medium" | "hard" | "mixed") ||
                    "neutral"
                  }
                  size="sm"
                >
                  {test.difficulty}
                </Badge>
                <Badge variant={test.is_available ? "success" : "warning"} size="sm">
                  {test.is_available ? "Active & Available" : "Outside Active Window"}
                </Badge>
              </div>
              <CardTitle className="text-2xl font-bold text-slate-900">{test.title}</CardTitle>
              {test.description && (
                <CardDescription className="text-sm text-slate-600 mt-1">
                  {test.description}
                </CardDescription>
              )}
              {test.topics && test.topics.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {test.topics.map((t, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-mono"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </CardHeader>

            {/* Assessment Metrics Grid */}
            <CardContent className="pt-0">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-4 border-y border-slate-100">
                <div className="space-y-0.5">
                  <span className="text-[11px] font-mono text-slate-400 uppercase">Duration</span>
                  <div className="flex items-center gap-1 text-sm font-bold text-slate-900">
                    <ClockIcon size={14} className="text-slate-500" />
                    <span>{test.duration_minutes} Mins</span>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <span className="text-[11px] font-mono text-slate-400 uppercase">Questions</span>
                  <div className="flex items-center gap-1 text-sm font-bold text-slate-900">
                    <LayersIcon size={14} className="text-slate-500" />
                    <span>{test.question_count} Items</span>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <span className="text-[11px] font-mono text-slate-400 uppercase">
                    Maximum Marks
                  </span>
                  <div className="text-sm font-bold text-slate-900">{test.max_marks} Points</div>
                </div>

                <div className="space-y-0.5">
                  <span className="text-[11px] font-mono text-slate-400 uppercase">
                    Negative Marking
                  </span>
                  <div className="text-sm font-bold text-slate-900">
                    {test.negative_marking ? `Yes (-${test.default_negative_marks})` : "No Penalty"}
                  </div>
                </div>
              </div>

              {/* Additional Rules & Limits */}
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div>
                  Attempt Limit:{" "}
                  <strong className="text-slate-900">
                    {test.attempt_limit === 0
                      ? "Unlimited Attempts"
                      : `${test.attempt_limit} Attempt${test.attempt_limit > 1 ? "s" : ""}`}
                  </strong>
                </div>
                <div>
                  Result Publishing:{" "}
                  <strong className="text-slate-900">
                    {test.result_visibility === "IMMEDIATE"
                      ? "Immediate Scorecard"
                      : "Deferred until window closes"}
                  </strong>
                </div>
                {test.start_time && (
                  <div>
                    Window Starts:{" "}
                    <strong className="text-slate-900">
                      {new Date(test.start_time).toLocaleString()}
                    </strong>
                  </div>
                )}
                {test.end_time && (
                  <div>
                    Window Ends:{" "}
                    <strong className="text-slate-900">
                      {new Date(test.end_time).toLocaleString()}
                    </strong>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Examination Instructions */}
          <Card className="border-slate-200">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-bold text-slate-900">
                Candidate Examination Instructions
              </CardTitle>
              <CardDescription className="text-xs">
                Please read all examination regulations carefully before starting.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs text-slate-700 leading-relaxed">
              {test.instructions ? (
                <div className="p-4 bg-slate-50 rounded border border-slate-200 whitespace-pre-line font-sans text-slate-800">
                  {test.instructions}
                </div>
              ) : (
                <p className="italic text-slate-500">
                  Standard examination rules apply for this assessment.
                </p>
              )}

              <div className="space-y-2 border-t border-slate-100 pt-4">
                <h4 className="font-bold text-slate-900 uppercase font-mono text-[11px] tracking-wide">
                  Mandatory System Regulations:
                </h4>
                <ul className="list-disc pl-5 space-y-1.5 text-slate-600">
                  <li>
                    <strong>Server-Authoritative Clock:</strong> The countdown timer runs on the
                    server. Closing the tab, refreshing, or disconnecting does NOT pause the timer.
                  </li>
                  <li>
                    <strong>Automatic Synchronization:</strong> Answers are immediately saved to the
                    server when selected. You can revisit and change your answers at any point
                    before submission.
                  </li>
                  <li>
                    <strong>Mark for Review:</strong> You can flag questions for later review using
                    the palette.
                  </li>
                  <li>
                    <strong>Negative Marking:</strong>{" "}
                    {test.negative_marking
                      ? `Incorrect answers incur a deduction of ${test.default_negative_marks} marks. Unanswered questions do not incur a penalty.`
                      : "There is no negative marking for incorrect answers."}
                  </li>
                  <li>
                    <strong>Final Submission:</strong> Once you click &quot;Submit Assessment&quot;
                    and confirm, your attempt is final and cannot be reopened.
                  </li>
                </ul>
              </div>

              {/* Start Action */}
              <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-xs text-slate-500">
                  {test.is_available ? (
                    <span className="text-emerald-700 font-medium flex items-center gap-1.5">
                      <CheckCircleIcon size={14} /> Ready to start attempt
                    </span>
                  ) : (
                    <span className="text-amber-700 font-medium flex items-center gap-1.5">
                      <AlertCircleIcon size={14} /> Assessment is currently closed or scheduled for
                      later
                    </span>
                  )}
                </div>

                <Button
                  variant="primary"
                  size="lg"
                  disabled={!test.is_available}
                  onClick={() => setIsConfirmOpen(true)}
                  className="w-full sm:w-auto"
                >
                  <PlayIcon size={16} />
                  <span>Start Assessment</span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Start Confirmation Modal */}
          <Modal
            isOpen={isConfirmOpen}
            onClose={() => !isStarting && setIsConfirmOpen(false)}
            title="Begin Assessment"
          >
            <div className="space-y-4 text-xs">
              {startError && (
                <Alert variant="error" title="Cannot Start Attempt">
                  {startError}
                </Alert>
              )}

              <p className="text-slate-700 leading-relaxed">
                You are about to start <strong>{test.title}</strong>.
              </p>

              <div className="bg-amber-50 border border-amber-200 rounded p-3 text-amber-900 space-y-1">
                <p className="font-semibold">Important:</p>
                <ul className="list-disc pl-4 space-y-0.5 text-amber-800">
                  <li>The countdown timer ({test.duration_minutes} minutes) begins immediately.</li>
                  <li>The timer cannot be paused.</li>
                  <li>Ensure you have an uninterrupted environment.</li>
                </ul>
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isStarting}
                  onClick={() => setIsConfirmOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={isStarting}
                  onClick={handleStartAttempt}
                >
                  <PlayIcon size={14} />
                  <span>Confirm &amp; Begin</span>
                </Button>
              </div>
            </div>
          </Modal>
        </>
      )}
    </div>
  );
}
