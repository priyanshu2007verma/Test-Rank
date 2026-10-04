"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { PlusIcon, TrashIcon, EditIcon, LayersIcon } from "@/components/ui/icons";
import { QuestionPickerModal } from "../QuestionPickerModal";
import { MarkOverrideModal } from "../MarkOverrideModal";
import { removeTestQuestion, getAdminTest } from "../../tests-service";
import type { TestAdmin, TestQuestionAdmin } from "../../types";
import { normalizeError } from "@/lib/error-utils";

interface QuestionsStepProps {
  test: TestAdmin;
  onTestUpdated: (updated: TestAdmin) => void;
}

export function QuestionsStep({ test, onTestUpdated }: QuestionsStepProps) {
  const isEditable = test.status === "DRAFT";

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [selectedForOverride, setSelectedForOverride] = useState<TestQuestionAdmin | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);

  const attachedQuestionIds = new Set((test.questions || []).map((tq) => tq.question_id));

  const handleRefreshTest = async () => {
    try {
      const refreshed = await getAdminTest(test.id);
      onTestUpdated(refreshed);
    } catch {
      // ignore
    }
  };

  const handleRemoveQuestion = async (tqId: string) => {
    if (removingId) return;
    if (!confirm("Are you sure you want to remove this question from the test?")) return;

    setRemovingId(tqId);
    setErrorMsg(null);
    setServerErrors([]);

    try {
      await removeTestQuestion(test.id, tqId);
      await handleRefreshTest();
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to remove question.");
      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setRemovingId(null);
    }
  };

  const questionsList = test.questions || [];

  return (
    <div className="space-y-6">
      {!isEditable && (
        <Alert variant="warning" title="Structural Changes Locked">
          Assessment questions cannot be added, removed, or have mark overrides modified while the
          test is in <strong>{test.status}</strong> status.
        </Alert>
      )}

      {errorMsg && (
        <Alert variant="error" title="Question Action Failed">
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

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle>Attached Questions ({questionsList.length})</CardTitle>
            <CardDescription>
              Manage questions attached to this assessment and configure per-question mark
              overrides.
            </CardDescription>
          </div>
          {isEditable && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsPickerOpen(true)}
              disabled={removingId !== null}
            >
              <PlusIcon size={14} /> Attach from Question Bank
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {questionsList.length === 0 ? (
            <div className="p-8 text-center border-2 border-dashed border-slate-200 rounded-lg space-y-3">
              <div className="mx-auto w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                <LayersIcon size={20} />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-slate-800">No Questions Attached</h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                  This test currently has 0 questions. An assessment must have at least one question
                  to be published.
                </p>
              </div>
              {isEditable && (
                <Button variant="outline" size="sm" onClick={() => setIsPickerOpen(true)}>
                  <PlusIcon size={14} /> Browse Question Bank
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table
                className="w-full text-left text-xs"
                aria-label="Attached Assessment Questions"
              >
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-mono uppercase tracking-wider text-[11px]">
                  <tr>
                    <th scope="col" className="py-2.5 px-3 w-12 text-center">
                      #
                    </th>
                    <th scope="col" className="py-2.5 px-3">
                      Question Text & Metadata
                    </th>
                    <th scope="col" className="py-2.5 px-3 w-28 text-center">
                      Difficulty
                    </th>
                    <th scope="col" className="py-2.5 px-3 w-36 text-center">
                      Marks Allocation
                    </th>
                    {isEditable && (
                      <th scope="col" className="py-2.5 px-3 w-28 text-right">
                        Actions
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {questionsList.map((tq) => {
                    const q = tq.question;
                    const isRemoving = removingId === tq.id;
                    const hasOverrides =
                      tq.override_marks !== null || tq.override_negative_marks !== null;

                    return (
                      <tr key={tq.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-3 text-center font-mono font-bold text-slate-600">
                          {tq.sequence_order}
                        </td>
                        <td className="py-3 px-3 space-y-1">
                          <p className="text-slate-900 font-medium line-clamp-2">
                            {q?.question_text || `Question ID: ${tq.question_id}`}
                          </p>
                          <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono">
                            <span>{q?.subject || "Subject"}</span>
                            {q?.topic && <span>› {q.topic}</span>}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          {q?.difficulty ? (
                            <Badge variant={q.difficulty.toLowerCase() as any} size="sm">
                              {q.difficulty}
                            </Badge>
                          ) : (
                            <span className="text-slate-400 font-mono">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center font-mono">
                          <div className="space-y-0.5">
                            <span className="font-semibold text-slate-900">
                              +{tq.effective_marks} / -{tq.effective_negative_marks} pts
                            </span>
                            {hasOverrides && (
                              <div className="text-[10px] text-amber-700 font-sans font-semibold">
                                (Overridden)
                              </div>
                            )}
                          </div>
                        </td>
                        {isEditable && (
                          <td className="py-3 px-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                title="Override marks"
                                aria-label={`Override marks for question ${tq.sequence_order}`}
                                onClick={() => setSelectedForOverride(tq)}
                                disabled={removingId !== null}
                              >
                                <EditIcon size={14} />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                title="Remove question"
                                aria-label={`Remove question ${tq.sequence_order}`}
                                className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                isLoading={isRemoving}
                                disabled={removingId !== null}
                                onClick={() => handleRemoveQuestion(tq.id)}
                              >
                                <TrashIcon size={14} />
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Question Bank Picker Modal */}
      <QuestionPickerModal
        testId={test.id}
        attachedQuestionIds={attachedQuestionIds}
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        onQuestionAttached={async () => {
          await handleRefreshTest();
        }}
      />

      {/* Mark Override Modal */}
      <MarkOverrideModal
        testId={test.id}
        testQuestion={selectedForOverride}
        isOpen={!!selectedForOverride}
        onClose={() => setSelectedForOverride(null)}
        onUpdated={async () => {
          await handleRefreshTest();
        }}
      />
    </div>
  );
}
