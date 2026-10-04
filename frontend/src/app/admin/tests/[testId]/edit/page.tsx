"use client";

import React, { useState, useEffect, useCallback, use } from "react";
import { useRouter } from "next/navigation";
import { getAdminTest } from "@/features/tests/tests-service";
import type { TestAdmin, TestPublishResponse } from "@/features/tests/types";
import { BuilderHeader } from "@/features/tests/components/builder/BuilderHeader";
import {
  BuilderNavigation,
  type StepItem,
} from "@/features/tests/components/builder/BuilderNavigation";
import { BasicInfoStep } from "@/features/tests/components/builder/BasicInfoStep";
import { ConfigurationStep } from "@/features/tests/components/builder/ConfigurationStep";
import { QuestionsStep } from "@/features/tests/components/builder/QuestionsStep";
import { QuestionOrderingStep } from "@/features/tests/components/builder/QuestionOrderingStep";
import { RulesStep } from "@/features/tests/components/builder/RulesStep";
import { SchedulingStep } from "@/features/tests/components/builder/SchedulingStep";
import { PreviewStep } from "@/features/tests/components/builder/PreviewStep";
import { QuestionPoolsManager } from "@/features/pools/QuestionPoolsManager";
import { PublishTestModal } from "@/features/tests/components/PublishTestModal";
import { CloseTestModal } from "@/features/tests/components/CloseTestModal";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { normalizeError } from "@/lib/error-utils";

interface PageProps {
  params: Promise<{ testId: string }>;
}

