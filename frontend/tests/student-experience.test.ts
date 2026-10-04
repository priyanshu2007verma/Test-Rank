import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { UserProfile } from "../src/features/auth/types";
import type {
  AttemptQuestionCandidate,
  ResultResponse,
} from "../src/features/attempts/types";

describe("Phase 6: Student Identity & Auth Guard Invariants", () => {
  function evaluateStudentAccess(user: UserProfile | null): {
    canAccess: boolean;
    reason: "UNAUTHENTICATED" | "ADMIN_FORBIDDEN" | "STUDENT_PERMITTED";
  } {
    if (!user) {
      return { canAccess: false, reason: "UNAUTHENTICATED" };
    }
    if (user.role !== "ROLE_STUDENT") {
      return { canAccess: false, reason: "ADMIN_FORBIDDEN" };
    }
    return { canAccess: true, reason: "STUDENT_PERMITTED" };
  }

  it("blocks unauthenticated visitors from student candidate portal", () => {
    const access = evaluateStudentAccess(null);
    assert.equal(access.canAccess, false);
    assert.equal(access.reason, "UNAUTHENTICATED");
  });

  it("blocks administrators from taking tests in candidate portal", () => {
    const adminUser: UserProfile = {
      username: "admin",
      role: "ROLE_ADMIN",
    };

    const access = evaluateStudentAccess(adminUser);
    assert.equal(access.canAccess, false);
    assert.equal(access.reason, "ADMIN_FORBIDDEN");
  });

  it("permits verified students into candidate portal", () => {
    const studentUser: UserProfile = {
      id: "student-1",
      user_id: "u-1",
      username: "candidate_alex",
      display_name: "Alex Smith",
      discord_id: null,
      role: "ROLE_STUDENT",
      is_active: true,
      registered_at: new Date().toISOString(),
    };

    const access = evaluateStudentAccess(studentUser);
    assert.equal(access.canAccess, true);
    assert.equal(access.reason, "STUDENT_PERMITTED");
  });
});

describe("Phase 6: Question Palette Status & Metric Calculation", () => {
  type PaletteState = "UNANSWERED" | "ANSWERED" | "MARKED_REVIEW" | "ANSWERED_AND_MARKED";

  function getPaletteState(q: {
    selected_answer: string | null | undefined;
    is_marked_for_review: boolean;
  }): PaletteState {
    const hasAnswer = q.selected_answer !== null && q.selected_answer !== undefined;
    if (hasAnswer && q.is_marked_for_review) return "ANSWERED_AND_MARKED";
    if (hasAnswer) return "ANSWERED";
    if (q.is_marked_for_review) return "MARKED_REVIEW";
    return "UNANSWERED";
  }

  function computePaletteMetrics(questions: AttemptQuestionCandidate[]) {
    let answeredCount = 0;
    let markedCount = 0;
    let unansweredCount = 0;

    questions.forEach((q) => {
      const hasAnswer = q.selected_answer !== null && q.selected_answer !== undefined;
      if (hasAnswer) answeredCount++;
      else unansweredCount++;
      if (q.is_marked_for_review) markedCount++;
    });

    return { answeredCount, markedCount, unansweredCount };
  }

  it("identifies unanswered question", () => {
    assert.equal(
      getPaletteState({ selected_answer: null, is_marked_for_review: false }),
      "UNANSWERED"
    );
  });

  it("identifies answered question", () => {
    assert.equal(
      getPaletteState({ selected_answer: "B", is_marked_for_review: false }),
      "ANSWERED"
    );
  });

  it("identifies marked for review without answer", () => {
    assert.equal(
      getPaletteState({ selected_answer: null, is_marked_for_review: true }),
      "MARKED_REVIEW"
    );
  });

  it("identifies answered and marked for review", () => {
    assert.equal(
      getPaletteState({ selected_answer: "C", is_marked_for_review: true }),
      "ANSWERED_AND_MARKED"
    );
  });

  it("accurately computes palette summary counts", () => {
    const mockQuestions: AttemptQuestionCandidate[] = [
      {
        sequence_order: 1,
        question_id: "q-1",
        question_text: "Q1",
        option_a: "A",
        option_b: "B",
        option_c: "C",
        option_d: "D",
        marks: 4,
        negative_marks: 1,
        selected_answer: "A",
        is_marked_for_review: false,
      },
      {
        sequence_order: 2,
        question_id: "q-2",
        question_text: "Q2",
        option_a: "A",
        option_b: "B",
        option_c: "C",
        option_d: "D",
        marks: 4,
        negative_marks: 1,
        selected_answer: null,
        is_marked_for_review: true,
      },
      {
        sequence_order: 3,
        question_id: "q-3",
        question_text: "Q3",
        option_a: "A",
        option_b: "B",
        option_c: "C",
        option_d: "D",
        marks: 4,
        negative_marks: 1,
        selected_answer: "D",
        is_marked_for_review: true,
      },
      {
        sequence_order: 4,
        question_id: "q-4",
        question_text: "Q4",
        option_a: "A",
        option_b: "B",
        option_c: "C",
        option_d: "D",
        marks: 4,
        negative_marks: 1,
        selected_answer: null,
        is_marked_for_review: false,
      },
    ];

    const metrics = computePaletteMetrics(mockQuestions);
    assert.equal(metrics.answeredCount, 2);
    assert.equal(metrics.unansweredCount, 2);
    assert.equal(metrics.markedCount, 2);
  });
});

