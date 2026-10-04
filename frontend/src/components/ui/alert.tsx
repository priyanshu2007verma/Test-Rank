import React from "react";
import { AlertCircleIcon, CheckCircleIcon, XIcon } from "./icons";

export type AlertVariant = "info" | "warning" | "error" | "success";

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
  title?: string;
  onDismiss?: () => void;
}

export function Alert({
  children,
  variant = "info",
  title,
  onDismiss,
  className = "",
  ...props
}: AlertProps) {
  const variantStyles: Record<AlertVariant, { container: string; icon: React.ReactNode }> = {
    info: {
      container: "bg-sky-50 border-sky-200 text-sky-900",
      icon: <AlertCircleIcon className="text-sky-600 shrink-0 mt-0.5" size={18} />,
    },
    warning: {
      container: "bg-amber-50 border-amber-200 text-amber-900",
      icon: <AlertCircleIcon className="text-amber-600 shrink-0 mt-0.5" size={18} />,
    },
    error: {
      container: "bg-rose-50 border-rose-200 text-rose-900",
      icon: <AlertCircleIcon className="text-rose-600 shrink-0 mt-0.5" size={18} />,
    },
    success: {
      container: "bg-emerald-50 border-emerald-200 text-emerald-900",
      icon: <CheckCircleIcon className="text-emerald-600 shrink-0 mt-0.5" size={18} />,
    },
  };

  const { container, icon } = variantStyles[variant];

  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-md border p-3 text-sm shadow-xs ${container} ${className}`}
      {...props}
    >
      {icon}
      <div className="flex-1 min-w-0">
        {title && <h5 className="font-semibold text-xs tracking-tight mb-0.5">{title}</h5>}
        <div className="text-xs leading-relaxed opacity-90">{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded p-0.5 hover:bg-black/5 focus:outline-none focus:ring-1 focus:ring-slate-900"
          aria-label="Dismiss alert"
        >
          <XIcon size={14} />
        </button>
      )}
    </div>
  );
}
