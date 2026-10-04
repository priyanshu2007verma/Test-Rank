import React from "react";
import { Card } from "./card";

export interface StatCardProps {
  label: string;
  value: string | number;
  secondary?: string;
  description?: string;
  icon?: React.ReactNode;
  trend?: {
    value: string;
    isPositive?: boolean;
  };
  className?: string;
  highlight?: boolean;
}

export function StatCard({
  label,
  value,
  secondary,
  description,
  icon,
  trend,
  className = "",
  highlight = false,
}: StatCardProps) {
  const subText = secondary ?? description;
  return (
    <Card
      className={`p-4 sm:p-5 relative overflow-hidden transition-all duration-150 ${
        highlight
          ? "border-slate-900 bg-slate-900 text-white shadow-md"
          : "border-slate-200/90 bg-white hover:border-slate-300 shadow-xs"
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <p
            className={`text-[11px] font-mono font-medium uppercase tracking-wider truncate ${
              highlight ? "text-slate-300" : "text-slate-500"
            }`}
          >
            {label}
          </p>
          <div className="flex items-baseline gap-2">
            <span
              className={`text-2xl sm:text-3xl font-bold font-mono tracking-tight tabular-nums ${
                highlight ? "text-white" : "text-slate-900"
              }`}
            >
              {value}
            </span>
            {trend && (
              <span
                className={`text-xs font-semibold font-mono ${
                  trend.isPositive ? "text-emerald-500" : "text-rose-500"
                }`}
              >
                {trend.isPositive ? "↑" : "↓"} {trend.value}
              </span>
            )}
          </div>
          {subText && (
            <p className={`text-xs truncate ${highlight ? "text-slate-400" : "text-slate-500"}`}>
              {subText}
            </p>
          )}
        </div>
        {icon && (
          <div
            className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 border ${
              highlight
                ? "bg-slate-800 border-slate-700 text-slate-200"
                : "bg-slate-50 border-slate-200/70 text-slate-600"
            }`}
          >
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
}

export function StatGrid({
  children,
  columns = 4,
  className = "",
}: {
  children: React.ReactNode;
  columns?: 2 | 3 | 4 | 5;
  className?: string;
}) {
  const colStyles = {
    2: "grid-cols-1 sm:grid-cols-2",
    3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
    4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
    5: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5",
  };

  return <div className={`grid gap-4 sm:gap-5 ${colStyles[columns]} ${className}`}>{children}</div>;
}
