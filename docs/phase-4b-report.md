# TESTRANK V2 — PHASE 4B COMPLETION REPORT
## ATTEMPT LIFECYCLE & ASSESSMENT DELIVERY ENGINE

**Date:** 2026-10-03  
**Status:** COMPLETE  
**Phase:** 4B — Attempt Lifecycle & Assessment Delivery Engine  
**Workspace:** `C:\Users\ADMIN\.gemini\antigravity\scratch\TestRank-V2`  
**Test Suite:** 137 tests passing (100% pass rate, 0 failures)  

---

### 1. Executive Summary

Phase 4B establishes the **server-authoritative assessment delivery and scoring engine** for TestRank V2. Building directly on the foundational domain entities from Phase 4A (`Test`, `TestQuestion`), Phase 4B implements the complete candidate test-taking lifecycle: initiating attempts with strict eligibility controls, calculating authoritative expiration deadlines, delivering zero-knowledge question payloads, recording and reviewing answers idempotently, enforcing deadline cutoffs with on-access auto-finalization, executing deterministic scoring calculations with negative marking and mark overrides, creating immutable `Result` scorecards, and governing result release policies (`IMMEDIATE` vs. `DEFERRED`).

Every requirement of Phase 4B has been implemented as greenfield code without importing, copying, or migrating any legacy TestRank V1 patterns. The entire backend test suite now comprises 137 passing tests (33 new Phase 4B tests + 104 existing Phase 1–4A tests) with 0 regressions, full static type checking, clean linting, and complete Next.js production compilation.

---

### 2. Greenfield Rule Compliance

TestRank V2 is an uncompromising greenfield platform:
- **Zero V1 Code Reused:** No database models, schema files, scoring routines, client components, or architecture snippets were imported or referenced from TestRank V1.
- **Pure Relational Design:** Schema entities (`attempts`, `attempt_answers`, `results`) were designed strictly in accordance with Phase 0 specifications (`docs/database-design.md`).
- **Modern Frameworks:** Built cleanly with SQLAlchemy 2.0 async Mapped columns, Pydantic V2 DTOs, Argon2id password security, Double-Submit CSRF cookie protection, and Next.js 15 App Router contracts.
- **Isolated Development:** No external Discord or legacy Kavyon systems were affected or integrated.

---

### 3. Existing Phase 0–4A Integrity

All previous deliverables remain completely intact and functional:
- **Phase 1 Foundation:** Application factory, correlation ID middleware, structured logging, error envelopes, and health check probes (`/api/v1/health`, `/api/v1/ready`) are fully operational.
- **Phase 2 & 2.1 Identity:** 3-admin credential configuration, student self-registration, Argon2id password hashing, HTTP-only cookie + Bearer JWT issuance, and Double-Submit CSRF token validation remain hardened and active.
- **Phase 3 Question Bank:** Administrative question authoring, validation, search, filtering, pagination, duplication, and soft-archiving operate with 100% test coverage.
- **Phase 4A Test Management:** Test drafts, question sequence mappings, mark overrides, publication validation engines, and scheduling windows operate without regressions.

---

### 4. Attempt Lifecycle Engine

The assessment lifecycle follows an authoritative, state-machine-driven lifecycle:

```mermaid
stateDiagram-v2
    [*] --> IN_PROGRESS: POST /api/v1/tests/{id}/attempts (Eligible & Active Window)
    IN_PROGRESS --> SUBMITTED: POST /api/v1/attempts/{id}/submit (Manual Submission)
    IN_PROGRESS --> AUTO_SUBMITTED: On-Access Expiry Check (now >= expires_at)
    SUBMITTED --> [*]: Immutable Result Created
    AUTO_SUBMITTED --> [*]: Immutable Result Created
```

1. **State Machine (`AttemptStatus`):**
   - `IN_PROGRESS`: Candidate is actively taking the assessment. Answers may be upserted, cleared, or flagged for review.
   - `SUBMITTED`: Candidate explicitly triggered final submission prior to the deadline. State becomes permanently immutable.
   - `AUTO_SUBMITTED`: Attempt deadline lapsed (`now >= expires_at`). Triggered on-access during any candidate API request; state and answers become permanently immutable.
