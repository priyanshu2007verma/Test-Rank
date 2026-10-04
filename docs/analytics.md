# Phase 7 — Analytics & Performance Intelligence Specification

## 1. Overview & Architectural Principles

The Analytics & Performance Intelligence subsystem of TestRank V2 derives operational and pedagogical intelligence directly from authoritative assessment records.

### Core Architectural Invariants:
1. **Single Authoritative Scoring Source**:
   - `Result` is the immutable, server-authoritative source for finalized score and percentage.
   - Analytics **never** introduces a second scoring algorithm or re-evaluates student answers independently.
2. **Strict Identity Scoping & Zero IDOR**:
   - Candidate/Student analytics are strictly bound to the authenticated student's session (`StudentIdentity.student.id`).
   - A student cannot request, filter, or infer another candidate's performance.
3. **Role-Based Access Control**:
   - Administrative analytics endpoints require `ROLE_ADMIN` and are completely inaccessible to candidates (HTTP 403 Forbidden).
4. **Pure SQL Aggregation**:
   - Aggregations are calculated using ANSI SQL functions (`COUNT`, `AVG`, `SUM`, `MIN`, `MAX`, `CASE`) directly on the database engine.
   - No unbounded in-memory collection loading; no premature caching layer (Redis) or parallel analytics database.
5. **Zero-Knowledge DTOs for Candidates**:
   - Student-facing analytics DTOs strictly exclude `correct_answer`, explanations, internal question metadata, and administrator audit trails.

---

## 2. Authoritative Data Sources

| Domain Entity | Storage Model | Role in Analytics |
|---|---|---|
| **Student** | `students` table | Identity root for candidate-scoped aggregations. |
| **Test** | `tests` table | Metadata taxonomy (subject, difficulty, duration, max_marks). |
| **Question** | `questions` table | Bank-level metadata (subject, topic, difficulty). |
| **TestQuestion** | `test_questions` table | Test-specific sequence ordering and mark overrides (`override_marks`, `override_negative_marks`). |
| **Attempt** | `attempts` table | Session status tracker (`IN_PROGRESS`, `SUBMITTED`, `AUTO_SUBMITTED`, `EXPIRED`, `VOIDED`). |
| **AttemptAnswer** | `attempt_answers` table | Candidate option selections and question review flags. |
| **Result** | `results` table | **Primary Authoritative Source** for finalized score, percentage, correct/incorrect/unanswered counts, and elapsed time. |

---

## 3. Metric Definitions & Formulas

### 3.1 Student Aggregate Metrics

- **Total Attempts (`total_attempts`)**:
  $$\text{total\_attempts} = \text{COUNT}(\text{attempts where student\_id} = S)$$
- **Completed Attempts (`completed_attempts`)**:
  $$\text{completed\_attempts} = \text{COUNT}(\text{results where student\_id} = S)$$
- **Average Score (`average_score`)**:
  $$\text{average\_score} = \frac{1}{N} \sum_{i=1}^{N} \text{Result}_i.\text{total\_score}$$
  *(Defaults to $0.00$ when $N = 0$. Clamped and rounded to 2 decimal places).*
- **Average Percentage (`average_percentage`)**:
  $$\text{average\_percentage} = \frac{1}{N} \sum_{i=1}^{N} \text{Result}_i.\text{percentage}$$
  *(Defaults to $0.00$ when $N = 0$. Clamped between $0.00\%$ and $100.00\%$).*
- **Average Accuracy (`average_accuracy`)**:
  $$\text{accuracy} = \begin{cases} \left( \frac{\sum \text{correct\_count}}{\sum (\text{correct\_count} + \text{incorrect\_count})} \right) \times 100\% & \text{if answered} > 0 \\ 0.00\% & \text{otherwise} \end{cases}$$
  *Accuracy strictly measures precision on attempted questions. Unanswered questions do not lower accuracy.*
- **Average Completion Time (`average_completion_time_seconds`)**:
  $$\text{average\_time} = \text{ROUND}\left(\text{AVG}(\text{Result.time\_taken\_seconds})\right)$$

### 3.2 Admin Platform Metrics

