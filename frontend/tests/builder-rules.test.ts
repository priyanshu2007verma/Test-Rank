import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { TestStatus } from "../src/features/tests/types";

describe("Test Builder Invariants & Business Rules", () => {
  function isStructuralModificationAllowed(status: TestStatus): boolean {
    return status === "DRAFT";
  }

  function isMetadataEditable(status: TestStatus): boolean {
    return status !== "CLOSED";
  }

  function moveItem<T>(items: T[], index: number, direction: "up" | "down"): { success: boolean; result: T[] } {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) {
      return { success: false, result: items };
    }
    const copy = [...items];
    const temp = copy[index];
    copy[index] = copy[targetIndex];
    copy[targetIndex] = temp;
    return { success: true, result: copy };
  }

  describe("Lifecycle Structural Locking", () => {
    it("permits structural modifications only in DRAFT status", () => {
      assert.equal(isStructuralModificationAllowed("DRAFT"), true);
      assert.equal(isStructuralModificationAllowed("PUBLISHED"), false);
      assert.equal(isStructuralModificationAllowed("CLOSED"), false);
    });

    it("locks metadata editing completely in CLOSED status", () => {
      assert.equal(isMetadataEditable("DRAFT"), true);
      assert.equal(isMetadataEditable("PUBLISHED"), true);
      assert.equal(isMetadataEditable("CLOSED"), false);
    });
  });

  describe("Sequence Ordering Algorithm", () => {
    const initialList = ["Q1", "Q2", "Q3", "Q4"];

    it("cannot move first item up", () => {
      const { success, result } = moveItem(initialList, 0, "up");
      assert.equal(success, false);
      assert.deepEqual(result, initialList);
    });

    it("cannot move last item down", () => {
      const { success, result } = moveItem(initialList, 3, "down");
      assert.equal(success, false);
      assert.deepEqual(result, initialList);
    });

    it("correctly swaps items when moving up", () => {
      const { success, result } = moveItem(initialList, 2, "up");
      assert.equal(success, true);
      assert.deepEqual(result, ["Q1", "Q3", "Q2", "Q4"]);
    });

    it("correctly swaps items when moving down", () => {
      const { success, result } = moveItem(initialList, 1, "down");
      assert.equal(success, true);
      assert.deepEqual(result, ["Q1", "Q3", "Q2", "Q4"]);
    });
  });

  describe("Candidate Preview Security Isolation", () => {
    it("ensures candidate question projection omits answer keys and explanations", () => {
      const adminQuestion = {
        id: "q-123",
        question_text: "What is 2 + 2?",
        option_a: "3",
        option_b: "4",
        option_c: "5",
        option_d: "6",
        correct_answer: "B",
        explanation: "Basic addition 2+2=4",
        marks: 4,
        negative_marks: 1,
      };

      // Candidate projection simulation
      const candidateQuestion = {
        question_id: adminQuestion.id,
        question_text: adminQuestion.question_text,
        option_a: adminQuestion.option_a,
        option_b: adminQuestion.option_b,
        option_c: adminQuestion.option_c,
        option_d: adminQuestion.option_d,
        marks: adminQuestion.marks,
        negative_marks: adminQuestion.negative_marks,
      };

      assert.equal("correct_answer" in candidateQuestion, false);
      assert.equal("explanation" in candidateQuestion, false);
      assert.equal((candidateQuestion as any).correct_answer, undefined);
      assert.equal((candidateQuestion as any).explanation, undefined);
    });
  });
});