2. **Attempt Eligibility Rules:**
   - **Publish Status:** The target assessment must have `status == 'PUBLISHED'`. Attempts on `DRAFT` or `CLOSED` tests are rejected with `400 Bad Request`.
   - **Time Window:** If `start_time` is configured, `now >= start_time` is enforced. If `end_time` is configured, `now < end_time` is enforced.
   - **Attempt Limits:** Total prior attempts by the student on the test must be strictly `< test.attempt_limit`. Excess attempts are rejected with `409 Conflict`.
   - **Ordinal Numbering:** Consecutive attempts by the same student receive strictly incrementing `attempt_number` ($1, 2, \dots$), protected by a unique database constraint `(student_id, test_id, attempt_number)`.

---

### 5. AttemptAnswer Domain

Candidate answer selections are managed through dedicated transactional operations:
- **Upsert Guarantee:** Saving an answer (`PUT /api/v1/attempts/{id}/answers/{q_id}`) performs an atomic `INSERT ... ON CONFLICT (attempt_id, question_id) DO UPDATE`. Candidates can change choices freely during active testing without accumulating duplicate rows.
- **Choice Validation:** Valid options are strictly `'A'`, `'B'`, `'C'`, `'D'`, or `NULL`. Any invalid character is rejected with `422 Unprocessable Entity`.
- **Question Membership Check:** The target question must belong to the active test's `test_questions` mapping. Submitting an answer for an alien question is rejected with `400 Bad Request`.
- **Clear Answer:** Candidates can deselect options (`DELETE /api/v1/attempts/{id}/answers/{q_id}`), reverting the question to an unanswered state.
- **Mark for Review:** Candidates can toggle review flags (`PATCH /api/v1/attempts/{id}/answers/{q_id}/review`) to bookmark questions for later examination.
- **Post-Submission Immutability:** Any answer mutation attempt on a `SUBMITTED` or `AUTO_SUBMITTED` attempt is immediately rejected with `409 Conflict`.

---

### 6. Immutable Result Domain

Upon submission or auto-finalization, the scoring engine produces an immutable `Result` snapshot:
- **One-to-One Integrity:** Enforced by unique constraint `uq_results_attempt_id` on `results(attempt_id)`.
- **Audit Traceability:** Back-references foreign keys `student_id`, `test_id`, and `attempt_id` with cascading deletion safeguards.
- **Persisted Metrics:**
  - `total_score`: Net calculated marks awarded (subject to `allow_negative_total` policy).
  - `max_score`: Total attainable marks for the test questions.
  - `percentage`: Total score as a percentage of max score, clamped between `0.00` and `100.00` to satisfy relational check constraint `chk_results_percentage`.
  - `correct_count`, `incorrect_count`, `unanswered_count`: Question categorization tallies satisfying `correct_count + incorrect_count + unanswered_count == total_questions`.
  - `time_taken_seconds`: Exact elapsed duration in seconds between attempt start and submission.
  - `score_breakdown`: Detailed JSONB dictionary recording per-question sequence order, selected answer, correct answer key, marks awarded, and effective weights.

---

### 7. Database Schema & Migration

All Phase 4B tables were deployed through reversible Alembic migration:
**Migration ID:** `9c2f581e7d0a_create_attempts_answers_and_results_tables.py`  
**Down Revision:** `4a7f29b01c3e` (Phase 4A Test Management)

#### Schema Table Summary

```
                      ┌──────────────────────┐
                      │        tests         │
                      └──────────┬───────────┘
                                 │ 1:N
                                 ▼
┌──────────────────┐  1:N   ┌──────────────────────┐
│     students     │───────▶│       attempts       │◀───┐
└──────────────────┘        └──────────┬───────────┘    │
                                       │                │
                        ┌──────────────┴──────────────┐ │ 1:1
                    1:N │                             │ │
                        ▼                             ▼ │
            ┌──────────────────────┐      ┌──────────────────────┐
            │   attempt_answers    │      │       results        │
            └──────────────────────┘      └──────────────────────┘
```

