"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { LockIcon } from "@/components/ui/icons";
import { closeTest } from "../tests-service";
import type { TestAdmin } from "../types";
import { normalizeError } from "@/lib/error-utils";

interface CloseTestModalProps {
  test: TestAdmin | null;
  isOpen: boolean;
  onClose: () => void;
  onClosed: (updatedTestId: string) => void;
}

export function CloseTestModal({ test, isOpen, onClose, onClosed }: CloseTestModalProps) {
  const [isClosing, setIsClosing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);

  if (!test) return null;

  const handleCloseTest = async () => {
    if (isClosing) return;

    setIsClosing(true);
    setErrorMsg(null);
    setServerErrors([]);

    try {
      await closeTest(test.id);
      onClosed(test.id);
      onClose();
    } catch (err: unknown) {
      const normalized = normalizeError(err, "Failed to close test.");
      setErrorMsg(normalized.message);
      setServerErrors(normalized.errors);
    } finally {
      setIsClosing(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Close Assessment"
      description={`Assessment: "${test.title}"`}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isClosing}>
            Cancel
          </Button>
          <Button variant="destructive" size="sm" onClick={handleCloseTest} isLoading={isClosing}>
            <LockIcon size={14} />
            Close Assessment Now
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {errorMsg && (
          <Alert variant="error" title="Close Failed">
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

        <Alert variant="warning" title="Authoritative Lifecycle Change">
          Closing this assessment immediately prevents candidates from starting new attempts. Any
          attempts currently in progress will still be permitted to conclude within their allotted
          server timer duration.
        </Alert>

        <p className="text-sm text-slate-600">
          Are you sure you want to transition <strong>{test.title}</strong> to{" "}
          <strong className="text-slate-900 font-mono">CLOSED</strong> status? Once closed, this
          action is final and the test becomes completely read-only.
        </p>
      </div>
    </Modal>
  );
}
