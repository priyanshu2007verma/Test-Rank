# TestRank V2 — Phase 4A Completion Report
## Test Management Domain & Candidate Delivery Foundations

**Document Identifier:** TR-REP-PHASE-4A  
**Date:** October 2, 2026  
**Status:** COMPLETE & VERIFIED  
**Phase:** 4A — Test Management Domain  
**Target Revision:** `4a7f29b01c3e_create_test_and_test_question_tables`  

---

### 1. Executive Summary
Phase 4A introduces the core **Test Management Domain** to TestRank V2. It bridges the reusable Question Bank built in Phase 3 with structured assessments, providing complete lifecycle orchestration (`DRAFT` $\to$ `PUBLISHED` $\to$ `CLOSED`), authoritative pre-publish rule validation, question attachment with dynamic sequence ordering and mark overrides, scheduling window enforcement, and strict zero-knowledge candidate catalog and detail endpoints. 

All 104 automated tests across the platform pass with 0 failures (78 Phase 1–3 tests + 26 new Phase 4A tests). Backend linting and formatting (`ruff`, `black`) and frontend static checks (`eslint`, `prettier`, Next.js production build) pass with zero errors.

---

### 2. Implemented Architecture
The Test Management domain follows the Modular Monolith principles established in Phase 0:
- **Relational Integrity:** `Test` and `TestQuestion` entities enforce structural correctness via foreign keys, check constraints, and unique compound constraints in PostgreSQL/SQLite.
- **Service Layer Encapsulation:** All business invariants, sequence recalculations, mark summaries, lifecycle state machine transitions, and publish validations reside entirely within `TestService`. API route handlers remain thin HTTP controllers.
- **Candidate Delivery Boundary:** Candidate-facing endpoints (`/api/v1/tests/*`) are strictly segregated from admin controllers (`/api/v1/admin/tests/*`). Candidate payloads are serialized via dedicated DTOs that physically strip all answer keys, explanations, and administrative metadata. Non-published tests return `404 Not Found` to prevent catalog enumeration.
- **Audit Logging:** Every administrative mutation (`TEST_CREATED`, `TEST_UPDATED`, `TEST_ARCHIVED`, `TEST_DELETED`, `TEST_QUESTION_ATTACHED`, `TEST_QUESTION_UPDATED`, `TEST_QUESTION_REMOVED`, `TEST_QUESTIONS_REORDERED`, `TEST_PUBLISHED`, `TEST_CLOSED`) emits an immutable structured record into `audit_logs`.

---

### 3. Files Created / Modified

#### Backend Created:
- `backend/app/models/test.py`: SQLAlchemy 2.0 entities `Test`, `TestQuestion`, and enums `TestStatus`, `ResultVisibility`, `RankingVisibility`.
- `backend/app/schemas/test.py`: Pydantic models for admin requests/responses and candidate zero-knowledge DTOs.
- `backend/app/services/test_service.py`: Transactional service coordinating CRUD, question resequencing, publish validation, and candidate views.
- `backend/app/routes/tests_admin.py`: REST routes for admin operations mounted at `/api/v1/admin/tests`.
- `backend/app/routes/tests_candidate.py`: REST routes for candidate test browsing mounted at `/api/v1/tests`.
- `backend/alembic/versions/2026_10_02_2150-4a7f29b01c3e_create_test_and_test_question_tables.py`: Reversible migration creating `tests` and `test_questions`.
- `backend/tests/test_tests_crud.py`: 9 integration tests for test creation, retrieval, updates, soft/hard deletion, pagination, and sorting.
- `backend/tests/test_tests_questions.py`: 7 integration tests for question attachment, mark overrides, resequencing on removal, and atomic reordering.
- `backend/tests/test_tests_lifecycle.py`: 4 integration tests for state transitions (`DRAFT` $\to$ `PUBLISHED` $\to$ `CLOSED`) and pre-publish validations.
- `backend/tests/test_tests_security.py`: 6 integration tests verifying candidate answer-key stripping, catalog isolation, and admin RBAC enforcement.

#### Backend Modified:
- `backend/app/models/__init__.py`: Exported `Test`, `TestQuestion`, `TestStatus`, `ResultVisibility`, `RankingVisibility`.
- `backend/app/schemas/__init__.py`: Exported all Phase 4A test schemas.
- `backend/app/main.py`: Mounted `tests_admin.router` and `tests_candidate.router`.