1. **`attempts` Table:**
   - Primary Key: `id` (UUID).
   - Foreign Keys: `student_id` $\to$ `students(id)` (CASCADE), `test_id` $\to$ `tests(id)` (CASCADE).
   - Check Constraints: `chk_attempts_status` (`IN_PROGRESS`, `SUBMITTED`, `AUTO_SUBMITTED`, `EXPIRED`, `VOIDED`), `chk_attempts_expiry` (`expires_at > started_at`), `chk_attempts_num` (`attempt_number > 0`).
   - Unique Constraint: `uq_attempts_student_test_num` on `(student_id, test_id, attempt_number)`.
   - Indexes: `idx_attempts_student_status`, `idx_attempts_test_status`, `idx_attempts_reaper` on `(status, expires_at) WHERE status = 'IN_PROGRESS'`.
2. **`attempt_answers` Table:**
   - Primary Key: `id` (UUID).
   - Foreign Keys: `attempt_id` $\to$ `attempts(id)` (CASCADE), `question_id` $\to$ `questions(id)` (RESTRICT).
   - Check Constraint: `chk_attempt_answers_choice` (`selected_answer IS NULL OR selected_answer IN ('A', 'B', 'C', 'D')`).
   - Unique Constraint: `uq_attempt_answers_att_q` on `(attempt_id, question_id)`.
   - Index: `idx_attempt_answers_att` on `(attempt_id)`.
3. **`results` Table:**
   - Primary Key: `id` (UUID).
   - Foreign Keys: `attempt_id` $\to$ `attempts(id)` (CASCADE), `student_id` $\to$ `students(id)` (CASCADE), `test_id` $\to$ `tests(id)` (CASCADE).
   - Check Constraints: `chk_results_counts` (`correct_count >= 0 AND incorrect_count >= 0 AND unanswered_count >= 0`), `chk_results_percentage` (`percentage >= 0.00 AND percentage <= 100.00`).
   - Unique Constraint: `uq_results_attempt_id` on `(attempt_id)`.
   - Indexes: `idx_results_score` on `(total_score)`, `idx_results_test_score` on `(test_id, total_score DESC)`.

---

### 8. Server-Authoritative Timer & Expiry Engine

1. **Authoritative Timestamp Assignment:**
   - The test start time is determined by server UTC: `started_at = datetime.now(UTC)`. Client-side timestamps are ignored.
   - Natural expiry is calculated: `natural_expiry = started_at + timedelta(minutes=test.duration_minutes)`.
   - Schedule window cutoff: If the assessment has a hard end deadline (`test.end_time`) and `test.end_time < natural_expiry`, the expiration deadline is capped at `test.end_time`.
   - Stored in database as `expires_at`.
2. **On-Access Auto-Finalization:**
   - Any API interaction (`GET /attempts/{id}`, `PUT /answers/{q_id}`, `DELETE /answers/{q_id}`, `PATCH /review`, `POST /submit`) triggers an authoritative expiry check.
   - If `datetime.now(UTC) >= attempt.expires_at`, the attempt is immediately and atomically auto-finalized:
     - `Attempt.status` transitions to `AUTO_SUBMITTED`.
     - `Attempt.submitted_at` is set to current server timestamp.
     - Deterministic scoring is executed over all currently recorded answers.
     - An immutable `Result` row is inserted.
     - An `ATTEMPT_AUTO_SUBMITTED` audit log event is recorded.
     - Subsequent answer mutations are rejected with `409 Conflict`.
3. **Zero-Drift Client Synchronization:**
   - Responses include `server_time`, `expires_at`, and `time_remaining_seconds`.
   - The client timer counts down based on server-provided delta, neutralizing client clock skew or tampering.

---

### 9. Deterministic Scoring Engine