export default function TestBuilderPage({ params }: PageProps) {
  const resolvedParams = use(params);
  const testId = resolvedParams.testId;
  const router = useRouter();

  const [test, setTest] = useState<TestAdmin | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [activeStep, setActiveStep] = useState(1);

  // Dirty state tracking per step
  const [dirtySteps, setDirtySteps] = useState<Record<number, boolean>>({});

  // Modals
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);

  const setStepDirty = useCallback((stepId: number, isDirty: boolean) => {
    setDirtySteps((prev) => {
      if (prev[stepId] === isDirty) return prev;
      return { ...prev, [stepId]: isDirty };
    });
  }, []);

  const hasAnyDirtyStep = Object.values(dirtySteps).some(Boolean);

  // Protect against accidental browser tab close / refresh
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasAnyDirtyStep) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [hasAnyDirtyStep]);

  const fetchTest = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setServerErrors([]);
    try {
      const data = await getAdminTest(testId);
      setTest(data);
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to load assessment details.");
      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setIsLoading(false);
    }
  }, [testId]);

  useEffect(() => {
    fetchTest();
  }, [fetchTest]);

  const handleTestUpdated = (updated: TestAdmin) => {
    setTest(updated);
  };

  const handlePublished = (resp: TestPublishResponse) => {
    if (test) {
      setTest({
        ...test,
        status: resp.status,
        question_count: resp.question_count,
        max_marks: resp.max_marks,
      });
    }
  };

  const handleClosed = () => {
    if (test) {
      setTest({
        ...test,
        status: "CLOSED",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-10 w-3/4" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (errorMsg || !test) {
    return (
      <div className="max-w-md mx-auto py-12 space-y-4">
        <Alert variant="error" title="Assessment Load Error">
          <p>{errorMsg || "Unable to load test."}</p>
          {serverErrors.length > 0 && (
            <ul className="list-disc pl-5 mt-1.5 space-y-0.5 text-xs">
              {serverErrors.map((e, idx) => (
                <li key={idx}>{e}</li>
              ))}
            </ul>
          )}
        </Alert>
        <Button variant="outline" size="sm" onClick={() => router.push("/admin/tests")}>
          <ArrowLeftIcon size={14} /> Back to Tests Dashboard
        </Button>
      </div>
    );
  }

  const steps: StepItem[] = [
    { id: 1, label: "Information", shortLabel: "Info", isDirty: dirtySteps[1] },
    { id: 2, label: "Configuration", shortLabel: "Config", isDirty: dirtySteps[2] },
    {
      id: 3,
      label: "Questions",
      shortLabel: "Questions",
      badge: test.question_count || test.questions?.length || 0,
    },
    { id: 4, label: "Ordering", shortLabel: "Order", isDirty: dirtySteps[4] },
    { id: 5, label: "Rules", shortLabel: "Rules" },
    { id: 6, label: "Scheduling", shortLabel: "Schedule", isDirty: dirtySteps[6] },
    { id: 7, label: "Candidate Preview", shortLabel: "Preview" },
    { id: 8, label: "Question Pools", shortLabel: "Pools" },
  ];

  return (
    <div className="space-y-2">
      {/* Header with Title, Status, Metrics, and Primary Actions */}
      <BuilderHeader
        test={test}
        activeStep={activeStep}
        onSelectStep={setActiveStep}
        onOpenPublish={() => setIsPublishModalOpen(true)}
        onOpenClose={() => setIsCloseModalOpen(true)}
      />

      {/* Stepper Navigation */}
      <BuilderNavigation steps={steps} activeStep={activeStep} onSelectStep={setActiveStep} />

      {/* Step Panels — Persistent Mount to Prevent State Loss */}
      <div className="mt-4">
        <div
          role="tabpanel"
          id="step-panel-1"
          aria-labelledby="step-tab-1"
          className={activeStep === 1 ? "block" : "hidden"}
        >
          <BasicInfoStep
            test={test}
            onTestUpdated={handleTestUpdated}
            onDirtyChange={(d) => setStepDirty(1, d)}
          />
        </div>

        <div
          role="tabpanel"
          id="step-panel-2"
          aria-labelledby="step-tab-2"
          className={activeStep === 2 ? "block" : "hidden"}
        >
          <ConfigurationStep
            test={test}
            onTestUpdated={handleTestUpdated}
            onDirtyChange={(d) => setStepDirty(2, d)}
          />
        </div>

        <div
          role="tabpanel"
          id="step-panel-3"
          aria-labelledby="step-tab-3"
          className={activeStep === 3 ? "block" : "hidden"}
        >
          <QuestionsStep test={test} onTestUpdated={handleTestUpdated} />
        </div>

        <div
          role="tabpanel"
          id="step-panel-4"
          aria-labelledby="step-tab-4"
          className={activeStep === 4 ? "block" : "hidden"}
        >
          <QuestionOrderingStep
            test={test}
            onTestUpdated={handleTestUpdated}
            onDirtyChange={(d) => setStepDirty(4, d)}
          />
        </div>

        <div
          role="tabpanel"
          id="step-panel-5"
          aria-labelledby="step-tab-5"
          className={activeStep === 5 ? "block" : "hidden"}
        >
          <RulesStep test={test} />
        </div>

        <div
          role="tabpanel"
          id="step-panel-6"
          aria-labelledby="step-tab-6"
          className={activeStep === 6 ? "block" : "hidden"}
        >
          <SchedulingStep
            test={test}
            onTestUpdated={handleTestUpdated}
            onDirtyChange={(d) => setStepDirty(6, d)}
          />
        </div>

        <div
          role="tabpanel"
          id="step-panel-7"
          aria-labelledby="step-tab-7"
          className={activeStep === 7 ? "block" : "hidden"}
        >
          <PreviewStep test={test} />
        </div>

        <div
          role="tabpanel"
          id="step-panel-8"
          aria-labelledby="step-tab-8"
          className={activeStep === 8 ? "block" : "hidden"}
        >
          <QuestionPoolsManager
            testId={test.id}
            isDraft={test.status === "DRAFT"}
            onPoolsChanged={fetchTest}
          />
        </div>
      </div>

      {/* Lifecycle Modals */}
      <PublishTestModal
        test={test}
        isOpen={isPublishModalOpen}
        onClose={() => setIsPublishModalOpen(false)}
        onPublished={handlePublished}
      />

      <CloseTestModal
        test={test}
        isOpen={isCloseModalOpen}
        onClose={() => setIsCloseModalOpen(false)}
        onClosed={handleClosed}
      />
    </div>
  );
}
