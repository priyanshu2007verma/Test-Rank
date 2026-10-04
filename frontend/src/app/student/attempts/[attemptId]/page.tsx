"use client";

import React, { useEffect, useState, use, useCallback, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  getAttempt,
  saveAnswer,
  clearAnswer,
  toggleReview,
  submitAttempt,
} from "@/features/attempts/attempts-service";
import type { AttemptDetail, AttemptQuestionCandidate } from "@/features/attempts/types";
import { useExamTimer } from "@/features/test-taking/use-exam-timer";
import { ExamHeader } from "@/features/test-taking/components/ExamHeader";
import { QuestionDisplay } from "@/features/test-taking/components/QuestionDisplay";
import { QuestionPalette } from "@/features/test-taking/components/QuestionPalette";
import { SubmitConfirmationModal } from "@/features/test-taking/components/SubmitConfirmationModal";
import type { SaveState } from "@/features/test-taking/components/SaveStatusIndicator";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiClientError } from "@/lib/api-client";
import { ClipboardListIcon, XIcon } from "@/components/ui/icons";

interface PageProps {
  params: Promise<{ attemptId: string }>;
}

export default function StudentAttemptPage({ params }: PageProps) {
  const resolvedParams = use(params);
  const attemptId = resolvedParams.attemptId;
  const router = useRouter();

  // Attempt Data State
  const [attempt, setAttempt] = useState<AttemptDetail | null>(null);
  const [questions, setQuestions] = useState<AttemptQuestionCandidate[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Auto-Save State
  const [saveStatus, setSaveStatus] = useState<SaveState>("SAVED");
  const [pendingAction, setPendingAction] = useState<(() => Promise<void>) | null>(null);

  // Submit Modal State
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);

  // Server Clock & Expiry
  const [expiresAt, setExpiresAt] = useState<string>("");
  const [serverTime, setServerTime] = useState<string>("");
  const isSubmittedRef = useRef(false);

  // Auto-submit on time expiry
  const handleTimeExpired = useCallback(async () => {
    if (isSubmittedRef.current) return;
    isSubmittedRef.current = true;
    setIsSubmitting(true);
    try {
      await submitAttempt(attemptId);
      router.push(`/student/attempts/${attemptId}/result`);
    } catch {
      // If submit fails or was already auto-submitted on server, route to result
      router.push(`/student/attempts/${attemptId}/result`);
    }
  }, [attemptId, router]);

  // Server-Synchronized Timer Hook
  const { formattedTime, isWarning, isCritical, isExpired } = useExamTimer({
    expiresAt,
    serverTime,
    onExpire: handleTimeExpired,
  });

  // Load Attempt on Mount
  useEffect(() => {
    async function loadAttemptData() {
      setIsLoading(true);
      setLoadError(null);
      try {
        const data = await getAttempt(attemptId);

        // If attempt is already completed, route immediately to result
        if (data.status !== "IN_PROGRESS") {
          router.replace(`/student/attempts/${attemptId}/result`);
          return;
        }

        setAttempt(data);
        setQuestions(data.questions || []);
        setExpiresAt(data.expires_at);
        setServerTime(data.server_time);
      } catch (err: unknown) {
        if (err instanceof ApiClientError) {
          setLoadError(err.message || "Failed to load attempt.");
        } else {
          setLoadError("Failed to load attempt data.");
        }
      } finally {
        setIsLoading(false);
      }
    }

    loadAttemptData();
  }, [attemptId, router]);

  // Browser Navigation & Refresh Protection (beforeunload)
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isSubmittedRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  // Action: Select / Change Answer
  const handleSelectAnswer = useCallback(
    async (optionKey: "A" | "B" | "C" | "D") => {
      if (isExpired || isSubmitting) return;

      const currentQuestion = questions[currentIndex];
      if (!currentQuestion) return;

      // Optimistic UI update
      setQuestions((prev) =>
        prev.map((q, idx) => (idx === currentIndex ? { ...q, selected_answer: optionKey } : q))
      );

      const executeSave = async () => {
        setSaveStatus("SAVING");
        try {
          await saveAnswer(attemptId, currentQuestion.question_id, {
            selected_answer: optionKey,
          });
          setSaveStatus("SAVED");
          setPendingAction(null);
        } catch {
          setSaveStatus("ERROR");
          setPendingAction(() => () => handleSelectAnswer(optionKey));
        }
      };

      await executeSave();
    },
    [isExpired, isSubmitting, questions, currentIndex, attemptId]
  );

  // Action: Clear Selected Answer
  const handleClearAnswer = useCallback(async () => {
    if (isExpired || isSubmitting) return;

    const currentQuestion = questions[currentIndex];
    if (!currentQuestion) return;

    // Optimistic UI update
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === currentIndex ? { ...q, selected_answer: null } : q))
    );

    const executeClear = async () => {
      setSaveStatus("SAVING");
      try {
        await clearAnswer(attemptId, currentQuestion.question_id);
        setSaveStatus("SAVED");
        setPendingAction(null);
      } catch {
        setSaveStatus("ERROR");
        setPendingAction(() => handleClearAnswer);
      }
    };

    await executeClear();
  }, [isExpired, isSubmitting, questions, currentIndex, attemptId]);

  // Action: Toggle Mark for Review
  const handleToggleReview = useCallback(async () => {
    if (isExpired || isSubmitting) return;

    const currentQuestion = questions[currentIndex];
    if (!currentQuestion) return;

    const nextFlag = !currentQuestion.is_marked_for_review;

    // Optimistic UI update
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === currentIndex ? { ...q, is_marked_for_review: nextFlag } : q))
    );

    try {
      await toggleReview(attemptId, currentQuestion.question_id, {
        is_marked_for_review: nextFlag,
      });
    } catch {
      // Revert if failed
      setQuestions((prev) =>
        prev.map((q, idx) => (idx === currentIndex ? { ...q, is_marked_for_review: !nextFlag } : q))
      );
    }
  }, [isExpired, isSubmitting, questions, currentIndex, attemptId]);

  // Action: Submit Attempt
  const handleConfirmSubmit = useCallback(async () => {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      isSubmittedRef.current = true;
      await submitAttempt(attemptId);
      setIsSubmitModalOpen(false);
      router.push(`/student/attempts/${attemptId}/result`);
    } catch (err: unknown) {
      isSubmittedRef.current = false;
      if (err instanceof ApiClientError) {
        setSubmitError(err.message || "Failed to submit assessment.");
      } else if (err instanceof Error) {
        setSubmitError(err.message);
      } else {
        setSubmitError("Failed to submit assessment. Please retry.");
      }
      setIsSubmitting(false);
    }
  }, [attemptId, router]);

  // Navigation and Modal Callbacks
  const handleNext = useCallback(() => {
    setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1));
  }, [questions.length]);

  const handlePrevious = useCallback(() => {
    setCurrentIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const handleSelectIndex = useCallback((idx: number) => {
    setCurrentIndex(idx);
    setMobilePaletteOpen(false);
  }, []);

  const handleRetrySave = useCallback(() => {
    if (pendingAction) {
      pendingAction();
    }
  }, [pendingAction]);

  const handleOpenSubmitModal = useCallback(() => {
    setIsSubmitModalOpen(true);
  }, []);

  const handleCloseSubmitModal = useCallback(() => {
    setIsSubmitModalOpen(false);
  }, []);

  // Computed counts for header and modals (memoized)
  const { answeredCount, markedCount, unansweredCount } = useMemo(() => {
    let answered = 0;
    let marked = 0;
    questions.forEach((q) => {
      if (q.selected_answer !== null && q.selected_answer !== undefined) {
        answered++;
      }
      if (q.is_marked_for_review) {
        marked++;
      }
    });
    return {
      answeredCount: answered,
      markedCount: marked,
      unansweredCount: Math.max(0, questions.length - answered),
    };
  }, [questions]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6 space-y-4">
        <div className="w-full max-w-3xl p-6 bg-white rounded-xl border border-slate-200 shadow-sm space-y-6">
          <div className="flex justify-between items-center">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-8 w-24" />
          </div>
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </div>
    );
  }

  if (loadError || !attempt) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-4">
          <Alert variant="error" title="Assessment Load Error">
            {loadError || "Could not retrieve assessment attempt."}
          </Alert>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => router.push("/student/tests")}
              className="px-4 py-2 bg-slate-900 text-white rounded text-xs font-semibold"
            >
              Return to Catalog
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
      {/* Focused Exam Top Header */}
      <ExamHeader
        testTitle={attempt.test_title}
        formattedTime={formattedTime}
        isWarning={isWarning}
        isCritical={isCritical}
        isExpired={isExpired}
        saveStatus={saveStatus}
        onRetrySave={handleRetrySave}
        onSubmitClick={handleOpenSubmitModal}
        answeredCount={answeredCount}
        totalQuestions={questions.length}
      />

      {/* Main Exam Stage */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Question Display Section (8 cols on lg) */}
          <div className="lg:col-span-8">
            {currentQuestion ? (
              <QuestionDisplay
                question={currentQuestion}
                currentIndex={currentIndex}
                totalQuestions={questions.length}
                selectedAnswer={currentQuestion.selected_answer}
                isMarkedForReview={currentQuestion.is_marked_for_review}
                isSaving={saveStatus === "SAVING"}
                disabled={isExpired || isSubmitting}
                onSelectAnswer={handleSelectAnswer}
                onClearAnswer={handleClearAnswer}
                onToggleReview={handleToggleReview}
                onNext={handleNext}
                onPrevious={handlePrevious}
              />
            ) : (
              <div className="p-8 bg-white rounded-xl border border-slate-200 text-center text-slate-500">
                No question available at this index.
              </div>
            )}
          </div>

          {/* Desktop Question Palette Sidebar (4 cols on lg) */}
          <div className="hidden lg:block lg:col-span-4">
            <QuestionPalette
              questions={questions}
              currentIndex={currentIndex}
              onSelectIndex={handleSelectIndex}
            />
          </div>
        </div>
      </main>

      {/* Mobile Floating Palette Trigger */}
      <div className="lg:hidden fixed bottom-5 right-5 z-30">
        <button
          type="button"
          onClick={() => setMobilePaletteOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-950 text-white font-medium text-xs shadow-lg border border-slate-800 hover:bg-slate-900 transition-transform active:scale-95 cursor-pointer"
          aria-label="Open Question Palette"
        >
          <ClipboardListIcon size={16} />
          <span>
            Palette ({answeredCount}/{questions.length})
          </span>
        </button>
      </div>

      {/* Mobile Palette Drawer / Modal */}
      {mobilePaletteOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end bg-slate-950/50 backdrop-blur-xs">
          <div
            className="fixed inset-0"
            onClick={() => setMobilePaletteOpen(false)}
            aria-hidden="true"
          />
          <div className="relative bg-white rounded-t-2xl max-h-[85vh] overflow-y-auto p-4 shadow-xl border-t border-slate-200 z-10 animate-in slide-in-from-bottom duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <div className="flex items-center gap-2">
                <ClipboardListIcon size={18} className="text-slate-900" />
                <h3 className="font-bold text-sm text-slate-900">Question Palette</h3>
              </div>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                className="p-1 rounded-md text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Close Palette"
              >
                <XIcon size={18} />
              </button>
            </div>
            <QuestionPalette
              questions={questions}
              currentIndex={currentIndex}
              onSelectIndex={handleSelectIndex}
            />
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      <SubmitConfirmationModal
        isOpen={isSubmitModalOpen}
        onClose={handleCloseSubmitModal}
        onConfirm={handleConfirmSubmit}
        isSubmitting={isSubmitting}
        totalQuestions={questions.length}
        answeredCount={answeredCount}
        unansweredCount={unansweredCount}
        markedReviewCount={markedCount}
        submitError={submitError}
      />
    </div>
  );
}