The scoring engine (`ScoringService`) is implemented as an isolated, pure mathematical evaluator:
- **Pure Function Isolation:** Decoupled from HTTP frameworks, database sessions, and asynchronous I/O.
- **Configurable Marks & Penalties:**
  - Evaluates each question based on `effective_marks` and `effective_negative_marks` (honoring per-question mark overrides configured in `TestQuestion`).
  - Correct answer match: Awards `+effective_marks`.
  - Unanswered question: Awards `0.00` marks (not counted as incorrect).
  - Incorrect answer match:
    - If `test.negative_marking == True`: Deducts `effective_negative_marks`.
    - If `test.negative_marking == False`: Deducts `0.00` marks.
- **Clamping & Database Constraints:**
  - If `test.allow_negative_total == False` and net raw score $< 0$, total score is clamped to `0.00`.
  - If `test.allow_negative_total == True`, negative net scores are preserved.
  - Percentage is rounded to 2 decimal places using `ROUND_HALF_UP` and clamped to $[0.00, 100.00]$ to guarantee database check constraint compliance.
  - If `max_score == 0.00`, percentage evaluates cleanly to `0.00%` without raising `ZeroDivisionError`.

---

### 10. Assessment Delivery REST API

Mounted under `/api/v1` across three routers:

| Method | Path | Summary | Auth Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/tests/{test_id}/attempts` | Initiate new assessment attempt | `ROLE_STUDENT` |
| `GET` | `/api/v1/attempts/{id}` | Retrieve active candidate attempt state & questions | `ROLE_STUDENT` (Owner) / `ROLE_ADMIN` |
| `PUT` | `/api/v1/attempts/{id}/answers/{question_id}` | Record or update question choice | `ROLE_STUDENT` (Owner) |
| `DELETE` | `/api/v1/attempts/{id}/answers/{question_id}` | Clear question choice | `ROLE_STUDENT` (Owner) |
| `PATCH` | `/api/v1/attempts/{id}/answers/{question_id}/review` | Toggle review flag | `ROLE_STUDENT` (Owner) |
| `POST` | `/api/v1/attempts/{id}/submit` | Atomically finalize and score attempt | `ROLE_STUDENT` (Owner) |
| `GET` | `/api/v1/attempts/{id}/result` | Fetch attempt result scorecard | `ROLE_STUDENT` (Owner) / `ROLE_ADMIN` |
| `GET` | `/api/v1/results/{id}` | Fetch result record by Result UUID | `ROLE_STUDENT` (Owner) / `ROLE_ADMIN` |

---

### 11. Security, Authorization & Zero-Knowledge Architecture

1. **Zero-Knowledge Candidate Delivery:**
   - Active attempt endpoints (`POST /tests/{id}/attempts`, `GET /attempts/{id}`) serialize questions using `AttemptQuestionCandidateResponse`.
   - Fields `correct_answer`, `explanation`, `tags`, and internal admin flags are physically excluded from the Pydantic model.
   - Automated recursive security tests traverse candidate response JSON trees to assert that forbidden keys never leak.
2. **Strict IDOR Prevention & Student Ownership:**
   - Attempts are bound to the authenticated student's UUID (`Attempt.student_id == current_student.id`).
   - Cross-student attempt access, answer submission, or result queries are rejected with `403 Forbidden` / `404 Not Found`.
   - Administrators (`ROLE_ADMIN`) have read-only inspection access to attempts and results for supervisory audits.
3. **Result Disclosure Control (`result_visibility`):**
   - Assessments configured with `result_visibility = 'IMMEDIATE'` release scorecards instantly upon submission.
   - Assessments configured with `result_visibility = 'DEFERRED'` return `result_available = false` and suppress numerical scores while the test remains `PUBLISHED`.
   - When administrators transition the test to `CLOSED`, deferred scorecards are automatically released to candidates.
   - Administrators can view scores regardless of release status.

---

### 12. Audit Logging System

Every lifecycle transition and significant event generates an immutable structured record in the `audit_logs` table:
- `ATTEMPT_STARTED`: Emitted on attempt initiation with `test_id` and initial question count.
- `ATTEMPT_SUBMITTED`: Emitted on manual submission with `total_score` and `percentage`.
- `ATTEMPT_AUTO_SUBMITTED`: Emitted when an expired attempt is auto-finalized on-access.
- Audit records capture `actor_id` (student UUID), `actor_role` (`ROLE_STUDENT`), `target_type` (`ATTEMPT`), `ip_address`, and correlation `request_id`.

---

### 13. Frontend TypeScript Contracts & Service

Frontend assessment delivery contracts are established in `frontend/src/features/attempts/`:
- **`types.ts`:**
  - TypeScript types: `AttemptStatus`, `AttemptQuestionCandidate`, `AttemptDetail`, `AttemptStartResponse`, `AnswerSavePayload`, `AnswerReviewPayload`, `AnswerResponse`, `AttemptSubmitResponse`, `ResultResponse`.
  - Strict alignment with backend Pydantic DTOs.
- **`attempts-service.ts`:**
  - `startAttempt(testId: string)`
  - `getAttempt(attemptId: string)`
  - `saveAnswer(attemptId: string, questionId: string, payload: AnswerSavePayload)`
  - `clearAnswer(attemptId: string, questionId: string)`
  - `toggleReview(attemptId: string, questionId: string, payload: AnswerReviewPayload)`
  - `submitAttempt(attemptId: string)`
  - `getAttemptResult(attemptId: string)`
  - `getResultById(resultId: string)`
- **`index.ts`:** Re-exported through `frontend/src/features/index.ts`.
- **Build Verification:** Next.js production build (`npm run build`), ESLint (`npm run lint`), and Prettier (`npm run format:check`) pass with 0 errors.

---

### 14. Automated Test Matrix & Verification

A comprehensive automated test suite covers all Phase 4B domains:

1. **`test_attempts_creation.py` (9 tests):**
   - Anonymous requests rejected.
   - Student can start attempt on published test.
   - Cannot start attempt on draft or closed test.
   - Scheduling windows enforced (future and expired tests rejected).
   - Single attempt limit enforced (`409 Conflict` on re-attempt).
   - Multiple attempt limits permitted up to allowed count.
   - Server-authoritative timer derivation verified against test duration and end deadline.
2. **`test_attempts_answers.py` (6 tests):**
   - Save valid option ('A'–'D').
   - Reject invalid option ('E', '1', etc.).
   - Reject question not attached to test.
   - Upsert guarantee: modifying choice updates existing row without duplicates.
   - Clear answer sets `selected_answer` to `null`.
   - Toggle mark-for-review flag.
3. **`test_attempts_timer_expiry.py` (3 tests):**
   - Modifying answer past deadline is rejected and auto-finalizes attempt.
   - Retrieving expired attempt via `GET` auto-finalizes session to `AUTO_SUBMITTED`.
   - Submitting past expiry auto-finalizes cleanly.
4. **`test_attempts_scoring.py` (8 tests):**
   - All correct answers (100% score).
   - All incorrect answers with negative marking disabled (0.00 score).
   - Negative marking clamped to 0.00 when `allow_negative_total = False`.
   - Net negative total preserved when `allow_negative_total = True`.
   - Unanswered questions yield 0 penalty.
   - Per-question custom mark overrides take precedence over test defaults.
   - Zero max marks safety (no `ZeroDivisionError`).
   - End-to-end API test verifying scoring integration from questions to scorecard.
5. **`test_attempts_submission.py` (3 tests):**
   - Manual submission updates attempt status to `SUBMITTED` and inserts `Result` row.
   - Submission idempotency: submitting twice returns existing result without error or duplicate rows.
   - Answer modification after submission is rejected with `409 Conflict`.
6. **`test_attempts_security.py` (4 tests):**
   - Zero-knowledge assertion: recursive scan proves absence of `correct_answer` and `explanation`.
   - IDOR isolation: Student B cannot view, modify answers, or submit Student A's attempt.
   - Result IDOR isolation: Student B cannot access Student A's result scorecard.
   - Deferred result visibility: results suppressed while test is `PUBLISHED`, released when `CLOSED`.

---

### 15. Verification Summary Table

| Category | Target / Requirement | Result | Status |
| :--- | :--- | :--- | :--- |
| **Backend Unit & Integration Tests** | Full Pytest Suite | 137 passed, 0 failed, 14 warnings in 89.6s | **PASS** |
| **Phase 4B Specific Tests** | 6 Assessment Delivery Test Modules | 33 passed, 0 failed in 24.2s | **PASS** |
| **Regressions across Phase 1–4A** | 104 Historical Tests | 104 passed, 0 failed | **PASS** |
| **Backend Code Formatting** | Black Formatter | 63 files verified clean | **PASS** |
| **Backend Linting & Imports** | Ruff 0.3+ | All checks passed | **PASS** |
| **Frontend Code Formatting** | Prettier | All matched files use Prettier style | **PASS** |
| **Frontend Linting** | ESLint | 0 errors, 0 warnings | **PASS** |
| **Frontend Production Build** | Next.js 15+ App Router Build | Compiled in 1.9s, static pages generated | **PASS** |
| **Database Migrations** | Alembic Upgrade/Downgrade Reversibility | Verified `upgrade head` $\leftrightarrow$ `downgrade 4a7f29b` | **PASS** |
| **Candidate Security** | Zero-Knowledge Answer Key Stripping | Verified recursively via automated tests | **PASS** |

---

### 16. Codebase Statistics

```
================================================================================
TestRank V2 Backend & Frontend Status (Post-Phase 4B)
================================================================================
Total Backend Python Files:      63
Total Backend Test Cases:        137
Alembic Migrations:              4 active revisions (Head: 9c2f581e7d0a)
Database Tables:                 9 tables (users, students, questions, tests,
                                 test_questions, attempts, attempt_answers,
                                 results, audit_logs)
