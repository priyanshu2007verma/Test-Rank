import React from "react";

export type BadgeVariant =
  | "draft"
  | "published"
  | "closed"
  | "easy"
  | "medium"
  | "hard"
  | "mixed"
  | "info"
  | "neutral"
  | "success"
  | "danger"
  | "warning";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: "sm" | "md";
}

export function Badge({
  children,
  variant = "neutral",
  size = "md",
  className = "",
  ...props
}: BadgeProps) {
  const baseStyles = "inline-flex items-center font-medium rounded border uppercase tracking-wider";

  const sizeStyles = {
    sm: "px-1.5 py-0.5 text-[10px] leading-tight font-mono",
    md: "px-2.5 py-0.5 text-xs leading-none font-mono",
  };

  const variantStyles: Record<BadgeVariant, string> = {
    draft: "bg-amber-50 text-amber-800 border-amber-300",
    published: "bg-emerald-50 text-emerald-800 border-emerald-300",
    closed: "bg-slate-100 text-slate-700 border-slate-300",
    easy: "bg-green-50 text-green-700 border-green-200",
    medium: "bg-blue-50 text-blue-700 border-blue-200",
    hard: "bg-purple-50 text-purple-700 border-purple-200",
    mixed: "bg-indigo-50 text-indigo-700 border-indigo-200",
    info: "bg-sky-50 text-sky-800 border-sky-300",
    neutral: "bg-slate-100 text-slate-800 border-slate-200",
    success: "bg-emerald-50 text-emerald-800 border-emerald-300",
    danger: "bg-rose-50 text-rose-800 border-rose-300",
    warning: "bg-amber-50 text-amber-800 border-amber-300",
  };

  return (
    <span
      className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}
