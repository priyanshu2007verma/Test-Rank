import React from "react";
import { Card } from "./card";

export interface EmptyStateProps {
  icon?: React.ReactNode | React.ComponentType<{ size?: number; className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
  bordered?: boolean;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
  bordered = true,
}: EmptyStateProps) {
  const renderIcon = () => {
    if (!icon) return null;
    if (React.isValidElement(icon)) return icon;
    if (typeof icon === "function") {
      const IconComp = icon as React.ComponentType<{ size?: number; className?: string }>;
      return <IconComp size={24} />;
    }
    return icon as React.ReactNode;
  };

  const content = (
    <div className="flex flex-col items-center justify-center text-center p-8 sm:p-12 space-y-3 max-w-md mx-auto">
      {icon && (
        <div className="h-12 w-12 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 mb-1">
          {renderIcon()}
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-900 tracking-tight">{title}</h3>
      <p className="text-xs text-slate-500 leading-relaxed max-w-sm">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );

  if (bordered) {
    return (
      <Card className={`border-dashed border-slate-300 bg-white/50 ${className}`}>{content}</Card>
    );
  }

  return <div className={className}>{content}</div>;
}
