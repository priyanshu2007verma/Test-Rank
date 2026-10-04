# Product Specification: TestRank V2

**Document Identifier:** TR-SPEC-001  
**Status:** Approved Blueprint (Phase 0)  
**Classification:** Core System Specification  
**Project Mode:** Greenfield Architecture  

---

## 1. Product Vision

TestRank V2 is a high-integrity, production-grade online assessment engine and evaluation platform engineered for serious academic and technical examinations. Unlike generic quiz builders or informal forms, TestRank V2 is constructed to deliver uncompromising assessment integrity, server-authoritative timer and scoring mechanics, resilient test delivery, and comprehensive candidate analytics.

TestRank V2 serves as an independently deployable service capable of supporting weekly tests, standardized mock exams, subject-specific drills, timed sectional evaluations, and full-length competitive examinations. It is architected as a core foundation that can later integrate cleanly into a broader educational and career platform without coupling its operational lifecycle or domain models to external systems.

---

## 2. Goals

- **Integrity by Design:** Implement absolute server authority over all critical assessment mechanics: test timing, countdown expirations, answer validation, score calculation, and submission state transitions.
- **Enterprise-Grade Evaluation Reliability:** Ensure zero loss of candidate input through resilient state persistence, idempotent answer recording, and transaction-safe test finalization.
- **Strict Data Isolation:** Guarantee that answer keys, rationales, and grading parameters are strictly segregated from candidate-facing network payloads throughout the active test lifecycle.
- **Clean Modular Monolith Architecture:** Build a maintainable, typed, and decoupled system using modern Python (FastAPI, SQLAlchemy, Pydantic) and Next.js (TypeScript, Tailwind CSS) that avoids premature distributed complexity while maintaining distinct module boundaries.
- **Deterministic Assessment Administration:** Provide administrative controls for curated question banks, precise test authoring, scheduling, attempt controls, and comprehensive result dissemination.
- **Seamless Future Integration:** Offer clear, predictable REST APIs (`/api/v1/`) that allow TestRank V2 to function autonomously or integrate downstream with identity providers, Discord communities, and institutional platforms.

---

## 3. Non-Goals

- **No Microservices or Premature Distributed Systems:** TestRank V2 explicitly avoids Kubernetes, event buses (e.g., Kafka, RabbitMQ), service meshes, or microservice operational overhead during this stage.
- **No Client-Side Authority:** The client frontend will never compute scores, validate answers, or control test expiration deadlines.
- **No Intrusive Kernel-Level Proctoring:** TestRank V2 collects high-fidelity browser telemetry (focus, blur, visibility, fullscreen shifts) as diagnostic signals, but does not claim to deliver foolproof biometric or kernel-level anti-cheat guarantees.
- **No Immediate AI Dependency:** AI-assisted drafting, automated grading of free-text, and adaptive testing are designated as future extensions and will not be embedded into the core testing engine.
- **No Legacy Compatibility Layer:** TestRank V2 does not migrate, wrap, or preserve backwards compatibility with TestRank V1 codebases, schemas, or frontend assets.
- **No External Leaderboard Rebuilding:** Leaderboard integrations with external platforms (such as Discord bots or general community dashboards) are out of scope for the core engine; only native assessment rankings are modeled.

---

## 4. Project Boundaries

