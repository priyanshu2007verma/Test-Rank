"use client";

import React from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeftIcon, EyeIcon, CheckCircleIcon, LockIcon } from "@/components/ui/icons";
import type { TestAdmin } from "../../types";

interface BuilderHeaderProps {
  test: TestAdmin;
  activeStep: number;
  onSelectStep: (step: number) => void;
  onOpenPublish: () => void;
  onOpenClose: () => void;
}

export function BuilderHeader({
  test,
  activeStep,
  onSelectStep,
  onOpenPublish,
  onOpenClose,
}: BuilderHeaderProps) {
  const getStatusBadge = () => {
    switch (test.status) {
      case "DRAFT":
        return <Badge variant="draft">DRAFT</Badge>;
      case "PUBLISHED":
        return <Badge variant="published">PUBLISHED</Badge>;
      case "CLOSED":
        return <Badge variant="closed">CLOSED</Badge>;
    }
  };

  const questionCount = Number(test.question_count || test.questions?.length || 0);
  const maxMarks = Number(test.max_marks || 0);

  return (
    <div className="bg-white border-b border-slate-200 -mx-4 sm:-mx-6 md:-mx-8 -mt-4 sm:-mt-6 md:-mt-8 px-4 sm:px-6 md:px-8 py-4 mb-6 shadow-xs">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Left: Breadcrumbs & Title */}
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
            <Link
              href="/admin/tests"
              className="hover:text-slate-900 transition-colors inline-flex items-center gap-1"
            >
              <ArrowLeftIcon size={12} /> Tests Catalog
            </Link>
            <span>/</span>
            <span className="text-slate-700">{test.subject}</span>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">{test.title}</h1>
            {getStatusBadge()}
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-600 font-mono pt-0.5">
            <span>
              <strong>{questionCount}</strong> questions
            </span>
            <span>•</span>
            <span>
              <strong>{maxMarks}</strong> total marks
            </span>
            <span>•</span>
            <span>
              <strong>{test.duration_minutes}</strong> min duration
            </span>
          </div>
        </div>

        {/* Right: Lifecycle & Preview Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant={activeStep === 7 ? "primary" : "outline"}
            size="sm"
            onClick={() => onSelectStep(7)}
          >
            <EyeIcon size={14} /> Candidate Preview
          </Button>

          {test.status === "DRAFT" && (
            <Button variant="primary" size="sm" onClick={onOpenPublish}>
              <CheckCircleIcon size={14} /> Publish Assessment
            </Button>
          )}

          {test.status === "PUBLISHED" && (
            <Button variant="destructive" size="sm" onClick={onOpenClose}>
              <LockIcon size={14} /> Close Assessment
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
