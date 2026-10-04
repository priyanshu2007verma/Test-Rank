"use client";

import React from "react";
import { CheckIcon, AlertCircleIcon, RefreshCwIcon } from "@/components/ui/icons";

export type SaveState = "SAVED" | "SAVING" | "ERROR";

interface SaveStatusIndicatorProps {
  status: SaveState;
  onRetry?: () => void;
}

export function SaveStatusIndicator({ status, onRetry }: SaveStatusIndicatorProps) {
  if (status === "SAVING") {
    return (
      <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
        <RefreshCwIcon size={13} className="animate-spin text-slate-400" />
        <span>Saving...</span>
      </div>
    );
  }

  if (status === "ERROR") {
    return (
      <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 px-2.5 py-1 rounded">
        <AlertCircleIcon size={14} className="shrink-0" />
        <span className="font-medium">Save failed</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="underline font-semibold hover:text-red-800 ml-1"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 text-xs text-emerald-600 font-medium">
      <CheckIcon size={14} />
      <span>All answers saved</span>
    </div>
  );
}