```
┌────────────────────────────────────────────────────────────────────────┐
│                        OUT OF SCOPE BOUNDARY                           │
│  - Main Platform Navigation / Community Portals                       │
│  - Discord Bot & Discord Guild Administration                         │
│  - External Centralized SSO Provider Implementation                   │
│  - Resume / Project / Course Hosting                                  │
└────────────────────────────────────────────────────────────────────────┘
                                    │ (Future API Integration Only)
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                       TESTRANK V2 (IN SCOPE)                           │
│                                                                        │
│   Frontend (Next.js / TypeScript / Tailwind CSS)                       │
│     ├── Student Portal (Dashboard, Catalog, Test Engine, Results)      │
│     └── Admin Console (Dashboard, Question Bank, Test Builder, Audit)  │
│                                                                        │
│   Backend Modular Monolith (FastAPI / SQLAlchemy 2.0 / Pydantic)       │
│     ├── Auth & Identity Module (Admin Config + Student Auth)           │
│     ├── Question Bank Module (CRUD, Tagging, Categorization)           │
│     ├── Test Management Module (Drafting, Scheduling, Rules)           │
│     ├── Assessment Delivery Module (Attempts, State Sync, Telemetry)   │
│     ├── Scoring & Result Engine (Deterministic Server Calculation)     │
│     └── Audit & Analytics Module (Event Logging, Performance Aggs)     │
│                                                                        │
│   Persistence Layer (PostgreSQL 15+ / SQLite local dev)                │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 5. User Roles and Permissions

TestRank V2 enforces strict, role-based access control (RBAC) across two core personas:

### 5.1 Administrator (`ROLE_ADMIN`)
- **Provisioning:** Fixed configuration of exactly three administrative identities configured through secure environment variables (`ADMIN_1_*`, `ADMIN_2_*`, `ADMIN_3_*`). No public registration or user creation UI exists for administrators.
- **Privileges:**
  - Full CRUD on Question Bank (questions, options, tags, solutions, scoring parameters).
  - Full CRUD on Tests (authoring, question association, ordering, scheduling, publishing, closing).
  - Access to all candidate attempts, active sessions, and submitted assessments.
  - Manual attempt intervention (force-submit, void attempt, re-score).
  - Inspection of security telemetry logs and audit trails.
  - Aggregated performance analytics across cohorts and individual tests.

### 5.2 Student (`ROLE_STUDENT`)
- **Provisioning:** Self-service registration (`/register`) and authentication (`/login`). Profile maintains username, display name, optional external identifier (e.g., Discord ID), and status.
- **Privileges:**
  - View published, accessible tests and scheduling windows.
  - Read test rules and instructions prior to attempt initialization.
  - Initialize or resume authorized assessment attempts.
  - Navigate questions, select/update/clear answers, and toggle review flags during active attempts.
  - Submit attempts manually prior to server expiration.
  - View detailed result breakdowns, question-level reviews (if permitted by test policy), and historical performance metrics.

---

## 6. Complete Feature Map

```
TESTRANK V2
├── 1. Authentication & Identity
│   ├── 1.1 Admin Authentication (Fixed 3-admin credential validation via env hashes)
│   ├── 1.2 Student Self-Registration (Username, email/display name, Argon2 hash)
│   ├── 1.3 Session / Token Management (Stateless JWTs with secure cookie/bearer support)
│   ├── 1.4 Student Profile Management (Display details, Discord ID association)
│   └── 1.5 Access Control Guards (Route & API level RBAC enforcement)
│
├── 2. Question Bank Management (Admin)
│   ├── 2.1 Question Authoring (Markdown question prompt, 4 standard options A-D)
│   ├── 2.2 Answer Key & Scoring Assignment (Correct option, positive marks, negative marks)
│   ├── 2.3 Taxonomical Metadata (Subject, topic, subtopic, difficulty level, tags)
│   ├── 2.4 Educational Rationale (Comprehensive step-by-step solution text)
│   ├── 2.5 Lifecycle & Maintenance (Draft, active, archived, duplication, search/filtering)
│   └── 2.6 Bulk Operations (Future CSV/JSON ingestion pipeline specifications)
│
├── 3. Test Authoring & Management (Admin)
│   ├── 3.1 Test Configuration (Title, description, subject, duration in minutes)
│   ├── 3.2 Evaluation Rules (Max marks, default negative marking policy, attempt limits)
│   ├── 3.3 Scheduling & Availability (Available from, available until, one-attempt enforcement)
│   ├── 3.4 Question Composition & Sequencing (Explicit ordering, mark overrides)
│   ├── 3.5 Publication Lifecycle (DRAFT -> PUBLISHED -> CLOSED state engine)
│   └── 3.6 Dissemination Controls (Immediate vs deferred result and ranking visibility)
│
├── 4. Candidate Assessment Portal (Student)
│   ├── 4.1 Student Dashboard (Active exams, upcoming schedules, performance summary)
│   ├── 4.2 Test Catalog & Syllabus Details (Duration, rules, marking scheme)
│   ├── 4.3 Attempt Initialization & Verification (Eligibility check, lock acquisition)
│   └── 4.4 Result History & Progress Tracking (Historical attempts and score trajectories)
│
├── 5. Assessment Delivery Engine (Runtime)
│   ├── 5.1 Server-Authoritative Timer (`expires_at` anchor, client countdown sync)
│   ├── 5.2 Question Navigation Palette (Answered, unanswered, marked for review states)
│   ├── 5.3 Low-Latency Answer Recording (Idempotent upsert, clear option, state persistence)
│   ├── 5.4 Candidate Security Telemetry (Focus loss, tab switch, fullscreen exit tracking)
│   ├── 5.5 Submission Processing (Manual confirmation modal with summary matrix)
│   └── 5.6 Automated Expiry Reaper (Server-side auto-finalization upon deadline breach)
│
├── 6. Evaluation & Scoring Engine
│   ├── 6.1 Server-Side Evaluation (Absolute isolation from client input)
│   ├── 6.2 Deterministic Formula: Total = Σ(Correct × Marks) - Σ(Incorrect × NegMarks)
│   ├── 6.3 Negative Score Floor Enforcement (Total cannot fall below 0 unless configured)
│   ├── 6.4 Question Breakdown Assembly (Detailed question status, user choice, correct key)
│   └── 6.5 Snapshot Finalization (Immutable Result record created in single transaction)
│
├── 7. Audit & Operational Observability
│   ├── 7.1 Security Audit Logging (Logins, test transitions, question modifications)
│   ├── 7.2 Attempt Telemetry Logging (Answers persisted, review toggles, submission triggers)
│   └── 7.3 System Health Probes (`/api/v1/health` liveness and database readiness)
```

---

## 7. Functional Requirements

### 7.1 Authentication & Profile
- **FR-AUTH-01:** System must validate admin logins against exactly three pre-configured credentials loaded from environment variables using Argon2id hashes.
- **FR-AUTH-02:** System must reject any registration requests targeting admin accounts.
- **FR-AUTH-03:** Students must register with a unique username, display name, and password (hashed with Argon2id).
- **FR-AUTH-04:** JWT access tokens must encode user ID, role, and expiration timestamp.
- **FR-AUTH-05:** Student profiles must support linking an optional external Discord snowflake ID.

### 7.2 Question Bank
- **FR-QB-01:** Questions must support four distinct options (A, B, C, D) and a designated correct option.
- **FR-QB-02:** Questions must specify standard positive marks (e.g., +4.0) and negative marks (e.g., 1.0).
- **FR-QB-03:** Questions must capture subject, topic, and difficulty (EASY, MEDIUM, HARD).
- **FR-QB-04:** Questions must support markdown formatting for mathematical formulas and code blocks.
- **FR-QB-05:** Question bank items must be reusable across multiple tests.

### 7.3 Test Administration
- **FR-TEST-01:** Admin can compose a test by selecting questions from the Question Bank and setting an explicit sequence index (1, 2, ..., N).
- **FR-TEST-02:** Tests must maintain a strict lifecycle: `DRAFT` (editable), `PUBLISHED` (locked for structural edits, available to candidates within schedule), and `CLOSED` (no new attempts permitted).
- **FR-TEST-03:** Test configuration must enforce duration (in minutes), overall maximum score, and attempt limit (default: 1 attempt).
- **FR-TEST-04:** Tests can define fixed availability windows (`start_time` and `end_time`).

### 7.4 Attempt Delivery & Interaction
- **FR-ATT-01:** When a student starts an attempt, the server calculates `expires_at = now() + test.duration_minutes` (capped by `test.end_time` if applicable) and persists the Attempt record.
- **FR-ATT-02:** Question delivery payloads for active attempts must NEVER include `correct_answer`, `explanation`, or internal scoring weights.
- **FR-ATT-03:** Students can select option A, B, C, D, or clear their selection.
- **FR-ATT-04:** Students can flag/unflag any question as "Marked for Review".
- **FR-ATT-05:** Every answer modification must be transmitted to `/api/v1/attempts/{id}/answers` and persisted idempotently.
- **FR-ATT-06:** An attempt cannot accept answers after its `expires_at` timestamp.
- **FR-ATT-07:** The server must provide a submission endpoint that validates the attempt is still open, locks the record, scores the answers, generates the Result, and marks the attempt `SUBMITTED`.
- **FR-ATT-08:** Background or on-access reapers must transition any open attempt where `now() > expires_at + grace_period` to `EXPIRED` and score all saved answers.

### 7.5 Scoring & Results
- **FR-SCORE-01:** Scoring must execute entirely within backend transaction boundaries.
- **FR-SCORE-02:** Evaluation logic matches each `AttemptAnswer.selected_option` against `Question.correct_answer`.
  - Match: `+Question.marks`
  - Mismatch (if selected): `-Question.negative_marks`
  - Unanswered (null): `0`
- **FR-SCORE-03:** Overall attempt score is clamped at a minimum of `0.0` points unless negative total is explicitly enabled by test configuration.
- **FR-SCORE-04:** Result generation stores total marks, maximum possible marks, percentage, correct count, incorrect count, and unanswered count.
- **FR-SCORE-05:** If `test.result_visibility == "IMMEDIATE"`, the student can view their full scorecard and question review immediately upon submission. If `DEFERRED`, the detailed review is restricted until the test is `CLOSED`.

---

## 8. Non-Functional Requirements

### 8.1 Performance & Latency
- **NFR-PERF-01 (Answer Save Latency):** 95th percentile latency for saving an answer payload must be $\le 100\text{ ms}$ under standard loads.
- **NFR-PERF-02 (Evaluation Latency):** Final scoring transaction for a 100-question test must complete within $\le 500\text{ ms}$.
- **NFR-PERF-03 (Concurrent Attempt Sessions):** Core database connection pooling and stateless API nodes must comfortably support 500+ active concurrent test-takers per standard application instance.

### 8.2 Security & Integrity
- **NFR-SEC-01 (Zero Answer Leakage):** Static and automated dynamic security testing must verify that no serialization model exposed to candidates contains the `correct_answer` or `explanation` fields.
- **NFR-SEC-02 (Password Hashing):** Argon2id with minimum parameters (time cost: 3 iterations, memory cost: 64 MB, parallelism: 4 threads).
- **NFR-SEC-03 (SQL Injection Prevention):** 100% of database interactions execute through SQLAlchemy parameterized queries; no raw string interpolation allowed.
- **NFR-SEC-04 (Token Expiration):** Candidate JWT tokens expire in 12 hours; refresh mechanism or re-authentication required for ongoing access.

### 8.3 Reliability & Availability
- **NFR-REL-01 (Data Durability):** Zero loss of recorded answers. Database writes for candidate selections utilize single-row indexed upsert transactions.
- **NFR-REL-02 (Idempotency):** Duplicate submit requests (e.g., double-clicking submit button or client retry during network blip) must produce identical result states without duplicate score calculations.

### 8.4 Usability & Accessibility
- **NFR-UI-01 (Distraction-Free Test Engine):** Test-taking interface must eliminate global headers, side navigation, banners, and external links.
- **NFR-UI-02 (Accessibility):** Adhere to WCAG 2.1 AA standards for contrast ratios, keyboard navigation (tabbing across options and questions), and screen-reader compatibility.

---

## 9. Student User Flows

### 9.1 Flow 1: Registration and Authentication
```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Student
    participant UI as Next.js Web App
    participant API as FastAPI Backend
    participant DB as PostgreSQL

    Candidate->>UI: Enters username, password, display name
    UI->>API: POST /api/v1/auth/register
    API->>API: Hash password (Argon2id)
    API->>DB: Insert User + Student record
    DB-->>API: Confirm created
    API-->>UI: Return 201 Created (Token + User Profile)
    UI-->>Candidate: Redirect to Student Dashboard
