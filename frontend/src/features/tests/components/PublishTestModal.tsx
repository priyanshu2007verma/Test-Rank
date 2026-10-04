"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { CheckCircleIcon } from "@/components/ui/icons";
import { publishTest } from "../tests-service";
import type { TestAdmin, TestPublishResponse } from "../types";
import { normalizeError } from "@/lib/error-utils";

interface PublishTestModalProps {
  test: TestAdmin | null;
  isOpen: boolean;
  onClose: () => void;
  onPublished: (resp: TestPublishResponse) => void;
}

export function PublishTestModal({ test, isOpen, onClose, onPublished }: PublishTestModalProps) {
  const [isPublishing, setIsPublishing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);

  if (!test) return null;

  const handlePublish = async () => {
    if (isPublishing) return;

    setIsPublishing(true);
    setErrorMessage(null);
    setErrorDetails([]);

    try {
      const resp = await publishTest(test.id);
      onPublished(resp);
      onClose();
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Validation failed during publishing.");
      setErrorMessage(normalized.message);
      setErrorDetails(normalized.errors);
    } finally {
      setIsPublishing(false);
    }
  };

  const questionCount = Number(test.question_count || test.questions?.length || 0);
  const maxMarks = Number(test.max_marks || 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Publish Assessment"
      description={`Assessment: "${test.title}"`}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isPublishing}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handlePublish} isLoading={isPublishing}>
            <CheckCircleIcon size={14} />
            Confirm & Publish Test
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {errorMessage && (
          <Alert variant="error" title="Publishing Blocked">
            <p className="font-medium">{errorMessage}</p>
            {errorDetails.length > 0 && (
              <ul className="list-disc pl-5 mt-2 space-y-1 text-xs">
                {errorDetails.map((detail, idx) => (
                  <li key={idx}>{detail}</li>
                ))}
              </ul>
            )}
          </Alert>
        )}

        <div className="bg-slate-50 border border-slate-200 rounded p-3 space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 font-mono">
            Pre-flight Assessment Summary
          </h4>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-slate-500">Attached Questions:</span>{" "}
              <strong className={questionCount === 0 ? "text-red-600 font-bold" : "text-slate-900"}>
                {questionCount} {questionCount === 0 && "(At least 1 required)"}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">Calculated Marks:</span>{" "}
              <strong className={maxMarks === 0 ? "text-red-600 font-bold" : "text-slate-900"}>
                {maxMarks} pts {maxMarks === 0 && "(Must be > 0)"}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">Duration:</span>{" "}
              <strong className="text-slate-900">{test.duration_minutes} minutes</strong>
            </div>
            <div>
              <span className="text-slate-500">Negative Marking:</span>{" "}
              <strong className="text-slate-900">
                {test.negative_marking ? `Yes (-${test.default_negative_marks})` : "Disabled"}
              </strong>
            </div>
            <div className="col-span-2">
              <span className="text-slate-500">Scheduling Window:</span>{" "}
              <strong className="text-slate-900">
                {test.start_time && test.end_time
                  ? `${new Date(test.start_time).toLocaleString()} → ${new Date(test.end_time).toLocaleString()}`
                  : "Always Available (No Time Window)"}
              </strong>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          <strong>Important Note:</strong> Once published, candidate tests become active according
          to the schedule. To maintain test integrity, <em>structural modifications</em> (adding,
          removing, reordering questions, or altering mark allocations) will be locked on the
          server.
        </p>
      </div>
    </Modal>
  );
}
