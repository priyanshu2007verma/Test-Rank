"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { TestAdmin } from "../../types";

interface RulesStepProps {
  test: TestAdmin;
}

export function RulesStep({ test }: RulesStepProps) {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Assessment Operational Rules</CardTitle>
          <CardDescription>
            Detailed technical and policy breakdown of rules applied to candidate attempts for this
            test.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Section 1: Scoring */}
          <div className="border border-slate-200 rounded-md p-4 bg-slate-50/50 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 font-mono">
                1. Scoring & Penalty Architecture
              </h4>
              <Badge variant="neutral" size="sm">
                MATHEMATICAL ENGINE
              </Badge>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="bg-white p-3 rounded border border-slate-200 space-y-1">
                <span className="text-slate-500 font-mono">POSITIVE ACCRUAL:</span>
                <p className="text-slate-800 font-medium">
                  Correct answers award the full effective marks allocated to each question. Total
                  possible marks: <strong>{test.max_marks || 0} pts</strong>.
                </p>
              </div>

              <div className="bg-white p-3 rounded border border-slate-200 space-y-1">
                <span className="text-slate-500 font-mono">NEGATIVE DEDUCTION:</span>
                <p className="text-slate-800 font-medium">
                  {test.negative_marking
                    ? `Enabled. Incorrect answers incur a default penalty of -${test.default_negative_marks} pts (unless overridden per question). Unanswered questions incur 0 deduction.`
                    : "Disabled. Incorrect answers incur 0 penalty deduction."}
                </p>
              </div>

              <div className="bg-white p-3 rounded border border-slate-200 space-y-1">
                <span className="text-slate-500 font-mono">SCORE BOUNDARY (FLOOR):</span>
                <p className="text-slate-800 font-medium">
                  {test.allow_negative_total
                    ? "Negative total scores are permitted without clamping."
                    : "Scores are strictly floored at 0.0. Total candidate score will never be below 0."}
                </p>
              </div>

              <div className="bg-white p-3 rounded border border-slate-200 space-y-1">
                <span className="text-slate-500 font-mono">SERVER-SIDE EVALUATION:</span>
                <p className="text-slate-800 font-medium">
                  Scoring calculation is strictly executed on the server. Result entities are
                  immutable once finalized.
                </p>
              </div>
            </div>
          </div>

          {/* Section 2: Timing & Concurrency */}
          <div className="border border-slate-200 rounded-md p-4 bg-slate-50/50 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 font-mono">
                2. Server-Authoritative Timing
              </h4>
              <Badge variant="neutral" size="sm">
                ANTI-TAMPER
              </Badge>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="bg-white p-3 rounded border border-slate-200 space-y-1">
                <span className="text-slate-500 font-mono">ATTEMPT DURATION:</span>
                <p className="text-slate-800 font-medium">
                  Strictly <strong>{test.duration_minutes} minutes</strong>. Timer starts at attempt
                  creation. Client-side clock manipulation has no effect on server evaluation.
                </p>
              </div>

              <div className="bg-white p-3 rounded border border-slate-200 space-y-1">
                <span className="text-slate-500 font-mono">DEADLINE EXPIRATION:</span>
                <p className="text-slate-800 font-medium">
                  Submissions after attempt expiration (with server grace period) are automatically
                  finalized based on recorded answers.
                </p>
              </div>
            </div>
          </div>

          {/* Section 3: Attempt & Visibility */}
          <div className="border border-slate-200 rounded-md p-4 bg-slate-50/50 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 font-mono">
                3. Attempt Limits & Disclosure Policies
              </h4>
              <Badge variant="neutral" size="sm">
                POLICY
              </Badge>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="bg-white p-3 rounded border border-slate-200 space-y-1">
                <span className="text-slate-500 font-mono">ATTEMPT ALLOWANCE:</span>
                <p className="text-slate-800 font-medium">
                  Maximum <strong>{test.attempt_limit} attempt(s)</strong> per candidate. Further
                  attempts will be rejected by the server with a 409 Conflict error.
                </p>
              </div>

              <div className="bg-white p-3 rounded border border-slate-200 space-y-1">
                <span className="text-slate-500 font-mono">RESULT VISIBILITY:</span>
                <p className="text-slate-800 font-medium">
                  {test.result_visibility === "IMMEDIATE"
                    ? "Immediate. Candidates view marks and breakdown immediately upon submission."
                    : "Deferred. Score reports remain concealed until the assessment is explicitly CLOSED by an administrator."}
                </p>
              </div>

              <div className="bg-white p-3 rounded border border-slate-200 space-y-1">
                <span className="text-slate-500 font-mono">RANKING VISIBILITY:</span>
                <p className="text-slate-800 font-medium">
                  {test.ranking_visibility === "IMMEDIATE"
                    ? "Immediate leaderboard updates."
                    : test.ranking_visibility === "DEFERRED"
                      ? "Deferred until assessment closure."
                      : "Never. Leaderboard disabled."}
                </p>
              </div>

              <div className="bg-white p-3 rounded border border-slate-200 space-y-1">
                <span className="text-slate-500 font-mono">INTEGRITY LOCKOUT:</span>
                <p className="text-slate-800 font-medium">
                  Candidate payloads strictly omit answer keys and explanations during test
                  delivery.
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
