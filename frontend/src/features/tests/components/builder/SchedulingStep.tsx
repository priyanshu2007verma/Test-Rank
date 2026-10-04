"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { updateTest } from "../../tests-service";
import type { TestAdmin } from "../../types";
import { validateTestScheduling } from "../../test-validation";
import { normalizeError } from "@/lib/error-utils";

interface SchedulingStepProps {
  test: TestAdmin;
  onTestUpdated: (updated: TestAdmin) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export function SchedulingStep({ test, onTestUpdated, onDirtyChange }: SchedulingStepProps) {
  const isEditable = test.status === "DRAFT";

  // Helper to format ISO string to datetime-local value (YYYY-MM-DDTHH:MM)
  const formatForInput = (isoStr: string | null) => {
    if (!isoStr) return "";
    try {
      const d = new Date(isoStr);
      const offset = d.getTimezoneOffset() * 60000;
      const local = new Date(d.getTime() - offset);
      return local.toISOString().slice(0, 16);
    } catch {
      return "";
    }
  };

  const initialHasSchedule = Boolean(test.start_time || test.end_time);
  const initialStartTime = formatForInput(test.start_time);
  const initialEndTime = formatForInput(test.end_time);

  const [hasSchedule, setHasSchedule] = useState(initialHasSchedule);
  const [startTime, setStartTime] = useState(initialStartTime);
  const [endTime, setEndTime] = useState(initialEndTime);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Sync state if external test updates
  useEffect(() => {
    setHasSchedule(Boolean(test.start_time || test.end_time));
    setStartTime(formatForInput(test.start_time));
    setEndTime(formatForInput(test.end_time));
    setFieldErrors({});
  }, [test]);

  // Compute dirty state
  const isDirty =
    hasSchedule !== initialHasSchedule ||
    (hasSchedule && (startTime !== initialStartTime || endTime !== initialEndTime));

  useEffect(() => {
    if (onDirtyChange) {
      onDirtyChange(isDirty);
    }
  }, [isDirty, onDirtyChange]);

  const handleReset = () => {
    setHasSchedule(initialHasSchedule);
    setStartTime(initialStartTime);
    setEndTime(initialEndTime);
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

    const validation = validateTestScheduling({
      hasSchedule,
      startTime,
      endTime,
    });

    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      setErrorMsg("Please fix scheduling validation errors before saving.");
      return;
    }

    setFieldErrors({});
    setIsSaving(true);

    let startIso: string | null = null;
    let endIso: string | null = null;

    if (hasSchedule) {
      const startDate = new Date(startTime);
      const endDate = new Date(endTime);
      startIso = startDate.toISOString();
      endIso = endDate.toISOString();
    }

    try {
      const updated = await updateTest(test.id, {
        start_time: startIso,
        end_time: endIso,
      });
      onTestUpdated(updated);
      setSuccessMsg("Scheduling updated successfully.");
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to update scheduling.");
      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {!isEditable && (
        <Alert variant="warning" title="Scheduling Locked">
          Assessment schedule cannot be modified once the test is in <strong>{test.status}</strong>{" "}
          status.
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Assessment Availability & Scheduling</CardTitle>
                <CardDescription>
                  Configure the time window during which candidates can discover and initiate
                  attempts.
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
              <Alert variant="error" title="Scheduling Error">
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

            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <input
                  id="schedule-toggle"
                  type="checkbox"
                  checked={hasSchedule}
                  onChange={(e) => setHasSchedule(e.target.checked)}
                  disabled={!isEditable || isSaving}
                  className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <label
                  htmlFor="schedule-toggle"
                  className="text-xs font-bold text-slate-800 cursor-pointer"
                >
                  Enforce Specific Availability Window
                </label>
              </div>

              {!hasSchedule ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600">
                  <p className="font-semibold text-slate-800 mb-1">Always Available Mode</p>
                  <p>
                    When published, candidates can start an attempt at any time. Once an attempt is
                    started, the server-enforced duration of {test.duration_minutes} minutes
                    applies.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-md">
                  <Input
                    label="Window Start Time (Local)"
                    type="datetime-local"
                    required={hasSchedule}
                    value={startTime}
                    onChange={(e) => {
                      setStartTime(e.target.value);
                      if (fieldErrors.startTime) {
                        setFieldErrors((prev) => {
                          const copy = { ...prev };
                          delete copy.startTime;
                          return copy;
                        });
                      }
                    }}
                    error={fieldErrors.startTime}
                    helperText="Candidates cannot initiate attempts before this moment."
                    disabled={!isEditable || isSaving}
                  />

                  <Input
                    label="Window End Time (Local)"
                    type="datetime-local"
                    required={hasSchedule}
                    value={endTime}
                    onChange={(e) => {
                      setEndTime(e.target.value);
                      if (fieldErrors.endTime) {
                        setFieldErrors((prev) => {
                          const copy = { ...prev };
                          delete copy.endTime;
                          return copy;
                        });
                      }
                    }}
                    error={fieldErrors.endTime}
                    helperText="New attempts cannot be started after this moment."
                    disabled={!isEditable || isSaving}
                  />

                  <div className="col-span-1 md:col-span-2 text-xs text-slate-500 font-mono">
                    Time inputs are automatically normalized to UTC on the server.
                  </div>
                </div>
              )}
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
                  Save Schedule
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
