# TestRank V2 — Phase 9: Advanced Assessment, Engagement & Security

## 1. Overview & Architecture

Phase 9 expands TestRank V2's core assessment engine with dynamic question pools, deterministic attempt-specific question delivery, advanced submission idempotency, authoritative multi-policy leaderboards, candidate notifications, and in-memory rate limiting with integrity audit telemetry.

### Core Non-Negotiable Architectural Principles
1. **Single Authoritative Scoring Engine**: `Result` remains the sole, immutable single source of truth for evaluated attempts. Scoring is evaluated strictly through `ScoringService.evaluate`.
2. **Server-Authoritative Clock & Expiry**: Candidate timers and attempt expirations are authoritative on the server.
3. **Deterministic Persistence (`attempt_questions`)**: Once an attempt begins, selected or shuffled questions are immutably persisted in `attempt_questions`. Repeat `GET` requests never re-sample or re-shuffle.
4. **Strict Isolation & Zero IDOR**: Students can only access their own attempts, results, and notifications.

---

## 2. Modules Summary

### Module 9A: Dynamic Question Pools
- **Concept**: Tests can configure reusable dynamic pools referencing Question Bank items by subject, topic, difficulty, and tags with a target `select_count`.
- **Pre-Publish Guardrails**: Admins cannot publish an assessment if any configured pool has fewer eligible active questions in the Question Bank than its required `select_count` (`POST /api/v1/admin/tests/{test_id}/pools/validate`).
- **Metrics Aggregation**: When a pool-based test is published, total `question_count` and `max_marks` are derived directly from the sum of pool quotas and pool marks.

### Module 9B: Deterministic Randomized Question Delivery
- **Mechanism**:
  - Each candidate attempt generates a cryptographically secure `random_seed` integer.
  - Python's `random.Random(seed)` samples questions from pools or shuffles static questions deterministically without duplicates.
  - The exact ordered sequence is persisted directly into the `attempt_questions` table with `sequence_order`, `effective_marks`, and `effective_negative_marks`.
  - Re-fetching the attempt via `GET /api/v1/attempts/{id}` reads directly from `attempt_questions`.

### Module 9C: Attempt Integrity & Submission Idempotency
- **Submission Idempotency**: Calling `POST /api/v1/attempts/{id}/submit` on an already finalized attempt returns the existing `Result` and `Attempt` state with HTTP 200 without recalculating score, altering `submitted_at`, or creating duplicate rows.
- **Post-Terminal Mutation Block**: Any mutation (`save_answer`, `clear_answer`, `review`) on an expired or terminal attempt is rejected with HTTP 400/409, and logs a `SECURITY_SIGNAL_EXPIRED_MUTATION_ATTEMPT` audit event.
- **Assigned Question Verification**: Answering a question not assigned to the attempt is rejected with HTTP 400 and immediately logs a `SECURITY_SIGNAL_QUESTION_NOT_IN_ATTEMPT` security anomaly.

### Module 9D: Official Assessment Leaderboards
- **Ranking Hierarchy**:
  1. `percentage` descending
  2. `total_score` descending
  3. `time_taken_seconds` ascending (faster is better)
  4. `submitted_at` ascending (earlier submission is better)
  5. `attempt_id` ascending (strictly deterministic tie-breaker)
- **Best Attempt Partitioning**: Multiple attempts by the same candidate are grouped, selecting their best attempt.
- **Visibility Policies**:
  - `IMMEDIATE`: Public to enrolled candidates immediately.
  - `DEFERRED`: Accessible to candidates only after test status is `CLOSED`.
  - `NEVER`: Candidate access disabled.
  - Admins always maintain access.

### Module 9E: Internal Candidate Notifications
- **Event-Driven Alerts**:
  - `RESULT_AVAILABLE`: Fired automatically upon attempt finalization with score summary.
- **Capabilities**: Unread count badge (`/notifications/unread-count`), paginated list with unread filter, mark-as-read with strict recipient ownership checks (`/notifications/{id}/read`), and bulk mark-all-read.

### Module 9F: Sliding-Window Rate Limiting & Security Signals
- **In-Memory Rate Limiting**: Sliding-window rate limiter using timestamp deques. Configured to protect auth and administrative mutations without throttling high-frequency legitimate candidate answer updates during examinations.
- **Telemetry Inspection**: `GET /api/v1/admin/security/signals` allows administrators to review security events (`SECURITY_SIGNAL_%`) with filtering by signal type, actor ID, and target ID, accompanied by aggregate anomaly metrics.

---

## 3. Database Schema Changes

Migration: `alembic/versions/2026_10_03_1630-e3d489b70f21_create_pools_attempt_questions_and_notifications.py`

### 1. `test_pools` Table
- `id` (UUID, PK)
- `test_id` (UUID, FK -> `tests.id` ON DELETE CASCADE)
- `name` (VARCHAR 128)
- `subject` (VARCHAR 64)
- `topic` (VARCHAR 64, nullable)
- `difficulty` (VARCHAR 16, nullable)
- `tags` (VARCHAR 256, nullable)
- `select_count` (INTEGER > 0)
- `sequence_order` (INTEGER > 0)
- `marks_per_question` (NUMERIC 6,2, nullable)
- `negative_marks_per_question` (NUMERIC 6,2, nullable)
- `created_at`, `updated_at` (TIMESTAMPTZ)
- Constraints: `uq_test_pool_seq (test_id, sequence_order)`

### 2. `attempt_questions` Table
- `id` (UUID, PK)
- `attempt_id` (UUID, FK -> `attempts.id` ON DELETE CASCADE)
- `question_id` (UUID, FK -> `questions.id` ON DELETE RESTRICT)
- `sequence_order` (INTEGER > 0)
- `effective_marks` (NUMERIC 6,2)
- `effective_negative_marks` (NUMERIC 6,2)
- `created_at` (TIMESTAMPTZ)
- Constraints: `uq_attempt_q_seq (attempt_id, sequence_order)`, `uq_attempt_q_unique (attempt_id, question_id)`

### 3. `notifications` Table
- `id` (UUID, PK)
- `user_id` (UUID, FK -> `users.id` ON DELETE CASCADE)
- `type` (VARCHAR 64)
- `title` (VARCHAR 128)
- `message` (TEXT)
- `is_read` (BOOLEAN, default False)
- `related_entity_type` (VARCHAR 32, nullable)
- `related_entity_id` (UUID, nullable)
- `created_at` (TIMESTAMPTZ)
