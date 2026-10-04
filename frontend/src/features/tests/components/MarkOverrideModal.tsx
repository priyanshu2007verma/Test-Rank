"use client";

import React, { useState, useEffect } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { updateTestQuestion } from "../tests-service";
import type { TestQuestionAdmin } from "../types";
import { normalizeError } from "@/lib/error-utils";

interface MarkOverrideModalProps {
  testId: string;
  testQuestion: TestQuestionAdmin | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: (updated: TestQuestionAdmin) => void;
}

export function MarkOverrideModal({
  testId,
  testQuestion,
  isOpen,
  onClose,
  onUpdated,
}: MarkOverrideModalProps) {
  const [overrideMarks, setOverrideMarks] = useState<string>("");
  const [overrideNegMarks, setOverrideNegMarks] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);

  useEffect(() => {
    if (testQuestion) {
      setOverrideMarks(
        testQuestion.override_marks !== null && testQuestion.override_marks !== undefined
          ? String(testQuestion.override_marks)
          : ""
      );
      setOverrideNegMarks(
        testQuestion.override_negative_marks !== null &&
          testQuestion.override_negative_marks !== undefined
          ? String(testQuestion.override_negative_marks)
          : ""
      );
      setErrorMsg(null);
      setServerErrors([]);
    }
  }, [testQuestion, isOpen]);

  if (!testQuestion) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    setErrorMsg(null);
    setServerErrors([]);

    const marksVal = overrideMarks.trim() === "" ? null : Number(overrideMarks);
    const negMarksVal = overrideNegMarks.trim() === "" ? null : Number(overrideNegMarks);

    if (marksVal !== null && (isNaN(marksVal) || marksVal < 0)) {
      setErrorMsg("Override marks must be a non-negative number.");
      return;
    }
    if (negMarksVal !== null && (isNaN(negMarksVal) || negMarksVal < 0)) {
      setErrorMsg("Override negative marks must be a non-negative number.");
      return;
    }

    const effectiveMarks = marksVal !== null ? marksVal : Number(testQuestion.question?.marks ?? 1);
    const effectiveNegMarks =
      negMarksVal !== null ? negMarksVal : Number(testQuestion.question?.negative_marks ?? 0);

    if (effectiveNegMarks > effectiveMarks) {
      setErrorMsg(
        `Negative marks (${effectiveNegMarks}) cannot exceed positive marks (${effectiveMarks}) for a question.`
      );
      return;
    }

    setIsSaving(true);

    try {
      const updated = await updateTestQuestion(testId, testQuestion.id, {
        override_marks: marksVal,
        override_negative_marks: negMarksVal,
      });
      onUpdated(updated);
      onClose();
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to update mark overrides.");
      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Configure Mark Allocation"
      description={`Question #${testQuestion.sequence_order}`}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSave} isLoading={isSaving}>
            Save Allocation
          </Button>
        </>
      }
    >
      <form onSubmit={handleSave} className="space-y-4">
        {errorMsg && (
          <Alert variant="error" title="Validation Error">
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

        <div className="bg-slate-50 border border-slate-200 rounded p-3 text-xs space-y-1">
          <p className="font-semibold text-slate-700">Question Bank Base Values:</p>
          <p className="text-slate-600">
            Base Marks: <strong>{testQuestion.question?.marks ?? "—"}</strong> | Base Negative
            Marks: <strong>{testQuestion.question?.negative_marks ?? "—"}</strong>
          </p>
          <p className="text-slate-500 italic mt-1">
            Leave inputs blank to inherit default Question Bank values or test-level defaults.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Positive Marks Override"
            type="number"
            step="0.25"
            min="0"
            max="100"
            value={overrideMarks}
            onChange={(e) => setOverrideMarks(e.target.value)}
            placeholder="Inherit base marks"
            disabled={isSaving}
          />

          <Input
            label="Negative Marks Override"
            type="number"
            step="0.25"
            min="0"
            max="100"
            value={overrideNegMarks}
            onChange={(e) => setOverrideNegMarks(e.target.value)}
            placeholder="Inherit negative marks"
            disabled={isSaving}
          />
        </div>
      </form>
    </Modal>
  );
}
