"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { ArrowLeftIcon } from "@/components/ui/icons";
import { createTest } from "@/features/tests/tests-service";
import type { TestDifficulty } from "@/features/tests/types";
import { validateTestBasicInfo } from "@/features/tests/test-validation";
import { normalizeError } from "@/lib/error-utils";

export default function CreateTestPage() {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [topicsStr, setTopicsStr] = useState("");
  const [difficulty, setDifficulty] = useState<TestDifficulty>("MEDIUM");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    setErrorMsg(null);
    setServerErrors([]);

    const validation = validateTestBasicInfo({
      title,
      subject,
      durationMinutes,
      description,
      instructions,
    });

    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      setErrorMsg("Please fix validation errors before creating assessment.");
      return;
    }

    setFieldErrors({});
    setIsLoading(true);

    const duration = parseInt(durationMinutes, 10);
    const topicsArray = topicsStr
      .split(",")
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    try {
      const created = await createTest({
        title: title.trim(),
        subject: subject.trim(),
        topics: topicsArray,
        difficulty,
        duration_minutes: duration,
        description: description.trim() || null,
        instructions: instructions.trim() || null,
      });

      // Redirect immediately into the builder for the new test draft
      router.push(`/admin/tests/${created.id}/edit`);
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to create assessment draft.");
      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Breadcrumb and Header */}
      <div className="space-y-1">
        <Link
          href="/admin/tests"
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 transition-colors font-mono"
        >
          <ArrowLeftIcon size={12} /> Back to Tests Catalog
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Create New Assessment</h1>
        <p className="text-xs text-slate-500">
          Initialize a test draft. You can attach questions, configure scoring policies, and
          schedule availability in the multi-step builder.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle>Initial Assessment Information</CardTitle>
            <CardDescription>
              Provide the core metadata to instantiate the test draft.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {errorMsg && (
              <Alert variant="error" title="Submission Error">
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

            <Input
              label="Assessment Title"
              required
              placeholder="e.g. Data Structures & Algorithms Midterm"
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
              disabled={isLoading}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Subject"
                required
                placeholder="e.g. Computer Science"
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
                disabled={isLoading}
              />

              <Select
                label="Difficulty Level"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as TestDifficulty)}
                disabled={isLoading}
              >
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
                <option value="MIXED">Mixed</option>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Duration (in minutes)"
                type="number"
                min="1"
                max="1440"
                required
                placeholder="60"
                value={durationMinutes}
                onChange={(e) => {
                  setDurationMinutes(e.target.value);
                  if (fieldErrors.durationMinutes) {
                    setFieldErrors((prev) => {
                      const copy = { ...prev };
                      delete copy.durationMinutes;
                      return copy;
                    });
                  }
                }}
                error={fieldErrors.durationMinutes}
                helperText="Server-authoritative timer allocation per attempt."
                disabled={isLoading}
              />

              <Input
                label="Topics (comma-separated)"
                placeholder="e.g. Binary Trees, Sorting, Recursion"
                value={topicsStr}
                onChange={(e) => setTopicsStr(e.target.value)}
                helperText="Optional topic tags for categorization."
                disabled={isLoading}
              />
            </div>

            <Textarea
              label="Description (Summary)"
              rows={3}
              placeholder="A brief summary of what this assessment evaluates..."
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
              disabled={isLoading}
            />

            <Textarea
              label="Candidate Instructions"
              rows={4}
              placeholder="Guidelines, calculator policy, negative marking details shown to candidates before starting..."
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
              disabled={isLoading}
            />

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <Link href="/admin/tests">
                <Button variant="outline" size="md" disabled={isLoading}>
                  Cancel
                </Button>
              </Link>
              <Button type="submit" variant="primary" size="md" isLoading={isLoading}>
                Create Draft & Open Builder
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