#### Frontend Created / Modified:
- `frontend/src/features/tests/types.ts`: TypeScript interfaces matching admin and candidate backend DTOs.
- `frontend/src/features/tests/tests-service.ts`: API client service for all admin and candidate endpoints.
- `frontend/src/features/tests/index.ts`: Public API export barrel.
- `frontend/src/features/index.ts`: Re-exported tests feature module.

#### Documentation Updated:
- `docs/database-design.md`: Added detailed schema specs for `tests` and `test_questions`.
- `docs/api.md`: Documented Section 7 with all admin and candidate endpoints and schemas.
- `README.md`: Updated project status, repository tree, endpoint tables, and test counters.
- `docs/phase-4a-report.md`: Complete Phase 4A report.

---

### 4. Database Models & Schema Changes
- **Table `tests`**:
  - `id`: UUID Primary Key.
  - `title`: `VARCHAR(200)` NOT NULL.
  - `description`, `instructions`: `TEXT` NULL.
  - `subject`: `VARCHAR(100)` NOT NULL, indexed.
  - `topics`: `VARCHAR(255)` NULL.
  - `difficulty`: `VARCHAR(20)` NOT NULL, default `'MEDIUM'`.
  - `duration_minutes`: `INTEGER` NOT NULL ($\ge 1$).
  - `max_marks`: `NUMERIC(6,2)` NOT NULL, default `0.00`.
  - `negative_marking`: `BOOLEAN` NOT NULL, default `TRUE`.
  - `default_negative_marks`: `NUMERIC(4,2)` NOT NULL, default `1.00`.
  - `allow_negative_total`: `BOOLEAN` NOT NULL, default `FALSE`.
  - `question_count`: `INTEGER` NOT NULL, default `0`.
  - `attempt_limit`: `INTEGER` NOT NULL, default `1`.
  - `status`: `VARCHAR(20)` NOT NULL, default `'DRAFT'`, indexed.
  - `result_visibility`: `VARCHAR(20)` NOT NULL, default `'IMMEDIATE'`.
  - `ranking_visibility`: `VARCHAR(20)` NOT NULL, default `'IMMEDIATE'`.
  - `start_time`, `end_time`: `TIMESTAMP WITH TIME ZONE` NULL.
  - `created_by`: `UUID` NULL.
  - `created_at`, `updated_at`: `TIMESTAMP WITH TIME ZONE` NOT NULL.
  - **Check Constraints:** `chk_tests_duration`, `chk_tests_status`, `chk_tests_difficulty`, `chk_tests_result_vis`, `chk_tests_ranking_vis`, `chk_tests_schedule`.
- **Table `test_questions`**:
  - `id`: UUID Primary Key.
  - `test_id`: UUID Foreign Key referencing `tests(id)` ON DELETE CASCADE.
  - `question_id`: UUID Foreign Key referencing `questions(id)` ON DELETE RESTRICT.
  - `sequence_order`: `INTEGER` NOT NULL ($> 0$).
  - `override_marks`: `NUMERIC(4,2)` NULL.
  - `override_negative_marks`: `NUMERIC(4,2)` NULL.
  - `created_at`: `TIMESTAMP WITH TIME ZONE` NOT NULL.
  - **Unique Constraints:** `uq_test_questions_test_seq`, `uq_test_questions_test_question`.
  - **Check Constraint:** `chk_test_questions_seq`.

---

### 5. Alembic Migration & Reversibility Test
- **Migration ID:** `4a7f29b01c3e`
- **Downgrade Tested:** Reverted from `4a7f29b01c3e` back to `8d0cbcc8e28f` (`alembic downgrade 8d0cbcc8e28f`). Both `test_questions` and `tests` tables cleanly dropped.
- **Upgrade Tested:** Re-applied to `head` (`alembic upgrade head`). Both tables and all 8 constraints cleanly recreated.
- **Current Head:** `4a7f29b01c3e (head)`.

---

