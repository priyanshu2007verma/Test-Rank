"use client";

import React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { SendIcon, AlertCircleIcon } from "@/components/ui/icons";

interface SubmitConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting: boolean;
  totalQuestions: number;
  answeredCount: number;
  unansweredCount: number;
  markedReviewCount: number;
  submitError?: string | null;
}

export function SubmitConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  isSubmitting,
  totalQuestions,
  answeredCount,
  unansweredCount,
  markedReviewCount,
  submitError,
}: SubmitConfirmationModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isSubmitting && onClose()}
      title="Confirm Final Submission"
    >
      <div className="space-y-4 text-xs">
        {submitError && (
          <Alert variant="error" title="Submission Error">
            {submitError}
          </Alert>
        )}

        <p className="text-slate-700 leading-relaxed">
          Please review your attempt summary before submitting your assessment. Once submitted, your
          assessment will be closed and evaluated.
        </p>

        {/* Summary Metric Boxes */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
            <span className="text-[10px] uppercase font-mono text-slate-500 block">Total</span>
            <span className="text-lg font-bold text-slate-900">{totalQuestions}</span>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded p-2.5">
            <span className="text-[10px] uppercase font-mono text-emerald-700 block">Answered</span>
            <span className="text-lg font-bold text-emerald-800">{answeredCount}</span>
          </div>

          <div className="bg-slate-100 border border-slate-200 rounded p-2.5">
            <span className="text-[10px] uppercase font-mono text-slate-600 block">Unanswered</span>
            <span className="text-lg font-bold text-slate-800">{unansweredCount}</span>
          </div>
        </div>

        {/* Unanswered Warning */}
        {unansweredCount > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded p-3 text-amber-900 flex items-start gap-2.5">
            <AlertCircleIcon size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-semibold">
                You have {unansweredCount} unanswered question{unansweredCount > 1 ? "s" : ""}.
              </span>
              <p className="text-amber-800 text-[11px]">
                Unanswered questions receive zero marks. You may return to the test to answer them
                before time expires.
              </p>
            </div>
          </div>
        )}

        {/* Marked for Review Notice */}
        {markedReviewCount > 0 && (
          <p className="text-slate-500 text-[11px]">
            * Note: You have <strong>{markedReviewCount}</strong> question
            {markedReviewCount > 1 ? "s" : ""} marked for review. Any selected answers will be
            counted in your evaluation.
          </p>
        )}

        {/* Final Warning */}
        <div className="p-3 bg-red-50 border border-red-200 rounded text-red-900 text-[11px] leading-relaxed">
          <strong>Irreversible Action:</strong> Your answers will be frozen and immediately graded
          by the server. You cannot undo this action.
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Return to Test
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            isLoading={isSubmitting}
            onClick={onConfirm}
            className="bg-emerald-700 hover:bg-emerald-800 text-white"
          >
            <SendIcon size={14} />
            <span>Confirm Final Submission</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
}