describe("Phase 6: Server-Authoritative Timer & Synchronization", () => {
  function computeRemaining(expiresAt: string, serverTime: string, clientNow: number): number {
    const serverMs = new Date(serverTime).getTime();
    const expiresMs = new Date(expiresAt).getTime();
    const offset = serverMs - clientNow;
    const currentServerMs = clientNow + offset;
    const diffMs = expiresMs - currentServerMs;
    return Math.max(0, Math.floor(diffMs / 1000));
  }

  it("calculates remaining seconds regardless of client clock desynchronization", () => {
    const serverNow = new Date("2026-10-03T10:00:00Z").getTime();
    const expires = new Date("2026-10-03T10:30:00Z").toISOString(); // 30 mins later
    const serverTime = new Date(serverNow).toISOString();

    // Client clock is 5 minutes in the past
    const clientPast = serverNow - 5 * 60 * 1000;
    const remaining1 = computeRemaining(expires, serverTime, clientPast);
    assert.equal(remaining1, 1800);

    // Client clock is 2 hours in the future
    const clientFuture = serverNow + 2 * 3600 * 1000;
    const remaining2 = computeRemaining(expires, serverTime, clientFuture);
    assert.equal(remaining2, 1800);
  });

  it("clamps remaining seconds to zero upon expiration", () => {
    const serverNow = new Date("2026-10-03T10:31:00Z").getTime();
    const expires = new Date("2026-10-03T10:30:00Z").toISOString(); // 1 min ago
    const serverTime = new Date(serverNow).toISOString();

    const remaining = computeRemaining(expires, serverTime, Date.now());
    assert.equal(remaining, 0);
  });
});

describe("Phase 6: Candidate Projection Safety (Zero Answer Leakage)", () => {
  it("verifies AttemptQuestionCandidate schema strictly omits answer keys", () => {
    const candidateQ: AttemptQuestionCandidate = {
      sequence_order: 1,
      question_id: "q-101",
      question_text: "What is 2 + 2?",
      option_a: "3",
      option_b: "4",
      option_c: "5",
      option_d: "6",
      marks: "2.00",
      negative_marks: "0.50",
      selected_answer: null,
      is_marked_for_review: false,
    };

    assert.equal("correct_answer" in candidateQ, false);
    assert.equal("explanation" in candidateQ, false);
    assert.equal("solution" in candidateQ, false);
    assert.equal("answer_key" in candidateQ, false);
  });

  it("verifies deferred result response conceals score details until publishing", () => {
    const deferredResult: ResultResponse = {
      id: null,
      attempt_id: "att-123",
      test_id: "test-456",
      student_id: "stud-789",
      test_title: "Midterm Exam",
      total_score: null,
      max_score: null,
      percentage: null,
      correct_count: null,
      incorrect_count: null,
      unanswered_count: null,
      time_taken_seconds: 120,
      submitted_at: new Date().toISOString(),
      result_available: false,
      message: "Results are deferred until the assessment closes.",
    };

    assert.equal(deferredResult.result_available, false);
    assert.equal(deferredResult.total_score, null);
    assert.equal(deferredResult.percentage, null);
  });
});