```

### 9.2 Flow 2: Taking an Assessment
```mermaid
sequenceDiagram
    autonumber
    actor Candidate as Student
    participant UI as Next.js Web App
    participant API as FastAPI Backend
    participant DB as PostgreSQL

    Candidate->>UI: Selects published test & clicks "Start Test"
    UI->>API: POST /api/v1/attempts/start (test_id)
    API->>DB: Check eligibility & existing attempt
    API->>DB: Create Attempt (status=IN_PROGRESS, expires_at = now + duration)
    API-->>UI: Return Attempt metadata + Questions (WITHOUT answer keys)
    
    loop During Assessment
        Candidate->>UI: Selects option for Question N
        UI->>API: PUT /api/v1/attempts/{id}/answers (question_id, selected_option)
        API->>DB: Upsert AttemptAnswer record
        API-->>UI: Return 200 OK (Sync status)
        Candidate->>UI: Toggles "Mark for Review"
        UI->>API: PATCH /api/v1/attempts/{id}/answers/review (question_id, is_review)
        API-->>UI: Return 200 OK
    end

    Candidate->>UI: Clicks "Submit Test" & confirms modal
    UI->>API: POST /api/v1/attempts/{id}/submit
    API->>DB: Lock Attempt & fetch all answers + test answer keys
    API->>API: Calculate Score, Accuracy, Metrics
    API->>DB: Insert Result, update Attempt status = SUBMITTED
    API-->>UI: Return Result Summary
    UI-->>Candidate: Display Performance Scorecard
