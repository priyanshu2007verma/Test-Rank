"use client";

import React from "react";
import type { AttemptQuestionCandidate } from "@/features/attempts/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FlagIcon,
  XIcon,
  CheckIcon,
} from "@/components/ui/icons";

interface QuestionDisplayProps {
  question: AttemptQuestionCandidate;
  currentIndex: number;
  totalQuestions: number;
  selectedAnswer: string | null;
  isMarkedForReview: boolean;
  isSaving: boolean;
  disabled: boolean;
  onSelectAnswer: (optionKey: "A" | "B" | "C" | "D") => void;
  onClearAnswer: () => void;
  onToggleReview: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

const OPTIONS: Array<{
  key: "A" | "B" | "C" | "D";
  label: string;
  field: keyof AttemptQuestionCandidate;
}> = [
  { key: "A", label: "Option A", field: "option_a" },
  { key: "B", label: "Option B", field: "option_b" },
  { key: "C", label: "Option C", field: "option_c" },
  { key: "D", label: "Option D", field: "option_d" },
];

export const QuestionDisplay = React.memo(function QuestionDisplay({
  question,
  currentIndex,
  totalQuestions,
  selectedAnswer,
  isMarkedForReview,
  isSaving,
  disabled,
  onSelectAnswer,
  onClearAnswer,
  onToggleReview,
  onNext,
  onPrevious,
}: QuestionDisplayProps) {
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === totalQuestions - 1;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs flex flex-col min-w-0">
      {/* Question Header */}
      <div className="p-4 sm:p-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 rounded-t-xl">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-bold text-slate-500 uppercase tracking-wider">
            Question {currentIndex + 1} of {totalQuestions}
          </span>
          {isMarkedForReview && (
            <Badge variant="warning" size="sm" className="flex items-center gap-1">
              <FlagIcon size={12} />
              <span>Marked for Review</span>
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="neutral" size="sm">
            +{question.marks} {Number(question.marks) === 1 ? "Mark" : "Marks"}
          </Badge>
          {Number(question.negative_marks) > 0 && (
            <Badge variant="danger" size="sm">
              -{question.negative_marks} Penalty
            </Badge>
          )}
        </div>
      </div>

      {/* Question Body */}
      <div className="p-4 sm:p-6 sm:pb-8 space-y-6 flex-1">
        {/* Question Text */}
        <div className="text-slate-900 text-base sm:text-lg font-medium leading-relaxed whitespace-pre-wrap">
          {question.question_text}
        </div>

        {/* Options Grid */}
        <div className="space-y-3 pt-2" role="radiogroup" aria-label="Question choices">
          {OPTIONS.map((opt) => {
            const isSelected = selectedAnswer === opt.key;
            const optionText = String(question[opt.field] || "");

            return (
              <button
                key={opt.key}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={disabled}
                onClick={() => onSelectAnswer(opt.key)}
                className={`w-full text-left p-4 rounded-lg border-2 transition-all flex items-start gap-3.5 focus:outline-none focus:ring-2 focus:ring-slate-900 ${
                  isSelected
                    ? "border-slate-900 bg-slate-50/80 shadow-xs text-slate-950 font-medium"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/40 text-slate-800"
                } ${disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
              >
                {/* Radio Indicator */}
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                    isSelected
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 border border-slate-300"
                  }`}
                >
                  {isSelected ? <CheckIcon size={14} /> : opt.key}
                </div>

                {/* Option Content */}
                <div className="flex-1 text-sm leading-relaxed pt-0.5 whitespace-pre-wrap">
                  {optionText}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Question Footer Actions */}
      <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50/50 rounded-b-xl flex flex-wrap items-center justify-between gap-3">
        {/* Left Actions: Clear & Mark for Review */}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!selectedAnswer || disabled || isSaving}
            onClick={onClearAnswer}
            className="text-slate-600 hover:text-red-700"
          >
            <XIcon size={14} />
            <span>Clear Answer</span>
          </Button>

          <Button
            type="button"
            variant={isMarkedForReview ? "secondary" : "outline"}
            size="sm"
            disabled={disabled || isSaving}
            onClick={onToggleReview}
            className={
              isMarkedForReview
                ? "bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200"
                : "text-slate-600"
            }
          >
            <FlagIcon size={14} />
            <span>{isMarkedForReview ? "Unmark Review" : "Mark for Review"}</span>
          </Button>
        </div>

        {/* Right Actions: Previous & Next */}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isFirst || disabled}
            onClick={onPrevious}
          >
            <ChevronLeftIcon size={14} />
            <span>Previous</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={isLast || disabled}
            onClick={onNext}
          >
            <span>Next</span>
            <ChevronRightIcon size={14} />
          </Button>
        </div>
      </div>
    </div>
  );
});
