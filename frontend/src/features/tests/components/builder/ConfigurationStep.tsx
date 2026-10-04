"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { updateTest } from "../../tests-service";
import type { RankingVisibility, ResultVisibility, TestAdmin } from "../../types";
import { validateTestConfiguration } from "../../test-validation";
import { normalizeError } from "@/lib/error-utils";

interface ConfigurationStepProps {
  test: TestAdmin;
  onTestUpdated: (updated: TestAdmin) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export function ConfigurationStep({ test, onTestUpdated, onDirtyChange }: ConfigurationStepProps) {
  const isEditable = test.status === "DRAFT";

  const [duration, setDuration] = useState(String(test.duration_minutes || 60));
  const [negativeMarking, setNegativeMarking] = useState(test.negative_marking || false);
  const [defaultNegMarks, setDefaultNegMarks] = useState(String(test.default_negative_marks || 0));
  const [allowNegTotal, setAllowNegTotal] = useState(test.allow_negative_total || false);
  const [attemptLimit, setAttemptLimit] = useState(String(test.attempt_limit || 1));
  const [resultVisibility, setResultVisibility] = useState<ResultVisibility>(
    test.result_visibility || "IMMEDIATE"
  );
  const [rankingVisibility, setRankingVisibility] = useState<RankingVisibility>(
    test.ranking_visibility || "IMMEDIATE"
  );

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Sync state if external test updates
  useEffect(() => {
    setDuration(String(test.duration_minutes || 60));
    setNegativeMarking(test.negative_marking || false);
    setDefaultNegMarks(String(test.default_negative_marks || 0));
    setAllowNegTotal(test.allow_negative_total || false);
    setAttemptLimit(String(test.attempt_limit || 1));
    setResultVisibility(test.result_visibility || "IMMEDIATE");
    setRankingVisibility(test.ranking_visibility || "IMMEDIATE");
    setFieldErrors({});
  }, [test]);

  // Compute dirty state
  const isDirty =
    duration !== String(test.duration_minutes || 60) ||
    negativeMarking !== (test.negative_marking || false) ||
    defaultNegMarks !== String(test.default_negative_marks || 0) ||
    allowNegTotal !== (test.allow_negative_total || false) ||
    attemptLimit !== String(test.attempt_limit || 1) ||
    resultVisibility !== (test.result_visibility || "IMMEDIATE") ||
    rankingVisibility !== (test.ranking_visibility || "IMMEDIATE");

  useEffect(() => {
    if (onDirtyChange) {
      onDirtyChange(isDirty);
    }
  }, [isDirty, onDirtyChange]);

  const handleReset = () => {
    setDuration(String(test.duration_minutes || 60));
    setNegativeMarking(test.negative_marking || false);
    setDefaultNegMarks(String(test.default_negative_marks || 0));
    setAllowNegTotal(test.allow_negative_total || false);
    setAttemptLimit(String(test.attempt_limit || 1));
    setResultVisibility(test.result_visibility || "IMMEDIATE");
    setRankingVisibility(test.ranking_visibility || "IMMEDIATE");
    setFieldErrors({});
    setErrorMsg(null);
    setServerErrors([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditable) return;

    setErrorMsg(null);
    setServerErrors([]);
    setSuccessMsg(null);

    const validation = validateTestConfiguration({
      durationMinutes: duration,
      attemptLimit,
      negativeMarking,
      defaultNegativeMarks: defaultNegMarks,
    });

    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      setErrorMsg("Please fix configuration validation errors before saving.");
      return;
    }

    setFieldErrors({});
    setIsSaving(true);

    const dur = parseInt(duration, 10);
    const negMarks = negativeMarking ? parseFloat(defaultNegMarks) : 0;
    const attempts = parseInt(attemptLimit, 10);

    try {
      const updated = await updateTest(test.id, {
        duration_minutes: dur,
        negative_marking: negativeMarking,
        default_negative_marks: negMarks,
        allow_negative_total: allowNegTotal,
        attempt_limit: attempts,
        result_visibility: resultVisibility,
        ranking_visibility: rankingVisibility,
      });
      onTestUpdated(updated);
      setSuccessMsg("Configuration updated successfully.");
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to update configuration.");
      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {!isEditable && (
        <Alert variant="warning" title="Configuration Locked">
          Assessment configuration cannot be modified once the test is{" "}
          <strong>{test.status}</strong>. To change assessment rules, a test must be in DRAFT
          status.
        </Alert>
      )}

      {/* Derived Server Metrics Banner */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="bg-slate-50/60 border-slate-200">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-mono">SERVER-DERIVED QUESTION COUNT</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {test.question_count || test.questions?.length || 0}
              </p>
            </div>
            <span className="text-[11px] text-slate-500 max-w-[180px] text-right">
              Calculated automatically based on attached questions.
            </span>
          </CardContent>
        </Card>

        <Card className="bg-slate-50/60 border-slate-200">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-mono">SERVER-DERIVED MAX MARKS</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{test.max_marks || 0} pts</p>
            </div>
            <span className="text-[11px] text-slate-500 max-w-[180px] text-right">
              Sum of effective question marks. Authoritative on server.
            </span>
          </CardContent>
        </Card>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Assessment Configuration & Rules</CardTitle>
                <CardDescription>
                  Configure duration, scoring policies, attempt allowances, and result disclosure.
                </CardDescription>
              </div>
              {isDirty && isEditable && (
                <span className="text-[11px] font-mono font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  • Unsaved edits
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            {errorMsg && (
              <Alert variant="error" title="Configuration Error">
                <p>{errorMsg}</p>
                {serverErrors.length > 0 && (
                  <ul className="list-disc pl-5 mt-1.5 space-y-0.5 text-xs">
                    {serverErrors.map((e, idx) => (
                      <li key={idx}>{e}</li>
                    ))}
                  </ul>
                )}
              </Alert>
            )}
            {successMsg && (
              <Alert variant="success" title="Success">
                {successMsg}
              </Alert>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <Input
                label="Duration (in minutes)"
                type="number"
                min="1"
                max="1440"
                required
                value={duration}
                onChange={(e) => {
                  setDuration(e.target.value);
                  if (fieldErrors.durationMinutes) {
                    setFieldErrors((prev) => {
                      const copy = { ...prev };
                      delete copy.durationMinutes;
                      return copy;
                    });
                  }
                }}
                error={fieldErrors.durationMinutes}
                helperText="Server-authoritative timer will automatically submit the attempt when expired."
                disabled={!isEditable || isSaving}
              />

              <Input
                label="Attempt Limit Per Candidate"
                type="number"
                min="1"
                max="100"
                required
                value={attemptLimit}
                onChange={(e) => {
                  setAttemptLimit(e.target.value);
                  if (fieldErrors.attemptLimit) {
                    setFieldErrors((prev) => {
                      const copy = { ...prev };
                      delete copy.attemptLimit;
                      return copy;
                    });
                  }
                }}
                error={fieldErrors.attemptLimit}
                helperText="Number of attempts permitted for each student account (e.g. 1)."
                disabled={!isEditable || isSaving}
              />

              <Select
                label="Result Visibility"
                value={resultVisibility}
                onChange={(e) => setResultVisibility(e.target.value as ResultVisibility)}
                helperText="IMMEDIATE displays score upon submission. DEFERRED holds score until test is closed."
                disabled={!isEditable || isSaving}
              >
                <option value="IMMEDIATE">Immediate (Show results right after submission)</option>
                <option value="DEFERRED">Deferred (Show results only after test is closed)</option>
              </Select>

              <Select
                label="Ranking Visibility"
                value={rankingVisibility}
                onChange={(e) => setRankingVisibility(e.target.value as RankingVisibility)}
                helperText="Controls when student leaderboard rankings become public."
                disabled={!isEditable || isSaving}
              >
                <option value="IMMEDIATE">Immediate (Live Leaderboard)</option>
                <option value="DEFERRED">Deferred (Rankings revealed after close)</option>
                <option value="NEVER">Never (Private Assessment / No Leaderboard)</option>
              </Select>

              {/* Negative Marking Block */}
              <div className="md:col-span-2 border border-slate-200 rounded-md p-4 bg-slate-50/50 space-y-4">
                <div className="flex items-start gap-3">
                  <input
                    id="neg-marking-toggle"
                    type="checkbox"
                    checked={negativeMarking}
                    onChange={(e) => setNegativeMarking(e.target.checked)}
                    disabled={!isEditable || isSaving}
                    className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <div>
                    <label
                      htmlFor="neg-marking-toggle"
                      className="text-xs font-bold text-slate-800 cursor-pointer"
                    >
                      Enable Negative Marking
                    </label>
                    <p className="text-xs text-slate-500">
                      When enabled, incorrect answers incur a penalty deduction from the score.
                    </p>
                  </div>
                </div>

                {negativeMarking && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pl-6 pt-1">
                    <Input
                      label="Default Negative Marks per Question"
                      type="number"
                      step="0.25"
                      min="0"
                      max="100"
                      value={defaultNegMarks}
                      onChange={(e) => {
                        setDefaultNegMarks(e.target.value);
                        if (fieldErrors.defaultNegativeMarks) {
                          setFieldErrors((prev) => {
                            const copy = { ...prev };
                            delete copy.defaultNegativeMarks;
                            return copy;
                          });
                        }
                      }}
                      error={fieldErrors.defaultNegativeMarks}
                      helperText="Default deduction for wrong answers unless overridden per question."
                      disabled={!isEditable || isSaving}
                    />

                    <div className="flex items-start gap-2 pt-6">
                      <input
                        id="neg-total-toggle"
                        type="checkbox"
                        checked={allowNegTotal}
                        onChange={(e) => setAllowNegTotal(e.target.checked)}
                        disabled={!isEditable || isSaving}
                        className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                      />
                      <div>
                        <label
                          htmlFor="neg-total-toggle"
                          className="text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          Allow Negative Total Score
                        </label>
                        <p className="text-[11px] text-slate-500">
                          If unchecked, overall test score is floored at 0.0.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {isEditable && (
              <div className="flex items-center justify-end gap-3 pt-2">
                {isDirty && (
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={handleReset}
                    disabled={isSaving}
                  >
                    Discard Edits
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={isSaving}
                  disabled={!isDirty}
                >
                  Save Configuration
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
