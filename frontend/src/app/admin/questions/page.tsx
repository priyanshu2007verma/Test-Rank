"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";

import { useDebounce } from "@/hooks";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert } from "@/components/ui/alert";
import { Pagination } from "@/components/ui/pagination";

import { SearchIcon, BookOpenIcon, RefreshCwIcon, FilterIcon } from "@/components/ui/icons";

import {
  listQuestions,
  createQuestion,
  updateQuestion,
  deleteQuestion,
} from "@/features/questions/questions-service";

import type { QuestionAdmin, QuestionDifficulty } from "@/features/questions/types";

import { normalizeError } from "@/lib/error-utils";

type QuestionForm = {
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_answer: "A" | "B" | "C" | "D";
  marks: string;
  negative_marks: string;
  subject: string;
  topic: string;
  explanation: string;
  tags: string;
  difficulty: QuestionDifficulty;
};

const EMPTY_FORM: QuestionForm = {
  question_text: "",
  option_a: "",
  option_b: "",
  option_c: "",
  option_d: "",
  correct_answer: "A",
  marks: "1",
  negative_marks: "0",
  subject: "",
  topic: "",
  explanation: "",
  tags: "",
  difficulty: "MEDIUM",
};

export default function QuestionBankPage() {
  const [questions, setQuestions] = useState<QuestionAdmin[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);

  /* =========================================================
     FILTERS
     ========================================================= */

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);

  const [subject, setSubject] = useState("");

  const [difficulty, setDifficulty] = useState<QuestionDifficulty | "ALL">("ALL");

  /* =========================================================
     QUESTION EDITOR
     ========================================================= */

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuestionAdmin | null>(null);

  const [form, setForm] = useState<QuestionForm>(EMPTY_FORM);

  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  /* =========================================================
     DELETE
     ========================================================= */

  const [questionToDelete, setQuestionToDelete] = useState<QuestionAdmin | null>(null);

  const [isDeleting, setIsDeleting] = useState(false);

  /* =========================================================
     DATA
     ========================================================= */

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
        page_size: pageSize,
      });

      setQuestions(resp.items);
      setTotalCount(resp.total);
      setTotalPages(resp.total_pages);
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to load questions from Question Bank.");

      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, subject, difficulty, page, pageSize]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  /* =========================================================
     FORM HELPERS
     ========================================================= */

  const updateForm = <K extends keyof QuestionForm>(field: K, value: QuestionForm[K]) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const openCreateEditor = () => {
    setEditingQuestion(null);
    setForm(EMPTY_FORM);
    setFormErrors([]);
    setIsEditorOpen(true);
  };

  const openEditEditor = (question: QuestionAdmin) => {
    setEditingQuestion(question);

    setForm({
      question_text: question.question_text ?? "",
      option_a: question.option_a ?? "",
      option_b: question.option_b ?? "",
      option_c: question.option_c ?? "",
      option_d: question.option_d ?? "",
      correct_answer:
        question.correct_answer === "A" ||
        question.correct_answer === "B" ||
        question.correct_answer === "C" ||
        question.correct_answer === "D"
          ? question.correct_answer
          : "A",
      marks: String(question.marks ?? "1"),
      negative_marks: String(question.negative_marks ?? "0"),
      subject: question.subject ?? "",
      topic: question.topic ?? "",
      explanation: question.explanation ?? "",
      tags: Array.isArray(question.tags) ? question.tags.join(", ") : (question.tags ?? ""),
      difficulty: question.difficulty ?? "MEDIUM",
    });

    setFormErrors([]);
    setIsEditorOpen(true);
  };

  const closeEditor = () => {
    if (isSaving) return;

    setIsEditorOpen(false);
    setEditingQuestion(null);
    setForm(EMPTY_FORM);
    setFormErrors([]);
  };

  /* =========================================================
     VALIDATION
     ========================================================= */

  const validateForm = () => {
    const errors: string[] = [];

    if (!form.question_text.trim()) {
      errors.push("Question text is required.");
    }

    if (!form.option_a.trim()) {
      errors.push("Option A is required.");
    }

    if (!form.option_b.trim()) {
      errors.push("Option B is required.");
    }

    if (!form.option_c.trim()) {
      errors.push("Option C is required.");
    }

    if (!form.option_d.trim()) {
      errors.push("Option D is required.");
    }

    if (!form.subject.trim()) {
      errors.push("Subject is required.");
    }

    const marks = Number(form.marks);
    const negativeMarks = Number(form.negative_marks);

    if (!Number.isFinite(marks) || marks <= 0) {
      errors.push("Marks must be greater than 0.");
    }

    if (!Number.isFinite(negativeMarks) || negativeMarks < 0) {
      errors.push("Negative marks cannot be negative.");
    }

    setFormErrors(errors);

    return errors.length === 0;
  };

  /* =========================================================
     SAVE QUESTION
     ========================================================= */

  const saveQuestion = async () => {
    if (!validateForm()) return;

    setIsSaving(true);
    setFormErrors([]);

    try {
      const tags = form.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean);

      const payload = {
        question_text: form.question_text.trim(),

        option_a: form.option_a.trim(),
        option_b: form.option_b.trim(),
        option_c: form.option_c.trim(),
        option_d: form.option_d.trim(),

        correct_answer: form.correct_answer,

        marks: Number(form.marks),
        negative_marks: Number(form.negative_marks),

        subject: form.subject.trim(),
        topic: form.topic.trim() || undefined,

        difficulty: form.difficulty,

        explanation: form.explanation.trim() || undefined,

        tags,
      };

      if (editingQuestion) {
        await updateQuestion(editingQuestion.id, payload);
      } else {
        await createQuestion(payload);
      }

      closeEditor();

      await fetchQuestions();
    } catch (err: unknown) {
      const normalized = normalizeError(
        err,
        editingQuestion ? "Failed to update question." : "Failed to create question."
      );

      setFormErrors([normalized.message, ...normalized.errors]);
    } finally {
      setIsSaving(false);
    }
  };

  /* =========================================================
     DELETE
     ========================================================= */

  const confirmDelete = async () => {
    if (!questionToDelete) return;

    setIsDeleting(true);

    try {
      await deleteQuestion(questionToDelete.id);

      setQuestionToDelete(null);

      await fetchQuestions();
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to archive question.");

      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setIsDeleting(false);
    }
  };

  /* =========================================================
     HELPERS
     ========================================================= */

  const getDifficultyBadge = (diff: QuestionDifficulty) => {
    switch (diff) {
      case "EASY":
        return (
          <Badge variant="easy" size="sm">
            EASY
          </Badge>
        );

      case "MEDIUM":
        return (
          <Badge variant="medium" size="sm">
            MEDIUM
          </Badge>
        );

      case "HARD":
        return (
          <Badge variant="hard" size="sm">
            HARD
          </Badge>
        );

      default:
        return null;
    }
  };

  const resetFilters = () => {
    setSearch("");
    setSubject("");
    setDifficulty("ALL");
    setPage(1);
  };

  const hasActiveFilters =
    search.trim().length > 0 || subject.trim().length > 0 || difficulty !== "ALL";

  const visibleRange = useMemo(() => {
    if (totalCount === 0) return "0";

    const start = (page - 1) * pageSize + 1;
    const end = Math.min(page * pageSize, totalCount);

    return `${start}–${end}`;
  }, [page, pageSize, totalCount]);

  return (
    <>
      <div className="space-y-8 pb-16">
        {/* =====================================================
            HEADER
        ===================================================== */}

        <header className="flex flex-col gap-6 border-b border-slate-200 pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400">
              Workspace / Question Bank
            </p>

            <div className="flex items-center gap-3">
              <h1 className="text-[30px] font-semibold tracking-[-0.035em] text-slate-950">
                Question Bank
              </h1>

              <span className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                Authoring
              </span>
            </div>

            <p className="mt-2 max-w-2xl text-[13px] leading-6 text-slate-500">
              Create, review, organize, and maintain reusable assessment questions in the central
              TestRank repository.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden items-center gap-2 border border-slate-200 bg-white px-3 py-2 sm:flex">
              <BookOpenIcon size={14} className="text-slate-400" />

              <span className="font-mono text-[11px] font-medium text-slate-700">
                {totalCount.toLocaleString()}
              </span>

              <span className="text-[10px] text-slate-400">active questions</span>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchQuestions}
              disabled={isLoading}
              className="h-9"
            >
              <RefreshCwIcon size={14} className={isLoading ? "mr-1.5 animate-spin" : "mr-1.5"} />
              Refresh
            </Button>

            <Button variant="primary" size="sm" onClick={openCreateEditor} className="h-9">
              <span className="mr-1.5 text-base leading-none">+</span>
              New Question
            </Button>
          </div>
        </header>

        {/* =====================================================
            ERROR
        ===================================================== */}

        {errorMsg && (
          <Alert variant="error" title="Question Bank error">
            <p>{errorMsg}</p>

            {serverErrors.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                {serverErrors.map((error, index) => (
                  <li key={index}>{error}</li>
                ))}
              </ul>
            )}

            <div className="mt-3">
              <Button variant="outline" size="sm" onClick={fetchQuestions}>
                Retry
              </Button>
            </div>
          </Alert>
        )}

        {/* =====================================================
            AUTHORING HERO
        ===================================================== */}

        <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white">
          <div className="relative p-6 sm:p-8">
            <div className="pointer-events-none absolute right-[-70px] top-[-100px] h-[230px] w-[230px] rounded-full border-[26px] border-slate-800/70" />

            <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <div className="mb-3 flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-blue-400" />

                  <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-blue-400">
                    Question Authoring
                  </span>
                </div>

                <h2 className="text-2xl font-semibold tracking-[-0.03em]">
                  Build your assessment repository.
                </h2>

                <p className="mt-2 max-w-xl text-xs leading-5 text-slate-400">
                  Questions created here become reusable assessment items. Create them once,
                  classify them properly, and attach them to tests later.
                </p>
              </div>

              <div className="grid grid-cols-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
                <div className="border-r border-slate-800 px-4 py-4">
                  <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-slate-500">
                    Active
                  </div>

                  <div className="mt-2 font-mono text-xl font-semibold">{totalCount}</div>
                </div>

                <div className="border-r border-slate-800 px-4 py-4">
                  <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-slate-500">
                    View
                  </div>

                  <div className="mt-2 font-mono text-xl font-semibold">{questions.length}</div>
                </div>

                <div className="px-4 py-4">
                  <div className="font-mono text-[9px] uppercase tracking-[0.1em] text-slate-500">
                    Page
                  </div>

                  <div className="mt-2 font-mono text-xl font-semibold">{totalPages || 0}</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================
            FILTERS
        ===================================================== */}

        <section className="border border-slate-200 bg-white">
          <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <FilterIcon size={15} className="text-slate-400" />

              <div>
                <p className="text-xs font-semibold text-slate-900">Find questions</p>

                <p className="mt-0.5 text-[10px] text-slate-400">
                  Search the active repository by text, subject, or difficulty.
                </p>
              </div>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 transition-colors hover:text-slate-950 sm:text-right"
              >
                Clear filters
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 p-5 md:grid-cols-[minmax(0,1.6fr)_minmax(180px,0.8fr)_180px]">
            <div className="relative">
              <SearchIcon
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="text"
                placeholder="Search question text or tags..."
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                className="h-10 w-full border border-slate-200 bg-slate-50/50 pl-9 pr-3 text-xs text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:ring-1 focus:ring-slate-200"
              />
            </div>

            <input
              type="text"
              placeholder="Filter by subject..."
              value={subject}
              onChange={(event) => {
                setSubject(event.target.value);
                setPage(1);
              }}
              className="h-10 w-full border border-slate-200 bg-slate-50/50 px-3 text-xs text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:ring-1 focus:ring-slate-200"
            />

            <Select
              value={difficulty}
              onChange={(event) => {
                setDifficulty(event.target.value as QuestionDifficulty | "ALL");

                setPage(1);
              }}
              className="h-10 border-slate-200 bg-slate-50/50 text-xs"
            >
              <option value="ALL">All Difficulties</option>

              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </Select>
          </div>

          <div className="flex min-h-[38px] flex-wrap items-center gap-2 border-t border-slate-100 px-5 py-2.5">
            <span className="mr-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Filters
            </span>

            {difficulty !== "ALL" && (
              <button
                type="button"
                onClick={() => {
                  setDifficulty("ALL");
                  setPage(1);
                }}
              >
                <Badge
                  variant={
                    difficulty === "EASY" ? "easy" : difficulty === "MEDIUM" ? "medium" : "hard"
                  }
                  size="sm"
                >
                  {difficulty} ×
                </Badge>
              </button>
            )}

            {subject.trim() && (
              <button
                type="button"
                onClick={() => {
                  setSubject("");
                  setPage(1);
                }}
                className="border border-slate-200 bg-slate-50 px-2.5 py-1 text-[9px] font-medium text-slate-600"
              >
                Subject: {subject} ×
              </button>
            )}

            {search.trim() && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                className="border border-slate-200 bg-slate-50 px-2.5 py-1 text-[9px] font-medium text-slate-600"
              >
                Search: {search} ×
              </button>
            )}

            {!hasActiveFilters && (
              <span className="text-[10px] text-slate-400">No filters applied</span>
            )}
          </div>
        </section>

        {/* =====================================================
            QUESTION REPOSITORY
        ===================================================== */}

        <section>
          <div className="mb-4 flex items-end justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                Question Repository
              </p>

              <p className="mt-1 text-xs text-slate-500">
                Reusable assessment items currently available for TestRank.
              </p>
            </div>

            {!isLoading && totalPages > 0 && (
              <span className="font-mono text-[10px] text-slate-400">
                {visibleRange} / {totalCount}
              </span>
            )}
          </div>

          <div className="overflow-hidden border border-slate-200 bg-white">
            {isLoading ? (
              <div className="divide-y divide-slate-100">
                {[1, 2, 3, 4, 5].map((item) => (
                  <div key={item} className="px-5 py-5">
                    <Skeleton className="h-12 w-full" />
                  </div>
                ))}
              </div>
            ) : questions.length === 0 ? (
              <div className="px-6 py-20 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-slate-50">
                  <BookOpenIcon size={23} className="text-slate-400" />
                </div>

                <h3 className="mt-5 text-sm font-semibold text-slate-900">
                  {hasActiveFilters ? "No questions found" : "Your question bank is empty"}
                </h3>

                <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-slate-400">
                  {hasActiveFilters
                    ? "No active questions match the current search and filter configuration."
                    : "Create your first reusable question to start building assessments."}
                </p>

                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-4 text-xs font-semibold text-slate-700 underline underline-offset-4 hover:text-blue-600"
                  >
                    Clear all filters
                  </button>
                ) : (
                  <Button variant="primary" size="sm" onClick={openCreateEditor} className="mt-5">
                    + Create First Question
                  </Button>
                )}
              </div>
            ) : (
              <>
                {/* Desktop */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[1120px] border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70">
                        <th className="w-[40%] px-5 py-3 text-left text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                          Question
                        </th>

                        <th className="w-[15%] px-3 py-3 text-left text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                          Classification
                        </th>

                        <th className="w-[11%] px-3 py-3 text-center text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                          Difficulty
                        </th>

                        <th className="w-[11%] px-3 py-3 text-center text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                          Scoring
                        </th>

                        <th className="w-[8%] px-3 py-3 text-center text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                          Key
                        </th>

                        <th className="w-[15%] px-5 py-3 text-right text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                          Actions
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {questions.map((question) => (
                        <tr
                          key={question.id}
                          className="group transition-colors hover:bg-slate-50/80"
                        >
                          <td className="px-5 py-5 align-top">
                            <div className="max-w-[560px]">
                              <p className="text-xs font-medium leading-5 text-slate-900">
                                {question.question_text}
                              </p>

                              <p className="mt-2 font-mono text-[9px] text-slate-400">
                                ID {question.id.slice(0, 12).toUpperCase()}
                              </p>
                            </div>
                          </td>

                          <td className="px-3 py-5 align-top">
                            <p className="text-xs font-semibold text-slate-800">
                              {question.subject}
                            </p>

                            {question.topic ? (
                              <p className="mt-1 truncate text-[10px] text-slate-400">
                                {question.topic}
                              </p>
                            ) : (
                              <p className="mt-1 text-[10px] text-slate-300">No topic</p>
                            )}
                          </td>

                          <td className="px-3 py-5 text-center align-top">
                            {getDifficultyBadge(question.difficulty)}
                          </td>

                          <td className="px-3 py-5 text-center align-top">
                            <div className="font-mono text-[10px] font-semibold text-slate-800">
                              +{question.marks}
                            </div>

                            <div className="mt-1 font-mono text-[9px] text-slate-400">
                              -{question.negative_marks}
                            </div>
                          </td>

                          <td className="px-3 py-5 text-center align-top">
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs font-semibold text-slate-800">
                              {question.correct_answer}
                            </span>
                          </td>

                          <td className="px-5 py-5 text-right align-top">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openEditEditor(question)}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[10px] font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
                              >
                                Edit
                              </button>

                              <button
                                type="button"
                                onClick={() => setQuestionToDelete(question)}
                                className="rounded-lg border border-red-100 bg-white px-3 py-1.5 text-[10px] font-semibold text-red-500 transition hover:border-red-200 hover:bg-red-50"
                              >
                                Archive
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {questions.map((question) => (
                    <article key={question.id} className="p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-xs font-medium leading-5 text-slate-900">
                            {question.question_text}
                          </p>

                          <p className="mt-2 font-mono text-[9px] text-slate-400">
                            ID {question.id.slice(0, 12).toUpperCase()}
                          </p>
                        </div>

                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs font-semibold text-slate-800">
                          {question.correct_answer}
                        </span>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-semibold text-slate-700">
                          {question.subject}
                        </span>

                        {question.topic && (
                          <>
                            <span className="text-[10px] text-slate-300">/</span>

                            <span className="text-[10px] text-slate-400">{question.topic}</span>
                          </>
                        )}

                        <span className="text-[10px] text-slate-300">/</span>

                        {getDifficultyBadge(question.difficulty)}
                      </div>

                      <div className="mt-4 flex items-center gap-5 border-t border-slate-100 pt-3">
                        <div>
                          <p className="text-[9px] uppercase tracking-[0.12em] text-slate-400">
                            Correct
                          </p>

                          <p className="mt-1 font-mono text-[10px] font-semibold text-slate-800">
                            +{question.marks}
                          </p>
                        </div>

                        <div>
                          <p className="text-[9px] uppercase tracking-[0.12em] text-slate-400">
                            Negative
                          </p>

                          <p className="mt-1 font-mono text-[10px] text-slate-500">
                            -{question.negative_marks}
                          </p>
                        </div>

                        <div className="ml-auto flex gap-2">
                          <button
                            type="button"
                            onClick={() => openEditEditor(question)}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-[10px] font-semibold text-slate-600"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => setQuestionToDelete(question)}
                            className="rounded-lg border border-red-100 px-3 py-1.5 text-[10px] font-semibold text-red-500"
                          >
                            Archive
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}

            {totalPages > 0 && (
              <div className="border-t border-slate-200 bg-slate-50/50 px-4 py-3">
                <Pagination
                  currentPage={page}
                  totalPages={totalPages || 1}
                  onPageChange={setPage}
                  totalItems={totalCount}
                  pageSize={pageSize}
                />
              </div>
            )}
          </div>
        </section>
      </div>

      {/* =========================================================
          QUESTION EDITOR DRAWER
      ========================================================= */}

      {isEditorOpen && (
        <>
          <button
            type="button"
            aria-label="Close question editor"
            onClick={closeEditor}
            className="fixed inset-0 z-40 bg-slate-950/25 backdrop-blur-[1px]"
          />

          <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[620px] flex-col border-l border-slate-200 bg-white shadow-2xl">
            {/* Drawer header */}
            <div className="border-b border-slate-200 bg-slate-950 px-6 py-6 text-white">
              <div className="flex items-start justify-between gap-5">
                <div>
                  <div className="font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-blue-400">
                    {editingQuestion ? "Question Editor" : "Question Authoring"}
                  </div>

                  <h2 className="mt-2 text-xl font-semibold">
                    {editingQuestion ? "Edit question" : "Create question"}
                  </h2>

                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    {editingQuestion
                      ? "Update the reusable assessment item."
                      : "Add a reusable question to the TestRank repository."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeEditor}
                  disabled={isSaving}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 text-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
                >
                  ×
                </button>
              </div>
            </div>

            {/* Drawer body */}
            <div className="flex-1 overflow-y-auto">
              <div className="space-y-7 p-6">
                {formErrors.length > 0 && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                    <div className="text-xs font-semibold text-red-800">
                      Please fix the following:
                    </div>

                    <ul className="mt-2 list-disc space-y-1 pl-4 text-[11px] text-red-700">
                      {formErrors.map((error, index) => (
                        <li key={index}>{error}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Question */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-500">
                      Question
                    </label>

                    <span className="font-mono text-[9px] text-slate-400">
                      {form.question_text.length}/5000
                    </span>
                  </div>

                  <textarea
                    value={form.question_text}
                    onChange={(event) => updateForm("question_text", event.target.value)}
                    maxLength={5000}
                    rows={5}
                    placeholder="Enter the question text..."
                    className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-sm leading-6 text-slate-900 outline-none transition focus:border-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-100"
                  />
                </div>

                {/* Options */}
                <div>
                  <div className="mb-3 flex items-end justify-between">
                    <div>
                      <label className="text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-500">
                        Answer Options
                      </label>

                      <p className="mt-1 text-[10px] text-slate-400">
                        Select the correct option below.
                      </p>
                    </div>

                    <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[9px] font-semibold text-slate-500">
                      KEY: {form.correct_answer}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {(
                      [
                        ["A", "option_a"],
                        ["B", "option_b"],
                        ["C", "option_c"],
                        ["D", "option_d"],
                      ] as const
                    ).map(([letter, field]) => {
                      const selected = form.correct_answer === letter;

                      return (
                        <div
                          key={letter}
                          className={`rounded-xl border p-3 transition ${
                            selected ? "border-blue-300 bg-blue-50/50" : "border-slate-200 bg-white"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => updateForm("correct_answer", letter)}
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-semibold transition ${
                                selected
                                  ? "border-blue-600 bg-blue-600 text-white"
                                  : "border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300"
                              }`}
                              title={`Mark ${letter} as correct`}
                            >
                              {letter}
                            </button>

                            <input
                              value={form[field]}
                              onChange={(event) => updateForm(field, event.target.value)}
                              maxLength={1000}
                              placeholder={`Option ${letter}`}
                              className="h-10 min-w-0 flex-1 bg-transparent text-xs text-slate-900 outline-none placeholder:text-slate-400"
                            />

                            <span
                              className={`hidden rounded-md px-2 py-1 font-mono text-[8px] font-semibold uppercase tracking-[0.08em] sm:inline-flex ${
                                selected ? "bg-blue-100 text-blue-700" : "text-slate-300"
                              }`}
                            >
                              {selected ? "Correct" : "Select"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Classification */}
                <div>
                  <div className="mb-3">
                    <label className="text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-500">
                      Classification
                    </label>

                    <p className="mt-1 text-[10px] text-slate-400">
                      Helps organize and retrieve questions later.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-[10px] font-medium text-slate-500">
                        Subject
                      </label>

                      <input
                        value={form.subject}
                        onChange={(event) => updateForm("subject", event.target.value)}
                        placeholder="Mathematics"
                        className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-[10px] font-medium text-slate-500">
                        Topic
                      </label>

                      <input
                        value={form.topic}
                        onChange={(event) => updateForm("topic", event.target.value)}
                        placeholder="Algebra"
                        className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-[10px] font-medium text-slate-500">
                        Difficulty
                      </label>

                      <Select
                        value={form.difficulty}
                        onChange={(event) =>
                          updateForm("difficulty", event.target.value as QuestionDifficulty)
                        }
                        className="h-10 border-slate-200 bg-slate-50/50 text-xs"
                      >
                        <option value="EASY">Easy</option>

                        <option value="MEDIUM">Medium</option>

                        <option value="HARD">Hard</option>
                      </Select>
                    </div>
                  </div>
                </div>

                {/* Scoring */}
                <div>
                  <label className="mb-3 block text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-500">
                    Scoring
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1.5 block text-[10px] font-medium text-slate-500">
                        Marks
                      </label>

                      <input
                        type="number"
                        min="0.25"
                        step="0.25"
                        value={form.marks}
                        onChange={(event) => updateForm("marks", event.target.value)}
                        className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 font-mono text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-[10px] font-medium text-slate-500">
                        Negative Marks
                      </label>

                      <input
                        type="number"
                        min="0"
                        step="0.25"
                        value={form.negative_marks}
                        onChange={(event) => updateForm("negative_marks", event.target.value)}
                        className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 font-mono text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Tags */}
                <div>
                  <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-500">
                    Tags
                  </label>

                  <input
                    value={form.tags}
                    onChange={(event) => updateForm("tags", event.target.value)}
                    placeholder="algebra, equations, linear"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
                  />

                  <p className="mt-1.5 text-[9px] text-slate-400">
                    Separate multiple tags with commas.
                  </p>
                </div>

                {/* Explanation */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-500">
                      Explanation
                    </label>

                    <span className="text-[9px] text-slate-400">Optional</span>
                  </div>

                  <textarea
                    value={form.explanation}
                    onChange={(event) => updateForm("explanation", event.target.value)}
                    rows={4}
                    placeholder="Explain the correct answer or solution..."
                    className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-xs leading-5 text-slate-900 outline-none focus:border-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-100"
                  />
                </div>

                {/* Preview */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.13em] text-slate-400">
                      Question Preview
                    </span>

                    {getDifficultyBadge(form.difficulty)}
                  </div>

                  <p className="text-sm font-medium leading-6 text-slate-900">
                    {form.question_text || "Your question will appear here."}
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(
                      [
                        ["A", form.option_a],
                        ["B", form.option_b],
                        ["C", form.option_c],
                        ["D", form.option_d],
                      ] as const
                    ).map(([letter, value]) => (
                      <div
                        key={letter}
                        className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 ${
                          form.correct_answer === letter
                            ? "border-emerald-200 bg-emerald-50"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <span className="font-mono text-[10px] font-semibold text-slate-500">
                          {letter}.
                        </span>

                        <span className="text-[10px] leading-4 text-slate-700">
                          {value || `Option ${letter}`}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center gap-4 border-t border-slate-200 pt-3 font-mono text-[9px] text-slate-400">
                    <span>+{form.marks || "0"} marks</span>

                    <span>-{form.negative_marks || "0"} negative</span>

                    <span className="ml-auto">Key: {form.correct_answer}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Drawer footer */}
            <div className="border-t border-slate-200 bg-white px-6 py-4">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={closeEditor}
                  disabled={isSaving}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  Cancel
                </button>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={saveQuestion}
                  disabled={isSaving}
                  className="min-w-[150px]"
                >
                  {isSaving ? (
                    <>
                      <RefreshCwIcon size={13} className="mr-1.5 animate-spin" />
                      Saving...
                    </>
                  ) : editingQuestion ? (
                    "Save Changes"
                  ) : (
                    "Create Question"
                  )}
                </Button>
              </div>
            </div>
          </aside>
        </>
      )}

      {/* =========================================================
          DELETE / ARCHIVE CONFIRMATION
      ========================================================= */}

      {questionToDelete && (
        <>
          <button
            type="button"
            aria-label="Close confirmation"
            onClick={() => {
              if (!isDeleting) {
                setQuestionToDelete(null);
              }
            }}
            className="fixed inset-0 z-[60] bg-slate-950/30"
          />

          <div className="fixed inset-0 z-[70] flex items-center justify-center p-5">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600">
                !
              </div>

              <h2 className="mt-5 text-lg font-semibold text-slate-950">Archive this question?</h2>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                This will remove the question from the active Question Bank view. Historical
                assessment associations should remain protected by the backend lifecycle rules.
              </p>

              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="line-clamp-3 text-xs leading-5 text-slate-700">
                  {questionToDelete.question_text}
                </p>
              </div>

              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuestionToDelete(null)}
                  disabled={isDeleting}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={confirmDelete}
                  disabled={isDeleting}
                  className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
                >
                  {isDeleting ? "Archiving..." : "Archive Question"}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
