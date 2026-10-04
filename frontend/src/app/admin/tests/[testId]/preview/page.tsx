"use client";

import React, { useState, useEffect, useCallback, use } from "react";
import Link from "next/link";
import { getAdminTest } from "@/features/tests/tests-service";
import type { TestAdmin } from "@/features/tests/types";
import { PreviewStep } from "@/features/tests/components/builder/PreviewStep";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert } from "@/components/ui/alert";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { ApiClientError } from "@/lib/api-client";

interface PageProps {
  params: Promise<{ testId: string }>;
}

export default function TestDedicatedPreviewPage({ params }: PageProps) {
  const resolvedParams = use(params);
  const testId = resolvedParams.testId;

  const [test, setTest] = useState<TestAdmin | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchTest = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await getAdminTest(testId);
      setTest(data);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message || "Failed to load test details.");
      } else {
        setErrorMsg("Failed to load test.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [testId]);

  useEffect(() => {
    fetchTest();
  }, [fetchTest]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (errorMsg || !test) {
    return (
      <div className="max-w-md mx-auto py-12 space-y-4">
        <Alert variant="error" title="Load Error">
          {errorMsg || "Assessment could not be loaded."}
        </Alert>
        <Link
          href="/admin/tests"
          className="inline-flex items-center gap-1.5 text-xs text-slate-600 font-mono"
        >
          <ArrowLeftIcon size={12} /> Return to Tests Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
          <Link
            href={`/admin/tests/${test.id}/edit`}
            className="hover:text-slate-900 inline-flex items-center gap-1 transition-colors"
          >
            <ArrowLeftIcon size={12} /> Back to Test Builder
          </Link>
          <span>/</span>
          <span className="text-slate-800 font-semibold">{test.title}</span>
        </div>
      </div>

      <PreviewStep test={test} />
    </div>
  );
}