```

---

## 10. Admin User Flows

### 10.1 Flow 1: Authoring Questions into Question Bank
1. Admin navigates to `/admin/questions`.
2. Admin opens "New Question" modal or page.
3. Form captures: Question text (Markdown), Options A, B, C, D, Correct Option, Default Marks, Default Negative Marks, Subject, Topic, Difficulty, and Solution Explanation.
4. On submission, backend validates field lengths and ensures the correct option is one of `['A', 'B', 'C', 'D']`.
5. Record is persisted in the `questions` table and made immediately available for test assembly.

### 10.2 Flow 2: Creating and Publishing a Test
1. Admin navigates to `/admin/tests/new`.
2. Step 1 (Metadata): Title, Description, Subject, Duration (mins), Schedule Windows.
3. Step 2 (Question Selection): Admin filters Question Bank by subject/topic/difficulty and attaches desired questions.
4. Step 3 (Sequencing & Scoring): Admin sets question order (1..N) and overrides marks/negative marks if necessary.
5. Step 4 (Rules & Visibility): Configure attempt limits, negative marking behavior, and result disclosure policy.
6. Step 5 (Publishing): Admin transitions test state from `DRAFT` to `PUBLISHED`. The test configuration is now locked to prevent inconsistent attempt conditions.

---

## 11. Test Lifecycle

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Admin creates test
    DRAFT --> DRAFT: Admin adds/edits questions & rules
    DRAFT --> PUBLISHED: Admin publishes test (configuration locked)
    PUBLISHED --> CLOSED: Admin closes manually OR current_time > end_time
    PUBLISHED --> DRAFT: Admin reverts (ONLY if 0 attempts initiated)
    CLOSED --> [*]
```

