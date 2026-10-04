import React from "react";

export type StatusVariant = "success" | "warning" | "danger" | "info" | "neutral";

export interface StatusIndicatorProps {
  status: StatusVariant;
  label?: string;
  pulse?: boolean;
  className?: string;
}

export function StatusIndicator({
  status,
  label,
  pulse = false,
  className = "",
}: StatusIndicatorProps) {
  const dotStyles: Record<StatusVariant, string> = {
    success: "bg-emerald-500",
    warning: "bg-amber-500",
    danger: "bg-rose-500",
    info: "bg-sky-500",
    neutral: "bg-slate-400",
  };

  const textStyles: Record<StatusVariant, string> = {
    success: "text-emerald-700",
    warning: "text-amber-700",
    danger: "text-rose-700",
    info: "text-sky-700",
    neutral: "text-slate-600",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-mono font-medium ${textStyles[status]} ${className}`}
    >
      <span className="relative flex h-2 w-2">
        {pulse && (
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${dotStyles[status]}`}
          />
        )}
        <span className={`relative inline-flex rounded-full h-2 w-2 ${dotStyles[status]}`} />
      </span>
      {label && <span>{label}</span>}
    </span>
  );
}
