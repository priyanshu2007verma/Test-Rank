"use client";

import React from "react";
import type { AttemptQuestionCandidate } from "@/features/attempts/types";
import { FlagIcon } from "@/components/ui/icons";

interface QuestionPaletteProps {
  questions: AttemptQuestionCandidate[];
  currentIndex: number;
  onSelectIndex: (index: number) => void;
}

export const QuestionPalette = React.memo(function QuestionPalette({
  questions,
  currentIndex,
  onSelectIndex,
}: QuestionPaletteProps) {
  // Compute summary metrics
  let answeredCount = 0;
  let markedCount = 0;
  let unansweredCount = 0;

  questions.forEach((q) => {
    const hasAnswer = q.selected_answer !== null && q.selected_answer !== undefined;
    if (hasAnswer) answeredCount++;
    else unansweredCount++;
    if (q.is_marked_for_review) markedCount++;
  });

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-5">
      {/* Palette Header */}
      <div className="border-b border-slate-100 pb-3">
        <h3 className="text-sm font-bold text-slate-900 tracking-tight">Question Palette</h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Click any number to jump directly to the question.
        </p>
      </div>

      {/* Summary Counter Pills */}
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="bg-emerald-50 border border-emerald-200 rounded p-2 text-emerald-900">
          <div className="text-base font-bold">{answeredCount}</div>
          <div className="text-[10px] font-medium uppercase font-mono">Answered</div>
        </div>
        <div className="bg-slate-100 border border-slate-200 rounded p-2 text-slate-700">
          <div className="text-base font-bold">{unansweredCount}</div>
          <div className="text-[10px] font-medium uppercase font-mono">Unanswered</div>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded p-2 text-amber-900">
          <div className="text-base font-bold">{markedCount}</div>
          <div className="text-[10px] font-medium uppercase font-mono">Review</div>
        </div>
      </div>

      {/* Palette Grid */}
      <div className="grid grid-cols-5 sm:grid-cols-5 md:grid-cols-5 gap-2 max-h-72 overflow-y-auto pr-1">
        {questions.map((q, idx) => {
          const isCurrent = idx === currentIndex;
          const hasAnswer = q.selected_answer !== null && q.selected_answer !== undefined;
          const isMarked = q.is_marked_for_review;

          let btnClass = "bg-white text-slate-700 border-slate-300 hover:bg-slate-50";
          let statusText = "Unanswered";

          if (hasAnswer && isMarked) {
            btnClass = "bg-emerald-600 text-white border-amber-400 font-bold";
            statusText = "Answered and marked for review";
          } else if (hasAnswer) {
            btnClass = "bg-emerald-600 text-white border-emerald-700 font-bold";
            statusText = "Answered";
          } else if (isMarked) {
            btnClass = "bg-amber-500 text-white border-amber-600 font-bold";
            statusText = "Marked for review";
          }

          const ringClass = isCurrent ? "ring-2 ring-slate-900 ring-offset-2 scale-105" : "";

          return (
            <button
              key={q.question_id || idx}
              type="button"
              onClick={() => onSelectIndex(idx)}
              aria-label={`Question ${idx + 1}: ${statusText}${isCurrent ? " (Current)" : ""}`}
              className={`relative h-10 rounded border text-xs flex items-center justify-center font-mono transition-all ${btnClass} ${ringClass}`}
            >
              <span>{idx + 1}</span>

              {/* Tiny indicator flag for review on answered questions */}
              {hasAnswer && isMarked && (
                <span
                  className="absolute -top-1 -right-1 w-3 h-3 bg-amber-400 border border-white rounded-full flex items-center justify-center text-[7px] text-slate-900"
                  title="Marked for review"
                >
                  &bull;
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Palette Legend */}
      <div className="border-t border-slate-100 pt-3 space-y-2 text-[11px] text-slate-600">
        <span className="font-semibold text-slate-900 uppercase font-mono text-[10px] tracking-wider block">
          Legend
        </span>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-emerald-600 border border-emerald-700 shrink-0"></span>
            <span>Answered</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-white border border-slate-300 shrink-0"></span>
            <span>Unanswered</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-amber-500 border border-amber-600 shrink-0"></span>
            <span>Marked for Review</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="relative w-3.5 h-3.5 rounded bg-emerald-600 border border-amber-400 shrink-0">
              <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-amber-400 rounded-full"></span>
            </span>
            <span>Answered &amp; Review</span>
          </div>
        </div>
      </div>
    </div>
  );
});
