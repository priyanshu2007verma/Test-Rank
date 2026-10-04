"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { ChevronUpIcon, ChevronDownIcon, CheckIcon } from "@/components/ui/icons";
import { reorderTestQuestions, getAdminTest } from "../../tests-service";
import type { TestAdmin, TestQuestionAdmin } from "../../types";
import { normalizeError } from "@/lib/error-utils";

interface QuestionOrderingStepProps {
  test: TestAdmin;
  onTestUpdated: (updated: TestAdmin) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export function QuestionOrderingStep({
  test,
  onTestUpdated,
  onDirtyChange,
}: QuestionOrderingStepProps) {
  const isEditable = test.status === "DRAFT";

  // Ordered list of test questions in local state
  const [orderedQuestions, setOrderedQuestions] = useState<TestQuestionAdmin[]>(
    test.questions || []
  );
  const [hasChanges, setHasChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setOrderedQuestions(test.questions || []);
    setHasChanges(false);
  }, [test.questions]);

  useEffect(() => {
    if (onDirtyChange) {
      onDirtyChange(hasChanges);
    }
  }, [hasChanges, onDirtyChange]);

  const moveItem = (index: number, direction: "up" | "down") => {
    if (!isEditable || isSaving) return;
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= orderedQuestions.length) return;

    const newArr = [...orderedQuestions];
    const temp = newArr[index];
    newArr[index] = newArr[targetIndex];
    newArr[targetIndex] = temp;

    setOrderedQuestions(newArr);
    setHasChanges(true);
    setSuccessMsg(null);
  };

  const handleResetOrder = () => {
    setOrderedQuestions(test.questions || []);
    setHasChanges(false);
    setErrorMsg(null);
    setServerErrors([]);
  };

  const handleSaveOrder = async () => {
    if (!isEditable || !hasChanges || isSaving) return;

    setIsSaving(true);
    setErrorMsg(null);
    setServerErrors([]);
    setSuccessMsg(null);

    // Backend expects question_ids array (the question_id, not test_question_id)
    const questionIds = orderedQuestions.map((tq) => tq.question_id);

    try {
      await reorderTestQuestions(test.id, questionIds);
      const refreshed = await getAdminTest(test.id);
      onTestUpdated(refreshed);
      setHasChanges(false);
      setSuccessMsg("Question sequence successfully saved.");
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to update question sequence order.");
      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {!isEditable && (
        <Alert variant="warning" title="Ordering Locked">
          Question sequence order cannot be rearranged once the test is in{" "}
          <strong>{test.status}</strong> status.
        </Alert>
      )}

      {errorMsg && (
        <Alert variant="error" title="Reorder Failed">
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

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle>Question Ordering & Sequence</CardTitle>
            <CardDescription>
              Control the exact presentation sequence candidates will encounter during assessment
              delivery.
            </CardDescription>
          </div>
          {isEditable && hasChanges && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleResetOrder} disabled={isSaving}>
                Reset Order
              </Button>
              <Button variant="primary" size="sm" onClick={handleSaveOrder} isLoading={isSaving}>
                <CheckIcon size={14} /> Save New Sequence
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {orderedQuestions.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">
              No questions have been attached to this test yet. Attach questions first to configure
              ordering.
            </p>
          ) : (
            <div className="space-y-2" role="list" aria-label="Question ordering list">
              {orderedQuestions.map((tq, index) => {
                const q = tq.question;
                const isFirst = index === 0;
                const isLast = index === orderedQuestions.length - 1;

                return (
                  <div
                    key={tq.id}
                    role="listitem"
                    className="flex items-center justify-between gap-3 p-3 bg-white border border-slate-200 rounded-md hover:border-slate-300 transition-colors shadow-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="flex h-7 w-7 items-center justify-center rounded bg-slate-100 text-xs font-mono font-bold text-slate-700 shrink-0"
                        aria-label={`Position ${index + 1}`}
                      >
                        {index + 1}
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-medium text-slate-900 truncate max-w-xl">
                          {q?.question_text || `Question ${tq.question_id}`}
                        </p>
                        <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono">
                          <span>{q?.subject || "Subject"}</span>
                          {q?.difficulty && (
                            <Badge variant={q.difficulty.toLowerCase() as any} size="sm">
                              {q.difficulty}
                            </Badge>
                          )}
                          <span>•</span>
                          <span>+{tq.effective_marks} pts</span>
                        </div>
                      </div>
                    </div>

                    {isEditable && (
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isFirst || isSaving}
                          onClick={() => moveItem(index, "up")}
                          aria-label={`Move question ${index + 1} up`}
                          className="h-7 w-7 p-0"
                        >
                          <ChevronUpIcon size={14} />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isLast || isSaving}
                          onClick={() => moveItem(index, "down")}
                          aria-label={`Move question ${index + 1} down`}
                          className="h-7 w-7 p-0"
                        >
                          <ChevronDownIcon size={14} />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
