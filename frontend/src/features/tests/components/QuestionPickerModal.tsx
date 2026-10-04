"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useDebounce } from "@/hooks";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert } from "@/components/ui/alert";
import { SearchIcon, PlusIcon, CheckIcon } from "@/components/ui/icons";
import { listQuestions } from "@/features/questions/questions-service";
import type { QuestionAdmin, QuestionDifficulty } from "@/features/questions/types";
import { attachQuestionToTest } from "../tests-service";
import type { TestQuestionAdmin } from "../types";
import { normalizeError } from "@/lib/error-utils";

interface QuestionPickerModalProps {
  testId: string;
  attachedQuestionIds: Set<string>;
  isOpen: boolean;
  onClose: () => void;
  onQuestionAttached: (newTestQuestion: TestQuestionAdmin) => void;
}

export function QuestionPickerModal({
  testId,
  attachedQuestionIds,
  isOpen,
  onClose,
  onQuestionAttached,
}: QuestionPickerModalProps) {
  const [questions, setQuestions] = useState<QuestionAdmin[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);

  // Filters
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [subject, setSubject] = useState("");
  const [difficulty, setDifficulty] = useState<QuestionDifficulty | "ALL">("ALL");
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Attaching state tracker for individual buttons
  const [attachingId, setAttachingId] = useState<string | null>(null);

  const fetchQuestions = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setServerErrors([]);
    try {
      const resp = await listQuestions({
        search: debouncedSearch.trim() || undefined,
        subject: subject.trim() || undefined,
        difficulty: difficulty === "ALL" ? undefined : difficulty,
        status: "ACTIVE",
        page,
        page_size: 10,
      });
      setQuestions(resp.items);
      setTotalCount(resp.total);
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to load questions from Question Bank.");
      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, subject, difficulty, page]);

  useEffect(() => {
    if (isOpen) {
      fetchQuestions();
    }
  }, [isOpen, fetchQuestions]);

  const handleClearFilters = () => {
    setSearch("");
    setSubject("");
    setDifficulty("ALL");
    setPage(1);
  };

  const handleAttach = async (q: QuestionAdmin) => {
    if (attachingId) return; // Prevent concurrent attachments

    setAttachingId(q.id);
    setErrorMsg(null);
    setServerErrors([]);
    try {
      const created = await attachQuestionToTest(testId, {
        question_id: q.id,
      });
      onQuestionAttached(created);
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to attach question to test.");
      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setAttachingId(null);
    }
  };

  const getDifficultyBadgeVariant = (diff: QuestionDifficulty) => {
    switch (diff) {
      case "EASY":
        return "easy";
      case "MEDIUM":
        return "medium";
      case "HARD":
        return "hard";
      default:
        return "neutral";
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Question Bank Selector"
      description="Search and attach active questions from the repository to this test."
      size="xl"
      footer={
        <Button variant="outline" size="sm" onClick={onClose} disabled={attachingId !== null}>
          Done
        </Button>
      }
    >
      <div className="space-y-4">
        {errorMsg && (
          <Alert variant="error" title="Error">
            <p>{errorMsg}</p>
            {serverErrors.length > 0 && (
              <ul className="list-disc pl-5 mt-1.5 space-y-0.5 text-xs">
                {serverErrors.map((e, idx) => (
                  <li key={idx}>{e}</li>
                ))}
              </ul>
            )}
          </Alert>
        )}

        {/* Filter bar */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-md border border-slate-200">
          <div className="relative sm:col-span-2">
            <input
              type="text"
              placeholder="Search question text..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              aria-label="Search question text"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-slate-900 bg-white"
            />
            <SearchIcon
              size={14}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
          </div>

          <input
            type="text"
            placeholder="Filter subject..."
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by subject"
            className="w-full px-3 py-1.5 text-xs rounded border border-slate-300 focus:outline-none focus:ring-1 focus:ring-slate-900 bg-white"
          />

          <Select
            value={difficulty}
            onChange={(e) => {
              setDifficulty(e.target.value as QuestionDifficulty | "ALL");
              setPage(1);
            }}
            aria-label="Filter by difficulty"
            className="py-1.5 text-xs"
          >
            <option value="ALL">All Difficulties</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </Select>
        </div>

        {(search || subject || difficulty !== "ALL") && (
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Filtering active questions</span>
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-slate-800 underline hover:text-slate-950 font-medium"
            >
              Reset Filters
            </button>
          </div>
        )}

        {/* Question List */}
        <div className="border border-slate-200 rounded-md divide-y divide-slate-100 max-h-96 overflow-y-auto bg-white">
          {isLoading ? (
            <div className="p-4 space-y-3">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : questions.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              No matching active questions found in the Question Bank.
            </div>
          ) : (
            questions.map((q) => {
              const isAlreadyAttached = attachedQuestionIds.has(q.id);
              const isCurrentAttaching = attachingId === q.id;
              const isAnyAttaching = attachingId !== null;

              return (
                <div
                  key={q.id}
                  className="p-3 hover:bg-slate-50/70 transition-colors flex items-start justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Badge variant={getDifficultyBadgeVariant(q.difficulty)} size="sm">
                        {q.difficulty}
                      </Badge>
                      <span className="text-xs font-semibold text-slate-700 font-mono">
                        {q.subject}
                        {q.topic ? ` › ${q.topic}` : ""}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono">
                        +{q.marks} pts / -{q.negative_marks} pts
                      </span>
                    </div>
                    <p className="text-xs text-slate-900 line-clamp-2 leading-relaxed">
                      {q.question_text}
                    </p>
                  </div>

                  <div className="shrink-0 pt-0.5">
                    {isAlreadyAttached ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">
                        <CheckIcon size={12} /> Attached
                      </span>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        isLoading={isCurrentAttaching}
                        disabled={isAnyAttaching}
                        onClick={() => handleAttach(q)}
                        aria-label={`Attach question ${q.id}`}
                      >
                        <PlusIcon size={13} /> Attach
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination summary */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
          <span>
            Found <strong>{totalCount}</strong> active questions
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || isLoading || attachingId !== null}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page * 10 >= totalCount || isLoading || attachingId !== null}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