- **Completion Rate (`completion_rate`)**:
  $$\text{completion\_rate} = \begin{cases} \left( \frac{\text{completed\_attempts}}{\text{total\_attempts}} \right) \times 100\% & \text{if total\_attempts} > 0 \\ 0.00\% & \text{otherwise} \end{cases}$$
- **Score Distribution Bins (`score_distribution`)**:
  Ten deterministic percentage buckets:
  1. `0–9%`: $0.00 \le \text{percentage} < 10.00$
  2. `10–19%`: $10.00 \le \text{percentage} < 20.00$
  3. `20–29%`: $20.00 \le \text{percentage} < 30.00$
  4. `30–39%`: $30.00 \le \text{percentage} < 40.00$
  5. `40–49%`: $40.00 \le \text{percentage} < 50.00$
  6. `50–59%`: $50.00 \le \text{percentage} < 60.00$
  7. `60–69%`: $60.00 \le \text{percentage} < 70.00$
  8. `70–79%`: $70.00 \le \text{percentage} < 80.00$
  9. `80–89%`: $80.00 \le \text{percentage} < 90.00$
  10. `90–100%`: $90.00 \le \text{percentage} \le 100.00$ *(Upper boundary inclusive to account for perfect $100.00\%$ scores)*.

### 3.3 Question Item Performance

- **Item Accuracy**:
  $$\text{item\_accuracy} = \frac{\text{correct\_answers}}{\text{answered\_submissions}} \times 100\%$$
- **Average Marks Earned**:
  $$\text{average\_marks} = \frac{(\text{correct} \times \text{effective\_marks}) - (\text{incorrect} \times \text{effective\_negative\_marks})}{\text{total\_attempts\_exposed}}$$
  *Respects test-level and question-level negative marking flags and mark overrides.*

---

## 4. API Endpoints

### Student Endpoints (Candidate Role Required)

- `GET /api/v1/analytics/student/overview`: Summary cards, total attempts, score/percentage/accuracy averages.
- `GET /api/v1/analytics/student/history`: Paginated history of finalized results with sorting (`submitted_at`, `percentage`, `score`, `test_title`) and subject filtering.
- `GET /api/v1/analytics/student/subjects`: Performance aggregated by academic subject for the student.
- `GET /api/v1/analytics/student/tests/{test_id}`: Single test deep-dive analytics (best score, latest score, accuracy, attempt log).

### Admin Endpoints (ROLE_ADMIN Required)

- `GET /api/v1/admin/analytics/overview`: Platform-wide overview, total students, total tests, published tests, completion rates, and recent completion activity stream.
- `GET /api/v1/admin/analytics/tests`: Paginated catalog of tests with candidate engagement and score averages.
- `GET /api/v1/admin/analytics/tests/{test_id}`: In-depth test analytics including 10-bin score distribution and per-question item discrimination.
- `GET /api/v1/admin/analytics/questions`: Question bank item analytics (test usage, total attempts exposed, accuracy).
- `GET /api/v1/admin/analytics/subjects`: Platform-wide aggregates partitioned by subject.

---

## 5. Security & Isolation Controls

1. **Candidate Scope Isolation**:
   Student endpoints do not accept a `student_id` parameter; the ID is extracted from the verified session token or cookie.
2. **Access Control**:
   Attempts by candidates to access `/api/v1/admin/analytics/*` return HTTP 403 Forbidden.
   Attempts by admins to access `/api/v1/analytics/student/*` return HTTP 403 Forbidden.
   Unauthenticated requests return HTTP 401 Unauthorized.
3. **Data Sanitization**:
   Admin question performance responses return `question_text_preview` truncated to 100 characters, question IDs, and aggregated statistics, strictly avoiding solution leaks or raw option text.

---

## 6. Known Limitations & Non-Goals

1. **No Real-Time Streaming**: Analytics are computed synchronously via SQL aggregation on request.
2. **No Parallel Scoring Cache**: Scores are derived from `Result` rows generated at submission time.
3. **Scope Boundaries**: Phase 7 does not include machine-learning predictive scores, adaptive testing item-response theory (IRT), or cross-organization benchmarking.
