"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import { getAttemptResult } from "@/features/attempts/attempts-service";
import type { ResultResponse } from "@/features/attempts/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AwardIcon,
  CheckCircleIcon,
  ClockIcon,
  BookOpenIcon,
  LayersIcon,
  XIcon,
  HelpCircleIcon,
  TrophyIcon,
} from "@/components/ui/icons";
import { ApiClientError } from "@/lib/api-client";

interface PageProps {
  params: Promise<{ attemptId: string }>;
}

export default function StudentAttemptResultPage({ params }: PageProps) {
  const resolvedParams = use(params);
  const attemptId = resolvedParams.attemptId;

  const [result, setResult] = useState<ResultResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadResult() {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const data = await getAttemptResult(attemptId);
        setResult(data);
      } catch (err: unknown) {
        if (err instanceof ApiClientError) {
          setErrorMsg(err.message || "Failed to load result.");
        } else {
          setErrorMsg("Failed to load result scorecard.");
        }
      } finally {
        setIsLoading(false);
      }
    }

    loadResult();
  }, [attemptId]);

  const formatTimeTaken = (seconds: number | null): string => {
    if (seconds === null || seconds === undefined) return "N/A";
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins > 0) {
      return `${mins}m ${secs}s`;
    }
    return `${secs}s`;
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {errorMsg && (
        <Alert variant="error" title="Result Error">
          {errorMsg}
        </Alert>
      )}

      {isLoading ? (
        <Card className="p-8 space-y-6">
          <Skeleton className="h-8 w-1/2 mx-auto" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </Card>
      ) : !result ? (
        <Card className="p-8 text-center">
          <h3 className="text-sm font-semibold text-slate-800">Result Not Found</h3>
          <p className="text-xs text-slate-500 mt-1">
            Could not retrieve submission results for this assessment attempt.
          </p>
        </Card>
      ) : !result.result_available ? (
        /* Deferred Results Screen */
        <Card className="border-slate-200 shadow-sm text-center p-8 sm:p-12 space-y-6">
          <div className="mx-auto w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200">
            <CheckCircleIcon size={32} />
          </div>

          <div className="space-y-2 max-w-md mx-auto">
            <Badge variant="neutral" size="sm">
              SUBMISSION CONFIRMED
            </Badge>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Assessment Submitted Successfully
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Your answers for <strong>{result.test_title}</strong> have been recorded and locked on
              the server.
            </p>
          </div>

          <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg max-w-md mx-auto text-xs text-amber-900 leading-relaxed text-left">
            <p className="font-semibold mb-1">Results Publication Notice:</p>
            <p className="text-amber-800">
              Detailed scores and evaluation metrics for this assessment are deferred. Your
              scorecard will be made accessible once the assessment testing window has concluded.
            </p>
          </div>

          {result.submitted_at && (
            <p className="text-xs text-slate-400 font-mono">
              Submitted at: {new Date(result.submitted_at).toLocaleString()}
            </p>
          )}

          <div className="pt-4 flex flex-wrap justify-center gap-3">
            <Link href="/student">
              <Button variant="outline" size="sm">
                <BookOpenIcon size={14} />
                <span>Return to Dashboard</span>
              </Button>
            </Link>
            <Link href="/student/tests">
              <Button variant="primary" size="sm">
                <LayersIcon size={14} />
                <span>Browse Available Tests</span>
              </Button>
            </Link>
          </div>
        </Card>
      ) : (
        /* Immediate Scorecard Screen */
        <div className="space-y-6">
          {/* Header Score Card */}
          <Card className="border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-slate-900 text-white p-6 sm:p-8 text-center space-y-3">
              <div className="mx-auto w-12 h-12 rounded-full bg-slate-800 text-emerald-400 flex items-center justify-center border border-slate-700">
                <AwardIcon size={24} />
              </div>
              <div className="space-y-1">
                <Badge
                  variant="neutral"
                  size="sm"
                  className="bg-slate-800 text-slate-300 border-slate-700"
                >
                  EVALUATION COMPLETE
                </Badge>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                  {result.test_title}
                </h1>
              </div>

              {/* Score Pill */}
              <div className="pt-2 flex flex-col items-center">
                <div className="text-4xl sm:text-5xl font-extrabold font-mono text-emerald-400">
                  {result.total_score}
                  <span className="text-xl sm:text-2xl text-slate-400 font-normal">
                    {" "}
                    / {result.max_score}
                  </span>
                </div>
                <div className="text-xs font-mono text-slate-300 mt-1">
                  Score Percentage: <strong className="text-white">{result.percentage}%</strong>
                </div>
              </div>
            </div>

            {/* Breakdown Grid */}
            <CardContent className="p-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                  <span className="text-[10px] uppercase font-mono text-emerald-700 block">
                    Correct
                  </span>
                  <span className="text-xl font-bold text-emerald-800">
                    {result.correct_count ?? 0}
                  </span>
                </div>

                <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                  <span className="text-[10px] uppercase font-mono text-red-700 block">
                    Incorrect
                  </span>
                  <span className="text-xl font-bold text-red-800">
                    {result.incorrect_count ?? 0}
                  </span>
                </div>

                <div className="bg-slate-100 border border-slate-200 rounded-lg p-3">
                  <span className="text-[10px] uppercase font-mono text-slate-600 block">
                    Unanswered
                  </span>
                  <span className="text-xl font-bold text-slate-800">
                    {result.unanswered_count ?? 0}
                  </span>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <span className="text-[10px] uppercase font-mono text-slate-500 block">
                    Time Taken
                  </span>
                  <span className="text-sm font-bold text-slate-900 font-mono mt-1 block">
                    {formatTimeTaken(result.time_taken_seconds)}
                  </span>
                </div>
              </div>

              {result.submitted_at && (
                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Submitted on: {new Date(result.submitted_at).toLocaleString()}</span>
                  <span className="font-mono text-slate-400">
                    Attempt ID: {result.attempt_id.slice(0, 8)}...
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Navigation Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2">
              <Link href="/student">
                <Button variant="outline" size="md">
                  <BookOpenIcon size={16} />
                  <span>Return to Dashboard</span>
                </Button>
              </Link>
              <Link href={`/student/tests/${result.test_id}/leaderboard`}>
                <Button variant="outline" size="md">
                  <TrophyIcon size={16} />
                  <span>Leaderboard</span>
                </Button>
              </Link>
            </div>
            <Link href="/student/tests">
              <Button variant="primary" size="md">
                <LayersIcon size={16} />
                <span>Explore Other Assessments &rarr;</span>
              </Button>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