- **DRAFT:** Fully editable. Questions can be added, removed, reordered, and parameters adjusted. Invisible to students.
- **PUBLISHED:** Visible to students on catalog if within scheduling window. Structural properties (questions, marks, duration) are strictly immutable once any candidate attempt has been initiated.
- **CLOSED:** No new attempts may be started. In-flight attempts reaching expiration are auto-submitted. Detailed scorecards and rank tables become visible if deferred.

---

## 12. Attempt Lifecycle

```mermaid
stateDiagram-v2
    [*] --> IN_PROGRESS: Student starts test (expires_at calculated)
    IN_PROGRESS --> IN_PROGRESS: Save answer / clear / toggle review
    IN_PROGRESS --> SUBMITTED: Student explicitly submits before expires_at
    IN_PROGRESS --> EXPIRED: now > expires_at (Auto-reaped or on-access trigger)
    SUBMITTED --> [*]: Result generated & persisted
    EXPIRED --> [*]: Result generated from recorded answers
```

- **IN_PROGRESS:** Active session. Client heartbeat periodically syncs time remaining. Answers can be saved, updated, or cleared.
- **SUBMITTED:** Successfully finalized by candidate prior to deadline. Scored instantly.
- **EXPIRED:** Finalized due to timer expiration. All answers registered up to the cutoff are scored identically to a manual submission.