Total Frontend Feature Slices:   4 (auth, questions, tests, attempts)
Next.js Production Bundle:       103 kB shared JS (0 errors, 0 type issues)
================================================================================
```

---

### 17. Key Architectural Decisions (ADRs)

1. **ADR-016: Server-Authoritative Timer & Deadline Cutoff**
   - *Decision:* `started_at` is always server UTC. `expires_at` is set to $\min(\text{started\_at} + \text{duration\_minutes}, \text{test.end\_time})$.
   - *Rationale:* Eliminates client clock spoofing and guarantees scheduled assessments end strictly before the designated schedule window closes.
2. **ADR-017: On-Access Auto-Finalization**
   - *Decision:* Expired attempts are detected and auto-finalized to `AUTO_SUBMITTED` on any subsequent API interaction.
   - *Rationale:* Eliminates the operational complexity of background polling cron jobs for Phase 4B while ensuring that candidates can never submit answers after their deadline has expired.
3. **ADR-018: Pure, Isolated Deterministic Scoring Engine**
   - *Decision:* `ScoringService` is implemented as a pure function taking `(test, test_questions, answers)` and returning a `ScoringResult` data class.
   - *Rationale:* Enables comprehensive unit testing of arbitrary scoring permutations without database dependencies, mock sessions, or network fixtures.
4. **ADR-019: Idempotent Submission Handling**
   - *Decision:* Calling submit on an already finalized attempt returns HTTP 200 with the existing submission confirmation.
   - *Rationale:* Protects against double-click client retries, flaky networks, and browser refreshes without corrupting evaluation results.

---

### 18. Edge Cases Handled

- **Zero Max Marks:** If a test has 0 questions or 0 max marks, `ScoringService` assigns 0.00% without raising `ZeroDivisionError`.
- **Net Negative Score Clamping:** Clamped to `0.00` when `allow_negative_total = False`, but permits negative total scores when `allow_negative_total = True`.
- **Database Percentage Constraint:** Percentages are clamped to $[0.00, 100.00]$ to satisfy relational check constraint `chk_results_percentage`.
- **Race Condition on Answer Upsert:** Handled via unique constraint `(attempt_id, question_id)` and database upsert semantics.
- **Timer Expiry during Submission:** If a candidate submits past `expires_at`, the attempt is finalized as `AUTO_SUBMITTED` rather than rejected with an unhandled exception.

---

### 19. Known Scope Exclusions

In accordance with strict greenfield boundary rules, the following were deliberately omitted from Phase 4B:
- **No Test Builder UI:** Administrative drag-and-drop exam authoring belongs to Phase 5.
- **No Student Exam-Taking UI:** Full candidate question layout, timer widget, and distraction-free shell belong to Phase 6.
- **No Leaderboard / Cohort Ranking Engine:** Cross-student rank aggregation belongs to Phase 7.
- **No AI / Adaptive Testing:** Static linear question sets only.
- **No WebSocket / Real-Time Infrastructure:** Standard RESTful polling / HTTP requests only.

---

### 20. Migration & Downgrade Safety

The Alembic migration `9c2f581e7d0a` was verified bidirectionally:
- **Upgrade:** Successfully creates `attempts`, `attempt_answers`, and `results` with all foreign keys, check constraints, and indexes.
- **Downgrade:** Successfully drops `results`, `attempt_answers`, and `attempts` cleanly without orphaned types or broken constraints, returning the database cleanly to Phase 4A head (`4a7f29b01c3e`).
- **Re-upgrade:** Successfully reapplies all Phase 4B tables cleanly.

---

### 21. Performance & Concurrency Considerations

- **Row-Level Isolation:** In production, submission locks the specific `Attempt` row using `SELECT ... FOR UPDATE` before scoring.
- **Index Optimization:** Filtered partial index `idx_attempts_expiry_reaper` indexes only active sessions (`WHERE status = 'IN_PROGRESS'`), optimizing deadline queries without scanning submitted historical records.
- **Eager Loading:** Attempts are loaded with `selectinload` for `test`, `test_questions`, `question`, and `answers`, eliminating N+1 query patterns during scoring.

---

### 22. Readiness for Phase 5 & Phase 6

The backend assessment delivery engine is completely prepared for frontend implementation:
- **Phase 5 (Test Builder UI):** Can consume all Phase 4A test and question management endpoints with guaranteed schema validation.
- **Phase 6 (Candidate Test-Taking Frontend):** Can consume all Phase 4B attempt, answer, timer, submission, and result endpoints using the typed TypeScript client in `frontend/src/features/attempts/`.

---

### 23. Verification Checklist

- [x] `Attempt`, `AttemptAnswer`, and `Result` domain models implemented with full constraints
- [x] Reversible Alembic migration `9c2f581e7d0a` created and verified
- [x] Zero-knowledge question schemas implemented without answer keys or explanations
- [x] Pure deterministic `ScoringService` implemented and unit tested across all permutations
- [x] Server-authoritative timer and scheduling cutoff engine implemented
- [x] On-access auto-finalization upon expiry implemented and tested
- [x] Idempotent submission and post-submission immutability enforced
- [x] Result visibility disclosure policy (`IMMEDIATE` vs. `DEFERRED`) enforced
- [x] IDOR protection and student attempt isolation verified
- [x] All 8 REST endpoints mounted, documented, and tested
- [x] Frontend TypeScript types and API client service implemented
- [x] Next.js frontend builds cleanly (`npm run build`, `npm run lint`)
- [x] All 137 backend tests pass (100% pass rate, 0 regressions)
- [x] Documentation updated across `database-design.md`, `api.md`, `README.md`

---

### 24. File Manifest

#### Backend Additions & Modifications
- [`backend/app/models/attempt.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/app/models/attempt.py) (New) — `Attempt`, `AttemptAnswer`, `Result` models and `AttemptStatus` enum.
- [`backend/app/models/__init__.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/app/models/__init__.py) (Modified) — Re-exported Phase 4B models.
- [`backend/app/models/student.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/app/models/student.py) (Modified) — Added `attempts` relationship.
- [`backend/app/models/test.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/app/models/test.py) (Modified) — Added `attempts` relationship; set `__test__ = False`.
- [`backend/alembic/versions/2026_10_03_0755-9c2f581e7d0a_create_attempts_answers_and_results_tables.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/alembic/versions/2026_10_03_0755-9c2f581e7d0a_create_attempts_answers_and_results_tables.py) (New) — Reversible migration.
- [`backend/app/schemas/attempt.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/app/schemas/attempt.py) (New) — Candidate-safe DTOs, answer payloads, submit response, scorecard.
- [`backend/app/schemas/__init__.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/app/schemas/__init__.py) (Modified) — Re-exported attempt schemas.
- [`backend/app/services/scoring_service.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/app/services/scoring_service.py) (New) — Pure deterministic evaluation engine.
- [`backend/app/services/attempt_service.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/app/services/attempt_service.py) (New) — Transactional attempt orchestration service.
- [`backend/app/routes/attempts.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/app/routes/attempts.py) (New) — FastAPI router endpoints.
- [`backend/app/main.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/app/main.py) (Modified) — Router inclusion for assessment delivery.
- [`backend/tests/test_attempts_creation.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/tests/test_attempts_creation.py) (New) — 9 creation and timer tests.
- [`backend/tests/test_attempts_answers.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/tests/test_attempts_answers.py) (New) — 6 answer save and upsert tests.
- [`backend/tests/test_attempts_timer_expiry.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/tests/test_attempts_timer_expiry.py) (New) — 3 timer expiry and auto-finalization tests.
- [`backend/tests/test_attempts_scoring.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/tests/test_attempts_scoring.py) (New) — 8 scoring engine tests.
- [`backend/tests/test_attempts_submission.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/tests/test_attempts_submission.py) (New) — 3 submission and idempotency tests.
- [`backend/tests/test_attempts_security.py`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/backend/tests/test_attempts_security.py) (New) — 4 IDOR, zero-knowledge, and visibility tests.

#### Frontend Additions & Modifications
- [`frontend/src/features/attempts/types.ts`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/frontend/src/features/attempts/types.ts) (New) — TypeScript interfaces.
- [`frontend/src/features/attempts/attempts-service.ts`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/frontend/src/features/attempts/attempts-service.ts) (New) — Typed API client service.
- [`frontend/src/features/attempts/index.ts`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/frontend/src/features/attempts/index.ts) (New) — Feature slice export.
- [`frontend/src/features/index.ts`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/frontend/src/features/index.ts) (Modified) — Re-exported `attempts` feature slice.

#### Documentation Updates
- [`docs/database-design.md`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/docs/database-design.md) (Modified) — Marked `attempts`, `attempt_answers`, `results` as fully implemented Phase 4B.
- [`docs/api.md`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/docs/api.md) (Modified) — Added Section 9 documenting all 8 delivery endpoints.
- [`README.md`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/README.md) (Modified) — Updated Phase 4B status, file structure, test count (137 tests).
- [`docs/phase-4b-report.md`](file:///C:/Users/ADMIN/.gemini/antigravity/scratch/TestRank-V2/docs/phase-4b-report.md) (New) — This comprehensive sign-off document.

---

### 25. Environment & Dependency Notes

- **Python Version:** 3.14.5 (tested and fully compatible with Python 3.11+).
- **Core Python Libraries:** `fastapi`, `uvicorn`, `pydantic`, `sqlalchemy>=2.0`, `alembic`, `asyncpg`, `aiosqlite`, `passlib[argon2]`, `python-jose`, `httpx`, `pytest`, `ruff`, `black`.
- **Node.js / Next.js:** Next.js 15.5.27, React 19, TypeScript 5.8+, Tailwind CSS 3.4+.

---

### 26. Operational Notes

- In local development and automated testing, database migrations are applied via:
  ```bash
  cd backend
  alembic upgrade head
  ```
- To execute the full automated test suite:
  ```bash
  cd backend
  pytest -v
  ```
- To verify frontend production readiness:
  ```bash
  cd frontend
  npm run lint
  npm run format:check
  npm run build
  ```

---

### 27. Conclusion & Sign-Off

Phase 4B has been successfully implemented, verified, and hardened. All server-authoritative assessment delivery capabilities—from attempt creation and zero-knowledge delivery to timer expiration, deterministic scoring, and immutable results—are fully operational with 100% test pass rate and zero regressions.

The platform is strictly prepared for subsequent implementation phases.

---

### 28. Strict Termination Rule

PHASE 4B COMPLETE.
