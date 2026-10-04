"use client";

import React from "react";
import { Button } from "@/components/ui/button";
import { ClockIcon, SendIcon } from "@/components/ui/icons";
import { SaveStatusIndicator, type SaveState } from "./SaveStatusIndicator";

interface ExamHeaderProps {
  testTitle: string;
  formattedTime: string;
  isWarning: boolean;
  isCritical: boolean;
  isExpired: boolean;
  saveStatus: SaveState;
  onRetrySave?: () => void;
  onSubmitClick: () => void;
  answeredCount: number;
  totalQuestions: number;
}

export const ExamHeader = React.memo(function ExamHeader({
  testTitle,
  formattedTime,
  isWarning,
  isCritical,
  isExpired,
  saveStatus,
  onRetrySave,
  onSubmitClick,
  answeredCount,
  totalQuestions,
}: ExamHeaderProps) {
  // Determine timer style
  let timerBadgeClasses = "bg-slate-100 text-slate-800 border-slate-200";
  if (isCritical || isExpired) {
    timerBadgeClasses = "bg-red-50 text-red-700 border-red-300 animate-pulse font-bold";
  } else if (isWarning) {
    timerBadgeClasses = "bg-amber-50 text-amber-800 border-amber-300 font-semibold";
  }

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Left: Branding & Assessment Title */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-7 w-7 rounded bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0">
              TR
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-slate-900 truncate">{testTitle}</h1>
              <p className="text-[11px] text-slate-500 font-mono">
                {answeredCount} of {totalQuestions} answered
              </p>
            </div>
          </div>

          {/* Middle: Save Status (hidden on smallest screens) */}
          <div className="hidden md:flex items-center">
            <SaveStatusIndicator status={saveStatus} onRetry={onRetrySave} />
          </div>

          {/* Right: Countdown Timer & Submit Action */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Server-Synchronized Timer */}
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md border text-sm font-mono tracking-wider transition-colors ${timerBadgeClasses}`}
              role="timer"
              aria-live="polite"
              aria-label={`Time remaining: ${formattedTime}`}
            >
              <ClockIcon size={16} className={isCritical ? "text-red-600" : "text-slate-500"} />
              <span>{isExpired ? "00:00 - TIME EXPIRED" : formattedTime}</span>
            </div>

            {/* Submit Assessment Button */}
            <Button
              variant="primary"
              size="sm"
              onClick={onSubmitClick}
              disabled={isExpired}
              className="bg-emerald-700 hover:bg-emerald-800 text-white border-transparent"
            >
              <SendIcon size={14} />
              <span className="hidden sm:inline">Submit Test</span>
              <span className="sm:hidden">Submit</span>
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
});
