"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { updateTest } from "../../tests-service";
import type { TestAdmin, TestDifficulty } from "../../types";
import { validateTestBasicInfo } from "../../test-validation";
import { normalizeError } from "@/lib/error-utils";

interface BasicInfoStepProps {
  test: TestAdmin;
  onTestUpdated: (updated: TestAdmin) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export function BasicInfoStep({ test, onTestUpdated, onDirtyChange }: BasicInfoStepProps) {
  const isClosed = test.status === "CLOSED";

  const [title, setTitle] = useState(test.title || "");
  const [subject, setSubject] = useState(test.subject || "");
  const [topicsStr, setTopicsStr] = useState(test.topics ? test.topics.join(", ") : "");
  const [difficulty, setDifficulty] = useState<TestDifficulty>(test.difficulty || "MEDIUM");
  const [description, setDescription] = useState(test.description || "");
  const [instructions, setInstructions] = useState(test.instructions || "");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Sync state if external test updates
  useEffect(() => {
    setTitle(test.title || "");
    setSubject(test.subject || "");
    setTopicsStr(test.topics ? test.topics.join(", ") : "");
    setDifficulty(test.difficulty || "MEDIUM");
    setDescription(test.description || "");
    setInstructions(test.instructions || "");
    setFieldErrors({});
  }, [test]);

  // Compute dirty state
  const isDirty =
    title !== (test.title || "") ||
    subject !== (test.subject || "") ||
    topicsStr !== (test.topics ? test.topics.join(", ") : "") ||
    difficulty !== (test.difficulty || "MEDIUM") ||
    description !== (test.description || "") ||
    instructions !== (test.instructions || "");

  useEffect(() => {
    if (onDirtyChange) {
      onDirtyChange(isDirty);
    }
  }, [isDirty, onDirtyChange]);

  const handleReset = () => {
    setTitle(test.title || "");
    setSubject(test.subject || "");
    setTopicsStr(test.topics ? test.topics.join(", ") : "");
    setDifficulty(test.difficulty || "MEDIUM");
    setDescription(test.description || "");
    setInstructions(test.instructions || "");
    setFieldErrors({});
    setErrorMsg(null);
    setServerErrors([]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setServerErrors([]);
    setSuccessMsg(null);

    // Validate
    const validation = validateTestBasicInfo({
      title,
      subject,
      description,
      instructions,
    });

    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      setErrorMsg("Please fix the validation errors before saving.");
      return;
    }

    setFieldErrors({});
    setIsSaving(true);

    const topicsArray = topicsStr
      .split(",")
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    try {
      const updated = await updateTest(test.id, {
        title: title.trim(),
        subject: subject.trim(),
        topics: topicsArray,
        difficulty,
        description: description.trim() || null,
        instructions: instructions.trim() || null,
      });
      onTestUpdated(updated);
      setSuccessMsg("Basic information successfully saved.");
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to update test details.");
      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {test.status === "PUBLISHED" && (
        <Alert variant="info" title="Published Assessment Notice">
          This test is live. You may update informational fields such as instructions, description,
          or topics. Structural changes (questions and scoring) are locked.
        </Alert>
      )}

      {isClosed && (
        <Alert variant="warning" title="Closed Assessment Notice">
          This test is closed and read-only.
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Basic Information</CardTitle>
                <CardDescription>
                  Define the fundamental identity, subject, and instructions for candidates.
                </CardDescription>
              </div>
              {isDirty && !isClosed && (
                <span className="text-[11px] font-mono font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  • Unsaved edits
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            {errorMsg && (
              <Alert variant="error" title="Save Error">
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
            {successMsg && (
              <Alert variant="success" title="Success">
                {successMsg}
              </Alert>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <Input
                  label="Assessment Title"
                  required
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (fieldErrors.title) {
                      setFieldErrors((prev) => {
                        const copy = { ...prev };
                        delete copy.title;
                        return copy;
                      });
                    }
                  }}
                  error={fieldErrors.title}
                  placeholder="e.g. Algorithms & Data Structures Mock Test 1"
                  disabled={isClosed || isSaving}
                />
              </div>

              <Input
                label="Subject"
                required
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  if (fieldErrors.subject) {
                    setFieldErrors((prev) => {
                      const copy = { ...prev };
                      delete copy.subject;
                      return copy;
                    });
                  }
                }}
                error={fieldErrors.subject}
                placeholder="e.g. Computer Science"
                disabled={isClosed || isSaving}
              />

              <Select
                label="Difficulty Level"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as TestDifficulty)}
                disabled={isClosed || isSaving}
              >
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
                <option value="MIXED">Mixed (Balanced Multi-Difficulty)</option>
              </Select>

              <div className="md:col-span-2">
                <Input
                  label="Topics (comma-separated)"
                  value={topicsStr}
                  onChange={(e) => setTopicsStr(e.target.value)}
                  placeholder="e.g. Graphs, Dynamic Programming, Trees"
                  helperText="Enter topics separated by commas to help categorize questions."
                  disabled={isClosed || isSaving}
                />
              </div>

              <div className="md:col-span-2">
                <Textarea
                  label="Description (Summary for Catalog)"
                  rows={3}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (fieldErrors.description) {
                      setFieldErrors((prev) => {
                        const copy = { ...prev };
                        delete copy.description;
                        return copy;
                      });
                    }
                  }}
                  error={fieldErrors.description}
                  placeholder="A brief overview of what this assessment evaluates..."
                  disabled={isClosed || isSaving}
                />
              </div>

              <div className="md:col-span-2">
                <Textarea
                  label="Candidate Instructions"
                  rows={4}
                  value={instructions}
                  onChange={(e) => {
                    setInstructions(e.target.value);
                    if (fieldErrors.instructions) {
                      setFieldErrors((prev) => {
                        const copy = { ...prev };
                        delete copy.instructions;
                        return copy;
                      });
                    }
                  }}
                  error={fieldErrors.instructions}
                  placeholder="Special guidelines, calculator policy, negative marking details shown to candidates before starting..."
                  disabled={isClosed || isSaving}
                />
              </div>
            </div>

            {!isClosed && (
              <div className="flex items-center justify-end gap-3 pt-2">
                {isDirty && (
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={handleReset}
                    disabled={isSaving}
                  >
                    Discard Edits
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={isSaving}
                  disabled={!isDirty}
                >
                  Save Basic Info
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