---

## 13. Result Lifecycle

```mermaid
stateDiagram-v2
    [*] --> CALCULATING: Triggered by SUBMITTED or EXPIRED
    CALCULATING --> GENERATED: Scores evaluated & Result row committed
    GENERATED --> HIDDEN: If test.result_visibility == DEFERRED & test is PUBLISHED
    GENERATED --> VISIBLE: If test.result_visibility == IMMEDIATE OR test is CLOSED
    HIDDEN --> VISIBLE: Triggered when test transitions to CLOSED
    VISIBLE --> [*]
```

---

## 14. Security Requirements Overview

| ID | Domain | Requirement |
| :--- | :--- | :--- |
| **SEC-01** | Admin Authentication | Pre-hashed credentials via environment configuration (`ADMIN_X_PASSWORD_HASH`). Zero admin self-registration endpoints. |
| **SEC-02** | Payload Sanitization | Student API schemas strictly exclude `correct_answer`, `explanation`, and internal admin notes. |
| **SEC-03** | Server Authority | Timer calculation, expiration validation, and scoring are exclusively executed on the backend. |
| **SEC-04** | Session Security | JWT tokens signed with HMAC-SHA256 or asymmetric keys with appropriate expiry; stored in secure, HttpOnly, SameSite cookies or auth headers. |
| **SEC-05** | Anti-Cheating Telemetry | Collect and timestamp window blur, tab hide, and fullscreen departure events as audit indicators without disrupting assessment flow. |
| **SEC-06** | Rate Limiting | Protect `/api/v1/auth/*` against brute-force attacks and `/api/v1/attempts/*/answers` against request flooding. |

---

## 15. Scope Definition: V2 Core vs. Future

### 15.1 V2 Core Scope (Immediate Target)
- Complete Admin Question Bank (CRUD, markdown support, difficulty, tagging).
- Complete Test Builder (sequencing, duration, marks, negative marking, publish workflow).
- Fixed 3-identity Admin Authentication via environment variables.
- Student Registration, Login, and Profile Management.
- Assessment Delivery Engine with real-time answer saving and question navigation palette.
- Server-authoritative timer and auto-expiration processing.
- Deterministic Server-Side Scoring Engine.
- Student Result Scorecard and Historical Performance Log.
- Structured Audit Logging and Basic Telemetry Recording.

### 15.2 Future Scope (Post-V2 Core)
- External Single Sign-On (SSO) integration with main educational platform.
- Discord Bot bidirectional notifications and role synchronization.
- Automated Question Randomization and Dynamic Shuffling per Attempt.
- Question Pools (e.g., pick 10 random questions out of a 50-question pool).
- AI Question Generation, Distractor Drafting, and AI Rationale generation.
- Real-time Cohort Leaderboards and Percentile Rank Curves.
- Bulk Ingestion via XLSX/CSV parsing engines.
- Audio/Video WebRTC proctoring feeds.

---

## 16. Success and Acceptance Criteria

### 16.1 Success Criteria
1. **Zero Answer Key Leakage:** Verified via automated integration tests asserting no question payload contains correct answer fields prior to result publication.
2. **Deterministic Evaluation:** 100% mathematical accuracy across all positive, negative, and zero-mark permutations.
3. **Timer Tamper Resistance:** Client manipulation of local machine clock has zero impact on server expiration enforcement.
4. **Data Durability:** Every saved answer survives unexpected client refresh, network reconnection, and browser crashes.

### 16.2 Acceptance Criteria
- [ ] Admin can log in using pre-configured credentials and cannot register new admin accounts.
- [ ] Admin can assemble a test from the question bank and publish it.
- [ ] Student can register, view published tests, and begin an attempt.
- [ ] Student answers sync to the database and reload accurately upon browser refresh.
- [ ] Attempt cleanly closes when submitted or when the timer lapses.
- [ ] Generated scorecard accurately reflects positive gains, negative penalties, and net score.
