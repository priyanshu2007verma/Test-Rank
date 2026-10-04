"use client";

import React from "react";

export interface StepItem {
  id: number;
  label: string;
  shortLabel: string;
  badge?: string | number;
  isDirty?: boolean;
}

interface BuilderNavigationProps {
  steps: StepItem[];
  activeStep: number;
  onSelectStep: (stepId: number) => void;
}

export function BuilderNavigation({ steps, activeStep, onSelectStep }: BuilderNavigationProps) {
  return (
    <nav
      className="flex border-b border-slate-200 overflow-x-auto mb-6 bg-white rounded-t-md px-2 shadow-xs"
      role="tablist"
      aria-label="Assessment Builder Stepper Navigation"
    >
      <div className="flex gap-1 py-1 min-w-max">
        {steps.map((step) => {
          const isActive = activeStep === step.id;
          return (
            <button
              key={step.id}
              type="button"
              role="tab"
              id={`step-tab-${step.id}`}
              aria-selected={isActive}
              aria-controls={`step-panel-${step.id}`}
              onClick={() => onSelectStep(step.id)}
              className={`flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-md transition-colors relative ${
                isActive
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              <span
                className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-mono ${
                  isActive ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"
                }`}
              >
                {step.id}
              </span>
              <span>{step.label}</span>
              {step.isDirty && (
                <span
                  title="Unsaved changes in this step"
                  className={`h-2 w-2 rounded-full ${isActive ? "bg-amber-400" : "bg-amber-500"}`}
                  aria-label="Unsaved changes"
                />
              )}
              {step.badge !== undefined && (
                <span
                  className={`ml-0.5 rounded px-1.5 py-0.2 text-[10px] font-mono ${
                    isActive
                      ? "bg-white/25 text-white"
                      : "bg-slate-100 text-slate-600 border border-slate-200"
                  }`}
                >
                  {step.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
