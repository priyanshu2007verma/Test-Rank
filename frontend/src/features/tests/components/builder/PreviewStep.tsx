"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ClockIcon, CheckCircleIcon, EyeIcon } from "@/components/ui/icons";
import type { TestAdmin } from "../../types";

interface PreviewStepProps {
  test: TestAdmin;
}

export function PreviewStep({ test }: PreviewStepProps) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

  const questions = test.questions || [];
  const currentTq = questions[currentQuestionIndex];
  const currentQ = currentTq?.question;

  const handleSelectOption = (tqId: string, optionKey: string) => {
    setSelectedAnswers((prev) => ({
      ...prev,
      [tqId]: optionKey,
    }));
  };

  const answeredCount = Object.keys(selectedAnswers).length;

  return (
    <div className="space-y-6">
      {/* Simulation Banner */}
      <div className="bg-slate-900 text-white rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-white/10 flex items-center justify-center text-white shrink-0">
            <EyeIcon size={18} />
          </div>
          <div>
            <h3 className="text-sm font-bold tracking-tight">Candidate Simulation Environment</h3>
            <p className="text-xs text-slate-300">
              Interactive preview rendering exactly what candidates see. Answer keys and
              explanations are strictly excluded.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto font-mono text-xs">
          <span className="bg-white/10 px-2.5 py-1 rounded">Questions: {questions.length}</span>
          <span className="bg-white/10 px-2.5 py-1 rounded">Marks: {test.max_marks} pts</span>
        </div>
      </div>

      {questions.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-slate-500 text-xs">
            No questions are currently attached to this assessment. Attach questions in the
            Questions step to preview candidate delivery.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Main Candidate Question Interface */}
          <div className="lg:col-span-3 space-y-4">
            {/* Top Bar for Exam View */}
            <div className="bg-white border border-slate-200 rounded-md p-4 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider font-mono">
                  Question {currentQuestionIndex + 1} of {questions.length}
                </span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs font-semibold text-slate-700">
                    {test.subject} {currentQ?.topic ? `› ${currentQ.topic}` : ""}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-100 rounded text-xs font-mono font-bold text-slate-800">
                  <ClockIcon size={14} className="text-slate-500" />
                  <span>{test.duration_minutes}:00</span>
                </div>
                <div className="text-right text-xs font-mono">
                  <span className="text-emerald-700 font-bold">+{currentTq.effective_marks}</span>
                  {test.negative_marking && (
                    <span className="text-rose-600 font-bold ml-1">
                      /-{currentTq.effective_negative_marks}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Question Card */}
            <Card className="shadow-xs">
              <CardContent className="p-6 space-y-6">
                <div className="text-sm font-medium text-slate-900 leading-relaxed">
                  {currentQ?.question_text || `Question ${currentTq.question_id}`}
                </div>

                {/* Candidate Options A, B, C, D */}
                <div className="space-y-3 pt-2">
                  {[
                    { key: "A", text: currentQ?.option_a },
                    { key: "B", text: currentQ?.option_b },
                    { key: "C", text: currentQ?.option_c },
                    { key: "D", text: currentQ?.option_d },
                  ].map((opt) => {
                    const isSelected = selectedAnswers[currentTq.id] === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleSelectOption(currentTq.id, opt.key)}
                        className={`w-full text-left p-3.5 rounded-md border text-xs font-normal transition-all flex items-start gap-3 ${
                          isSelected
                            ? "border-slate-900 bg-slate-900/5 ring-1 ring-slate-900 text-slate-900 font-medium"
                            : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50 text-slate-800"
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-mono font-bold shrink-0 mt-0.5 ${
                            isSelected
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-300 text-slate-600"
                          }`}
                        >
                          {opt.key}
                        </span>
                        <span className="flex-1 leading-relaxed">
                          {opt.text || `Option ${opt.key}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Navigation buttons */}
            <div className="flex items-center justify-between bg-white border border-slate-200 rounded-md p-3">
              <Button
                variant="outline"
                size="sm"
                disabled={currentQuestionIndex === 0}
                onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
              >
                Previous Question
              </Button>

              <div className="flex items-center gap-2">
                {selectedAnswers[currentTq.id] && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const updated = { ...selectedAnswers };
                      delete updated[currentTq.id];
                      setSelectedAnswers(updated);
                    }}
                    className="text-xs text-slate-500"
                  >
                    Clear Selection
                  </Button>
                )}

                <Button
                  variant="primary"
                  size="sm"
                  disabled={currentQuestionIndex === questions.length - 1}
                  onClick={() =>
                    setCurrentQuestionIndex((prev) => Math.min(questions.length - 1, prev + 1))
                  }
                >
                  Next Question
                </Button>
              </div>
            </div>
          </div>

          {/* Sidebar / Question Palette Simulator */}
          <div className="space-y-4">
            <Card>
              <CardHeader className="p-4">
                <CardTitle className="text-xs font-mono uppercase tracking-wider text-slate-700">
                  Question Palette ({answeredCount}/{questions.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="grid grid-cols-5 gap-1.5 pt-2">
                  {questions.map((tq, idx) => {
                    const isAnswered = Boolean(selectedAnswers[tq.id]);
                    const isCurrent = idx === currentQuestionIndex;

                    return (
                      <button
                        key={tq.id}
                        type="button"
                        onClick={() => setCurrentQuestionIndex(idx)}
                        className={`h-8 rounded text-xs font-mono font-medium transition-colors ${
                          isCurrent
                            ? "bg-slate-900 text-white ring-2 ring-slate-900 ring-offset-1"
                            : isAnswered
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200"
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-[11px] font-mono text-slate-600">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-xs bg-emerald-600 inline-block" />
                    <span>Attempted ({answeredCount})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-xs bg-slate-100 border border-slate-300 inline-block" />
                    <span>Unattempted ({questions.length - answeredCount})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-xs bg-slate-900 inline-block" />
                    <span>Current Question</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {test.instructions && (
              <Card>
                <CardHeader className="p-4">
                  <CardTitle className="text-xs font-mono uppercase tracking-wider text-slate-700">
                    Candidate Instructions
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0 text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                  {test.instructions}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
