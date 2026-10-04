"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import {
  LayersIcon,
  PlusIcon,
  Trash2Icon,
  CheckCircleIcon,
  AlertTriangleIcon,
  RefreshCwIcon,
} from "@/components/ui/icons";
import { listTestPools, createTestPool, deleteTestPool, validateTestPools } from "./pools-service";
import type { PoolResponse, PoolValidationResponse } from "./pools-types";

interface QuestionPoolsManagerProps {
  testId: string;
  isDraft: boolean;
  onPoolsChanged?: () => void;
}

export function QuestionPoolsManager({
  testId,
  isDraft,
  onPoolsChanged,
}: QuestionPoolsManagerProps) {
  const [pools, setPools] = useState<PoolResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [validation, setValidation] = useState<PoolValidationResponse | null>(null);
  const [validating, setValidating] = useState(false);

  // Create Pool Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formName, setFormName] = useState("");
  const [formSubject, setFormSubject] = useState("");
  const [formTopic, setFormTopic] = useState("");
  const [formDifficulty, setFormDifficulty] = useState("ALL");
  const [formTags, setFormTags] = useState("");
  const [formSelectCount, setFormSelectCount] = useState("5");
  const [formMarks, setFormMarks] = useState("4.00");
  const [formNegativeMarks, setFormNegativeMarks] = useState("1.00");

  const loadPools = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await listTestPools(testId);
      setPools(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load question pools.");
    } finally {
      setLoading(false);
    }
  }, [testId]);

  useEffect(() => {
    loadPools();
  }, [loadPools]);

  const handleValidate = async () => {
    try {
      setValidating(true);
      const rep = await validateTestPools(testId);
      setValidation(rep);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Validation request failed.");
    } finally {
      setValidating(false);
    }
  };

  const handleCreatePool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formSubject.trim()) {
      setError("Name and Subject are required.");
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      await createTestPool(testId, {
        name: formName.trim(),
        subject: formSubject.trim(),
        topic: formTopic.trim() || undefined,
        difficulty: formDifficulty !== "ALL" ? formDifficulty : undefined,
        tags: formTags.trim() || undefined,
        select_count: parseInt(formSelectCount, 10) || 1,
        marks_per_question: parseFloat(formMarks) || 4.0,
        negative_marks_per_question: parseFloat(formNegativeMarks) || 1.0,
      });

      setIsModalOpen(false);
      setFormName("");
      setFormTopic("");
      setFormTags("");
      await loadPools();
      setValidation(null);
      onPoolsChanged?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create question pool.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePool = async (poolId: string) => {
    if (!confirm("Are you sure you want to delete this question pool?")) return;
    try {
      await deleteTestPool(testId, poolId);
      await loadPools();
      setValidation(null);
      onPoolsChanged?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to delete question pool.");
    }
  };

  const totalPoolQuestions = pools.reduce((acc, p) => acc + p.select_count, 0);

  return (
    <Card className="border border-slate-200 shadow-xs">
      <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded bg-indigo-50 text-indigo-700">
            <LayersIcon size={20} />
          </div>
          <div>
            <CardTitle className="text-base font-bold text-slate-900">
              Dynamic Question Pools
            </CardTitle>
            <p className="text-xs text-slate-500">
              Deliver deterministic, seed-based randomized questions selected per candidate.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {pools.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleValidate}
              disabled={validating}
              className="flex items-center gap-1.5"
            >
              <RefreshCwIcon size={14} className={validating ? "animate-spin" : ""} />
              <span>Validate Pools</span>
            </Button>
          )}

          {isDraft && (
            <Button
              size="sm"
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-1.5"
            >
              <PlusIcon size={14} />
              <span>Add Pool</span>
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-4 space-y-4">
        {error && (
          <Alert variant="error" className="text-xs">
            {error}
          </Alert>
        )}

        {validation && (
          <div
            className={`p-3.5 rounded border text-xs ${
              validation.is_valid
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-amber-50 border-amber-200 text-amber-900"
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {validation.is_valid ? (
                <>
                  <CheckCircleIcon size={16} className="text-emerald-600" />
                  <span>All Question Pools Valid</span>
                </>
              ) : (
                <>
                  <AlertTriangleIcon size={16} className="text-amber-600" />
                  <span>Pool Shortfall Warning</span>
                </>
              )}
            </div>
            <p className="mt-1 text-slate-600">
              {validation.is_valid
                ? `All ${validation.total_pools} pools have sufficient matching active questions in the Question Bank (${validation.total_select_count} questions will be generated per candidate).`
                : "One or more pools do not have enough eligible active questions in the Question Bank. Add questions or lower select count before publishing."}
            </p>
            {!validation.is_valid && (
              <ul className="mt-2 space-y-1 list-disc pl-5">
                {validation.pool_reports
                  .filter((p) => !p.is_sufficient)
                  .map((p) => (
                    <li key={p.pool_id} className="text-amber-950 font-medium">
                      Pool &quot;{p.pool_name}&quot;: requires {p.select_count} questions, only{" "}
                      {p.eligible_count} eligible (shortfall of {p.shortfall}).
                    </li>
                  ))}
              </ul>
            )}
          </div>
        )}

        {loading ? (
          <div className="text-center py-6 text-xs text-slate-400">Loading pools...</div>
        ) : pools.length === 0 ? (
          <div className="text-center py-8 bg-slate-50 border border-dashed border-slate-200 rounded-lg">
            <LayersIcon size={28} className="mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-medium text-slate-700">No Question Pools Configured</p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Configure question pools to sample questions dynamically based on subjects, topics,
              difficulty, and tags for each student.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 font-mono">
              <span>
                POOLS: {pools.length} | SELECTION TOTAL: {totalPoolQuestions} QUESTIONS
              </span>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden bg-white">
              {pools.map((pool) => {
                const isSufficient = pool.eligible_questions_count >= pool.select_count;
                return (
                  <div
                    key={pool.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-400">
                          #{pool.sequence_order}
                        </span>
                        <span className="font-semibold text-sm text-slate-900">{pool.name}</span>
                        <Badge variant="neutral" size="sm">
                          {pool.subject}
                        </Badge>
                        {pool.topic && (
                          <Badge variant="neutral" size="sm">
                            {pool.topic}
                          </Badge>
                        )}
                        {pool.difficulty && (
                          <Badge variant="neutral" size="sm">
                            {pool.difficulty}
                          </Badge>
                        )}
                        {pool.tags && (
                          <span className="text-[10px] font-mono text-slate-400">
                            tags: {pool.tags}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500">
                        <span>
                          Selects: <strong className="text-slate-800">{pool.select_count}</strong>
                        </span>
                        <span>
                          Eligible in Bank:{" "}
                          <strong className={isSufficient ? "text-emerald-700" : "text-amber-600"}>
                            {pool.eligible_questions_count}
                          </strong>
                        </span>
                        <span>
                          Marks: <strong>+{pool.marks_per_question}</strong> /{" "}
                          <strong>-{pool.negative_marks_per_question}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant={isSufficient ? "success" : "warning"} size="sm">
                        {isSufficient ? "READY" : "INSUFFICIENT"}
                      </Badge>
                      {isDraft && (
                        <button
                          type="button"
                          onClick={() => handleDeletePool(pool.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                          title="Delete Pool"
                          aria-label="Delete pool"
                        >
                          <Trash2Icon size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>

      {/* Add Pool Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create Dynamic Question Pool"
      >
        <form onSubmit={handleCreatePool} className="space-y-4 text-xs">
          <Input
            label="Pool Name"
            placeholder="e.g. Organic Chemistry Core"
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Subject"
              placeholder="e.g. Chemistry"
              value={formSubject}
              onChange={(e) => setFormSubject(e.target.value)}
              required
            />
            <Input
              label="Topic (Optional)"
              placeholder="e.g. Hydrocarbons"
              value={formTopic}
              onChange={(e) => setFormTopic(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Difficulty"
              value={formDifficulty}
              onChange={(e) => setFormDifficulty(e.target.value)}
              options={[
                { value: "ALL", label: "Any Difficulty" },
                { value: "EASY", label: "Easy" },
                { value: "MEDIUM", label: "Medium" },
                { value: "HARD", label: "Hard" },
              ]}
            />
            <Input
              label="Tags Filter (Optional)"
              placeholder="e.g. aliphatic, reagents"
              value={formTags}
              onChange={(e) => setFormTags(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Select Count"
              type="number"
              min={1}
              value={formSelectCount}
              onChange={(e) => setFormSelectCount(e.target.value)}
              required
            />
            <Input
              label="Positive Marks"
              type="number"
              step="0.5"
              value={formMarks}
              onChange={(e) => setFormMarks(e.target.value)}
              required
            />
            <Input
              label="Negative Marks"
              type="number"
              step="0.25"
              value={formNegativeMarks}
              onChange={(e) => setFormNegativeMarks(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="outline" type="button" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving..." : "Create Pool"}
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