### 6. Domain Service Design & Invariants
- `TestService` guarantees that `test.question_count` and `test.max_marks` are always kept strictly synchronized with the attached questions set.
- Sequence orders are maintained as contiguous positive integers $1..N$ without gaps or collisions.
- Temporary offset positive resequencing (`100000 + idx + 1`) prevents check constraint or unique constraint violations during swaps and permutations.
- Structural test edits, question additions, sequence changes, and question deletions are strictly rejected once a test leaves `DRAFT` status (`409 Conflict`).

---

### 7. API Endpoints (Admin & Candidate)
- **Admin (`/api/v1/admin/tests`)**:
  - `POST /api/v1/admin/tests`
  - `GET /api/v1/admin/tests`
  - `GET /api/v1/admin/tests/{id}`
  - `PATCH /api/v1/admin/tests/{id}`
  - `DELETE /api/v1/admin/tests/{id}`
  - `POST /api/v1/admin/tests/{id}/questions`
  - `GET /api/v1/admin/tests/{id}/questions`
  - `PATCH /api/v1/admin/tests/{id}/questions/{tq_id}`
  - `DELETE /api/v1/admin/tests/{id}/questions/{tq_id}`
  - `POST /api/v1/admin/tests/{id}/questions/reorder`
  - `POST /api/v1/admin/tests/{id}/publish`
  - `POST /api/v1/admin/tests/{id}/close`
- **Candidate (`/api/v1/tests`)**:
  - `GET /api/v1/tests` (Catalog of PUBLISHED tests only)
  - `GET /api/v1/tests/{id}` (Zero-knowledge sanitized detail view)

---

### 8. Lifecycle State Machine & Publishing Validation
State Machine:
$$\text{DRAFT} \xrightarrow{\text{publish\_test}} \text{PUBLISHED} \xrightarrow{\text{close\_test}} \text{CLOSED}$$

Pre-publish validation engine strictly rejects publication with detailed error messages if:
1. Title is missing or $< 3$ characters.
2. Duration is $< 1$ minute.
3. Attached questions count is 0.
4. Any attached question has non-`ACTIVE` status.
5. Any attached question has effective marks $\le 0$.
6. Question sequence orders do not form a strict contiguous sequence $1..N$.
7. End time is earlier than start time.
8. End time is in the past at publication time.

---

### 9. Negative Marking & Scoring Config Architecture
- Tests support global negative marking defaults (`negative_marking`, `default_negative_marks`).
- Attached questions can individually override default negative marks (`override_negative_marks`).
- Tests configure whether overall assessment scores can fall below zero (`allow_negative_total`).
- Result and ranking visibility policies are persisted for execution during Phase 4B scoring (`result_visibility`, `ranking_visibility`).

---

### 10. Scheduling Window Logic & Edge Cases Handled
- Tests can have an open schedule (`start_time=None`, `end_time=None`) or scheduled windows.
- Database check constraint `(start_time IS NULL AND end_time IS NULL) OR (start_time < end_time)` enforces logical order.
- Timezone comparisons normalize naive datetimes returned by database drivers to UTC (`_normalize_utc`).
- Candidate endpoints calculate `is_available` boolean dynamically on the server: `start_time <= now <= end_time`.

---

### 11. Question Attachment, Overrides, & Resequencing
- Questions are attached with optional `sequence_order`, `override_marks`, and `override_negative_marks`.
- If no sequence order is provided, question is appended at sequence $N+1$.
- If inserted at sequence $K \le N$, existing questions are shifted down automatically.
- Deleting question at position $K$ shifts all questions from $K+1..N$ up by 1, preserving contiguous $1..N-1$.
- Atomic reordering accepts a list of question UUIDs, validates that it is an exact permutation, and re-sequences the items in a two-phase transaction.

---

### 12. Security Enforcement & RBAC Matrix
| Role | Admin Endpoints (`/admin/tests/*`) | Candidate Endpoints (`/tests/*`) |
| :--- | :---: | :---: |
| **Anonymous** | 401 Unauthorized | 401 Unauthorized |
| **Student (`ROLE_STUDENT`)** | 403 Forbidden | 200 OK |
| **Admin (`ROLE_ADMIN`)** | 200 OK | 200 OK |

---

### 13. Zero-Knowledge Delivery Proof
Candidate question serialization comparison:

