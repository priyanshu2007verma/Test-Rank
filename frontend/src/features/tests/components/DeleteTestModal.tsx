"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { TrashIcon } from "@/components/ui/icons";
import { deleteTest } from "../tests-service";
import type { TestAdmin } from "../types";
import { normalizeError } from "@/lib/error-utils";

interface DeleteTestModalProps {
  test: TestAdmin | null;
  isOpen: boolean;
  onClose: () => void;
  onDeleted: (testId: string) => void;
}

export function DeleteTestModal({ test, isOpen, onClose, onDeleted }: DeleteTestModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [permanent, setPermanent] = useState(true);

  if (!test) return null;

  const isDraft = test.status === "DRAFT";

  const handleDelete = async () => {
    if (isDeleting) return;

    setIsDeleting(true);
    setErrorMsg(null);
    setServerErrors([]);

    try {
      await deleteTest(test.id, isDraft ? permanent : false);
      onDeleted(test.id);
      onClose();
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to delete test.");
      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isDraft ? "Delete Test Draft" : "Archive Test"}
      description={`Assessment: "${test.title}"`}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isDeleting}>
            Cancel
          </Button>
          <Button variant="destructive" size="sm" onClick={handleDelete} isLoading={isDeleting}>
            <TrashIcon size={14} />
            {isDraft && permanent ? "Permanently Delete" : "Archive Test"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {errorMsg && (
          <Alert variant="error" title="Delete Failed">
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

        <p className="text-sm text-slate-600">
          {isDraft
            ? "Are you sure you want to delete this draft test? This action will remove the test and detached question associations."
            : "This test is either published or closed. It will be soft-archived rather than hard deleted so historical attempt records remain intact."}
        </p>

        {isDraft && (
          <label className="flex items-center gap-2 cursor-pointer pt-2">
            <input
              type="checkbox"
              checked={permanent}
              onChange={(e) => setPermanent(e.target.checked)}
              disabled={isDeleting}
              className="rounded border-slate-300 text-red-600 focus:ring-red-500"
            />
            <span className="text-xs text-slate-700 font-medium">
              Permanent hard delete (purges draft from database)
            </span>
          </label>
        )}
      </div>
    </Modal>
  );
}