| Field | Admin Detail Response | Candidate Detail Response |
| :--- | :---: | :---: |
| `sequence_order` | Yes | Yes |
| `question_id` | Yes | Yes |
| `question_text` | Yes | Yes |
| `option_a`, `option_b`, `option_c`, `option_d` | Yes | Yes |
| `marks`, `negative_marks` | Yes | Yes |
| **`correct_answer`** | **YES** | **STRIPPED (Not Present)** |
| **`explanation`** | **YES** | **STRIPPED (Not Present)** |
| **`tags`** | **YES** | **STRIPPED (Not Present)** |
| **`status`** | **YES** | **STRIPPED (Not Present)** |

---

### 14. Frontend Types & Service Client
- `frontend/src/features/tests/types.ts`: Provides full TypeScript typing for `TestAdmin`, `TestCandidateSummary`, `TestCandidateDetail`, `TestQuestionAdmin`, `TestQuestionCandidate`, `TestStatus`, and payload schemas.
- `frontend/src/features/tests/tests-service.ts`: Implements `createTest`, `listTestsAdmin`, `getTestAdmin`, `updateTest`, `deleteTest`, `attachQuestion`, `listTestQuestions`, `updateTestQuestion`, `removeQuestion`, `reorderQuestions`, `publishTest`, `closeTest`, `listTestsCandidate`, and `getTestCandidate`.
- Verified cleanly via `npm run lint` and `npm run build`.

---

### 15. Verification Results
- **Pytest:** 104 passed, 0 failed, 13 warnings in 74s.
- **Ruff:** All checks passed! (0 errors).
- **Black:** 52 files checked, 0 reformatted needed.
- **ESLint:** No ESLint warnings or errors.
- **Prettier:** All matched files use Prettier code style.
- **Next.js Build:** Compiled successfully in 5.0s, all routes prerendered.

---

### 16. Test Suite Breakdown
- `test_tests_crud.py` (9 tests): Test creation, validation errors, listing, search/filter, whitelist sort validation, details retrieval, patch update, soft deletion/closing, and draft hard deletion.
- `test_tests_questions.py` (7 tests): Question attachment, duplicate rejection, non-active rejection, mark overrides, question removal with automatic resequencing, atomic reordering, and mismatched reorder rejection.
- `test_tests_lifecycle.py` (4 tests): State transitions `DRAFT` $\to$ `PUBLISHED` $\to$ `CLOSED`, empty test rejection, expired schedule rejection, and published modification lockout.
- `test_tests_security.py` (6 tests): Candidate zero-knowledge answer key stripping, candidate catalog draft isolation, candidate detail 404 isolation for draft/closed tests, candidate test browsing access, admin endpoint student 403 rejection, and unauthenticated 401 rejection.

---

### 17. Regressions Check
- Phase 1 Health & Config Tests: 4 passed.
- Phase 2 & 2.1 Auth, Identity, & CSRF Tests: 43 passed.
- Phase 3 Question Bank Tests: 31 passed.
- Phase 4A Test Management Tests: 26 passed.
- **Total:** 104 passed, 0 failures, 100% regression-free.

---

### 18. Edge Cases & Boundary Conditions Tested
- Zero question publication attempt $\to$ rejected.
- Past end_time publication attempt $\to$ rejected.
- End time prior to start time $\to$ rejected.
- Attempting to attach non-existent or ARCHIVED question $\to$ rejected.
- Attempting to modify questions on PUBLISHED test $\to$ rejected.
- Temporary sequence collisions during reordering $\to$ avoided via two-phase offset updates.
- Timezone naive/aware comparisons across SQLite and Python UTC $\to$ safely normalized.

---

### 19. Architecture Compliance
- Greenfield status maintained: Zero V1 code or models imported.
- Server authoritative: All publish checks, sequences, and marks computed server-side.
- Zero-knowledge delivery: Answer keys never present in student DTOs.
- Safe migrations: Managed exclusively via reversible Alembic scripts.

---

### 20. Next Phase Readiness
The Test Management domain is fully complete and verified. The platform is ready for **Phase 4B: Attempt Lifecycle & Assessment Delivery Engine**, which will introduce:
- `Attempt` and `AttemptAnswer` models.
- Start test session logic with server-authoritative timer.
- Real-time periodic answer saving.
- Heartbeat and anti-cheat blur/fullscreen event telemetry.
- Submission scoring engine and `Result` snapshot generation.
