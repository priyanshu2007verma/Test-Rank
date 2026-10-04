# System Architecture: TestRank V2

**Document Identifier:** TR-ARCH-001  
**Status:** Approved Blueprint (Phase 0)  
**Classification:** Technical Architecture  
**Paradigm:** Clean Modular Monolith  

---

## 1. High-Level Architectural Overview

TestRank V2 is structured as a **Modular Monolith**. It pairs a modern Next.js client-facing application with an asynchronous FastAPI application service backed by a relational PostgreSQL database.

The architecture emphasizes **strict server authority**, **clear domain boundaries**, and **pragmatic simplicity**. It avoids distributed microservices, messaging brokers, or premature network hops, while enforcing clean internal module separation through explicit service interfaces and Data Transfer Objects (DTOs).

```
                                      CLIENT TIER
             ┌───────────────────────────────────────────────────────────┐
             │                   Next.js 14+ (App Router)                │
             │   ┌───────────────────────────┐ ┌───────────────────────┐ │
             │   │      Student Portal       │ │     Admin Console     │ │
             │   │  (Catalog, Exam Engine)   │ │ (Question Bank, Tests)│ │
             │   └─────────────┬─────────────┘ └───────────┬───────────┘ │
             └─────────────────┼───────────────────────────┼─────────────┘
                               │ HTTPS / JSON              │ HTTPS / JSON
                               ▼                           ▼
┌────────────────────────────────────────────────────────────────────────┐
│                              API GATEWAY                               │
│                         Reverse Proxy (Caddy / Nginx)                  │
│                     Routes /api/v1/* to Backend ASGI                   │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        BACKEND APPLICATION TIER                        │
│                         FastAPI (Modular Monolith)                     │
│                                                                        │
│   ┌────────────────────────────────────────────────────────────────┐   │
│   │                      API ROUTER LAYER                          │   │
│   │    /auth        /students       /tests        /questions       │   │
│   │    /attempts    /results        /analytics    /health          │   │
│   └───────────────────────────────┬────────────────────────────────┘   │
│                                   │ Dependency Injection (Pydantic)    │
│   ┌───────────────────────────────▼────────────────────────────────┐   │
│   │                     DOMAIN SERVICE LAYER                       │   │
│   │  ┌───────────────┐ ┌───────────────┐ ┌──────────────────────┐  │   │
│   │  │  AuthService  │ │QuestionService│ │     TestService      │  │   │
│   │  └───────────────┘ └───────────────┘ └──────────────────────┘  │   │
│   │  ┌───────────────┐ ┌───────────────┐ ┌──────────────────────┐  │   │
│   │  │AttemptService │ │ ScoringEngine │ │     AuditService     │  │   │
│   │  └───────────────┘ └───────────────┘ └──────────────────────┘  │   │
│   └───────────────────────────────┬────────────────────────────────┘   │
│                                   │ SQLAlchemy 2.0 Unit of Work        │
│   ┌───────────────────────────────▼────────────────────────────────┐   │
│   │                  PERSISTENCE REPOSITORY LAYER                  │   │
│   │   Users     Students    Questions    Tests    Attempts Results │   │
│   └───────────────────────────────┬────────────────────────────────┘   │
└───────────────────────────────────┼────────────────────────────────────┘
                                    │ SQL (Asyncpg / psycopg)
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                            DATA PERSISTENCE                            │
│                 PostgreSQL 15+ (Production Relational DB)              │
│                (SQLite supported for isolated local dev)               │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Architectural Boundaries

### 2.1 Frontend Boundary
- **Role:** Pure presentation, user interaction capture, optimistic UI updates, and candidate experience delivery.
- **Authority:** **Zero authority**. The frontend is treated as an untrusted client environment.
- **Responsibilities:**
  - Rendering responsive, distraction-free views.
  - Maintaining local input state and orchestrating periodic answer persistence to the backend.
  - Visual countdown synchronization against server-issued deadlines.
  - Capturing browser telemetry signals (blur, visibility changes, fullscreen transitions).
- **Constraints:**
  - The frontend never computes scores, determines remaining test validity, or validates answer keys.
  - The frontend never receives correct answers or explanatory rationales until an assessment is formally submitted, scored, and permitted by release policy.

### 2.2 API Boundary (`/api/v1/`)
- **Protocol:** RESTful HTTPS with JSON request/response payloads.
- **Contract Enforcement:** Strict Pydantic schemas validate all incoming requests and outgoing responses.
- **Versioning:** Standard URI prefixing (`/api/v1/`).
- **Standardized Response Envelope:**
  ```json
  {
    "success": true,
    "data": { ... },
    "error": null,
    "meta": {
      "timestamp": "2026-10-02T12:00:00Z",
      "request_id": "req_01h8z9k2..."
    }
  }
  ```
- **Error Normalization:** HTTP exceptions adhere to RFC 7807 problem details or standard structured JSON envelopes with machine-readable error codes.

### 2.3 Service Layer
- **Encapsulation:** The Service Layer houses all business logic, workflow orchestration, and domain rules.
- **Decoupling:** API route handlers are thin controllers responsible only for dependency injection, schema validation, and invoking the appropriate service methods. Route handlers never perform raw database queries or direct business calculations.
- **Transaction Management:** Database transactions are managed at the service boundary. Complex operations (such as test finalization and scoring) execute within atomic transaction blocks (`db.begin()`).

### 2.4 Database & Persistence Layer
- **ORM:** SQLAlchemy 2.0 using the modern 2.0-style declaration (`Mapped`, `mapped_column`, `select()`).
- **Engine Portability:** Production targets PostgreSQL 15+. Local test fixtures and lightweight development can utilize SQLite through standard SQLAlchemy dialect abstraction.
- **Migrations:** Alembic is the sole mechanism for database schema evolution. `Base.metadata.create_all()` is strictly forbidden in production.

---

## 3. Module Boundaries & Interactions

The backend is organized into discrete internal domain modules within a single codebase:

```
app/
├── modules/
│   ├── auth/          # Identity, JWT issuance, password hashing, admin validation
│   ├── question_bank/ # Question entities, taxonomies, options, solutions
│   ├── test_mgmt/     # Test authoring, scheduling, rules, publishing engine
│   ├── assessment/    # Active attempts, answer persistence, session heartbeats
│   ├── scoring/       # Evaluation algorithms, scorecard compilation
│   ├── results/       # Result retrieval, student transcripts, review views
│   └── audit/         # Immutable audit records, security telemetry logging
```

### Module Interaction Rules
1. **No Circular Dependencies:** A module may depend on lower-level modules (e.g., `assessment` depends on `test_mgmt` and `question_bank`), but lower modules never import higher modules.
2. **Data Transfer via Schemas:** Communication between modules across complex boundaries passes through validated Pydantic schemas or typed entity representations.
3. **Scoring Isolation:** The `scoring` module is a pure evaluation engine. It receives question answer keys and candidate submissions, returning an immutable evaluation model without directly mutating web session states.

---

## 4. Authentication & Authorization Boundaries

### 4.1 Authentication Boundary
- **Dual Authentication Vectors:**
  1. **Admin Authentication:** Validated against three pre-hashed administrative credentials loaded via environment variables (`ADMIN_1_USERNAME`, `ADMIN_1_PASSWORD_HASH`, etc.). Admin identities are never queried from public user tables, and no registration endpoint exists for admins.
  2. **Student Authentication:** Validated against hashed credentials (`argon2id`) stored in the `users` and `students` tables. Students authenticate via `/api/v1/auth/login`.
- **Token Delivery:** Stateless, signed JSON Web Tokens (JWT) containing `sub` (User ID), `role` (`ROLE_ADMIN` or `ROLE_STUDENT`), and `exp`. Tokens are transmitted via secure Authorization Bearer headers or HttpOnly cookies.

### 4.2 Authorization Boundary
- **Role-Based Access Control (RBAC):** Implemented via FastAPI dependency injection:
  - `get_current_active_user`: Validates token signature and user active status.
  - `require_admin`: Verifies `user.role == "ROLE_ADMIN"`.
  - `require_student`: Verifies `user.role == "ROLE_STUDENT"`.
- **Resource Ownership Guards:**
  - A student can only view or modify attempts where `attempt.student_id == current_user.student_id`.
  - Admin users can inspect all attempts across the platform.

---

## 5. Security & Assessment Integrity Boundary

### 5.1 Server-Authoritative Timer Architecture
```
Candidate Device                       FastAPI Server                          Database
       │                                     │                                     │
       │─── 1. POST /attempts/start ────────>│                                     │
       │                                     │─── 2. Calculate expires_at ────────>│
       │                                     │       (now + test.duration)         │
       │<── 3. Return attempt & expires_at ──│                                     │
       │                                     │                                     │
   [Local UI]                                │                                     │
 [Countdown]                                 │                                     │
       │                                     │                                     │
       │─── 4. PUT /attempts/{id}/answers ──>│                                     │
       │       (Answer selection)            │─── 5. Check now() <= expires_at ───>│
       │                                     │       (If valid, persist answer)    │
       │<── 6. 200 OK (Persisted) ───────────│                                     │
       │                                     │                                     │
       │─── 7. Attempt to submit after exp ─>│                                     │
       │                                     │─── 8. Reject: Attempt Expired ─────>│
       │<── 9. 403 Forbidden / Auto-Submit ──│                                     │
```

- When an attempt begins, the server records `started_at = clock.utcnow()` and `expires_at = started_at + test.duration`.
- Any incoming answer payload is evaluated against the server's current timestamp. If `clock.utcnow() > expires_at + GRACE_PERIOD` (e.g., 5-second network buffer), the update is rejected, and the attempt is locked.
- Local clock manipulation by a candidate has no bearing on server expiration.

### 5.2 Zero-Knowledge Question Delivery
- When questions are serialized for an active test session, the backend uses a dedicated schema: `CandidateQuestionResponse`.
- This schema strips `correct_answer`, `explanation`, and internal admin tagging.
- Automated regression tests guarantee that these fields are never serialized into student payloads during an active attempt.

---

## 6. Deployment Architecture

TestRank V2 is packaged and deployed as two primary application containers/processes alongside a managed relational database:

```
┌────────────────────────────────────────────────────────────────────────┐
│                           PRODUCTION HOST                              │
│                                                                        │
│   ┌────────────────────────────────────────────────────────────────┐   │
│   │             Edge Ingress / Reverse Proxy (Port 443)            │   │
│   │             Handles SSL Termination, Static Caching            │   │
│   └───────────────┬────────────────────────────────┬───────────────┘   │
│                   │                                │                   │
│   Routing: /api/* │                                │ Routing: /*       │
│                   ▼                                ▼                   │
│   ┌───────────────────────────────┐  ┌─────────────────────────────┐   │
│   │    FastAPI Application Node   │  │   Next.js Application Node  │   │
│   │     (Uvicorn ASGI Workers)    │  │       (Node.js Server)      │   │
│   │           Port: 8000          │  │          Port: 3000         │   │
│   └───────────────┬───────────────┘  └─────────────────────────────┘   │
│                   │                                                    │
│                   │ Connection Pool (SQLAlchemy + asyncpg)             │
│                   ▼                                                    │
│   ┌────────────────────────────────────────────────────────────────┐   │
│   │                      PostgreSQL 15+ Engine                     │   │
│   │                      Port: 5432 (Internal)                     │   │
│   └────────────────────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 7. Observability & Telemetry Architecture

### 7.1 Structured Application Logging
- Backend uses Python's standard `logging` with a JSON formatter in production (standard human-readable formatting in local development).
- Every HTTP request generates an access record containing: `request_id`, `client_ip`, `user_id` (if authenticated), `method`, `path`, `status_code`, and `duration_ms`.

### 7.2 System Health Probes
- `GET /api/v1/health`: Basic process liveness probe. Returns 200 if the ASGI event loop is responsive.
- `GET /api/v1/ready`: Readiness probe. Executes a lightweight database ping (`SELECT 1`) to ensure connection pool viability before accepting incoming traffic.

### 7.3 Security & Attempt Telemetry
- Client browser state shifts (e.g., `window.onblur`, `document.visibilitychange`, fullscreen cancellations) are captured by the frontend and transmitted to `/api/v1/attempts/{id}/telemetry`.
- Telemetry events are stored as diagnostic metadata attached to the attempt for administrative review, but do not automatically terminate an exam (preventing false-positive disruptions).

---

## 8. Current V2 vs. Future Architecture Matrix

| Architectural Dimension | Current V2 Core Architecture | Future Architecture (Post-V2) |
| :--- | :--- | :--- |
| **System Topology** | Modular Monolith (FastAPI + Next.js) | Modular Monolith with External Integration Webhooks |
| **Admin Identity** | 3 Fixed Identities via Environment Hashes | Centralized SSO / SAML / OIDC Integration |
| **Student Identity** | Native Database User / Student Profiles | Unified Cross-Platform Auth / Discord OAuth2 Link |
| **Assessment Shuffling**| Deterministic Sequential Question Ordering | Dynamic Randomization & Per-Candidate Question Pools |
| **Evaluation Type** | Objective Multiple-Choice (A, B, C, D) | Mixed Objective + Free Text + Code Execution Stubs |
| **AI Capabilities** | None (Core testing engine is 100% deterministic)| AI Question Ingestion, Distractor Review, AI Explanations |
| **Notification Engine** | None / In-App Direct Status | Multi-Channel Notifications (Discord Bot, Email, Push) |
| **Scalability Target** | Single PostgreSQL node, 500+ concurrent takers | Read Replicas, Redis Caching for Hot Test Sessions |

---

## 9. Phase 7 — Analytics & Performance Intelligence Architecture

### 9.1 Architectural Principles
- **Authoritative Ground Truth**: `Result` entity is the sole authoritative source of truth for evaluation scoring, percentages, counts, and completion durations. Analytics does not introduce secondary scoring rules or independently re-evaluate answer keys.
- **Strict Role Isolation**: Candidate endpoints derive candidate identity from the cryptographically verified session token, eliminating candidate ID manipulation and IDOR attacks. Administrative endpoints enforce `ROLE_ADMIN` RBAC.
- **SQL Aggregation Engine**: All metrics (averages, distributions, accuracy, completion rates) are computed using native ANSI SQL aggregate functions (`COUNT`, `AVG`, `SUM`, `MIN`, `MAX`, `CASE`) directly on the database engine. No Redis cache or secondary analytics database is required.
- **Deterministic Score Bucketing**: Score distributions are categorized into 10 deterministic percentage bins (0–9%, 10–19%, ..., 90–100%) with explicit boundary rules (upper-bound inclusive on the 90–100% bin).
- **Candidate-Safe DTOs**: Solution keys and administrative question metadata are strictly filtered out of student analytics responses.

---

## 10. Phase 8 — Admin Control Plane & Operations Architecture

### 10.1 Control Plane Structure & Responsibilities
Phase 8 formalizes the complete administrative control plane across six core domains:
1. **Operational Command Center**: Real-time counter metrics, recent attempt activity streams, and latest authoring states.
2. **Candidate Lifecycle Governance**: Account activation/deactivation, candidate search, and comprehensive attempt audit records.
3. **Assessment Operations & Scheduling**: Authoritative test lifecycle management (Draft $\to$ Published $\to$ Closed), scheduling enforcement, and candidate submission tracking.
4. **Attempt Inspection**: Deep-dive session audit displaying question-level interactions via outer joins preserving unattempted questions without mutating exam state.
5. **Authoritative Evaluation Records**: Immutable `Result` table inspection displaying scores, accuracy, and response breakdowns without secondary recalculations.
6. **Immutable Governance & Diagnostic Audit**: Append-only audit trail logging administrative mutations with automatic secret sanitization alongside read-only platform configuration diagnostics.

### 10.2 Security & Invariant Enforcement
- **Fixed-Identity Architecture Preserved**: Administrative identities are fixed at configuration time (`admin_alpha`, `admin_beta`, `admin_gamma`). The control plane provides zero pathways for dynamic administrator generation or privilege escalation.
- **Zero Secret Exposure**: Platform diagnostics mask all password hashes, JWT signing keys, and session cookies. Audit metadata serializers recursively scrub credential fields.
- **Single Authoritative Scoring Source**: Scoring logic resides strictly within `ScoringEngine`. Admin operation screens view results and attempt answers without mutating or re-evaluating candidate submissions.
- **Zero Schema Migrations**: All administrative queries and aggregations leverage existing SQLAlchemy 2.0 async models (`User`, `Student`, `Test`, `TestQuestion`, `Attempt`, `AttemptAnswer`, `Result`, `AuditLog`).

---

## 11. Phase 9 — Advanced Assessment, Engagement & Security Architecture

### 11.1 Dynamic Question Pools & Deterministic Sampling
- **Entities**: `TestPool` represents reusable selection rules (subject, topic, difficulty, tags, select_count, sequence_order).
- **Attempt Question Mapping**: `AttemptQuestion` stores the exact deterministic ordered set of questions sampled or shuffled for an attempt.
- **Pre-Publish Validation**: Tests configured with pools cannot be published until all pools are verified to have sufficient matching Question Bank items (`select_count <= eligible_active_questions`).

### 11.2 Authoritative Scoring Invariant
- **No Secondary Scoring Engine**: Evaluations continue to execute strictly through `ScoringService.evaluate`.
- **Submission Idempotency**: Repeat submissions on already terminal attempts return the existing `Result` without recalculating scores or altering submission timestamps.
- **Integrity Signals**: Attempts to mutate answers past expiry or submit answers for questions not assigned to an attempt are rejected with HTTP 400/409 and log immutable `SECURITY_SIGNAL_%` audit logs.

### 11.3 Multi-Policy Deterministic Leaderboards
- **Ranking Hierarchy**: 1. `percentage` DESC, 2. `total_score` DESC, 3. `time_taken_seconds` ASC, 4. `submitted_at` ASC, 5. `attempt_id` ASC.
- **Visibility Control**: Handled at query time (`IMMEDIATE`, `DEFERRED`, `NEVER`).

### 11.4 Candidate Notifications
- **Event-Driven Lifecycle**: Submission creates an internal `Notification` entity linked to the candidate user account.
- **Zero Cross-User Leakage**: All notification operations enforce user ownership at the database query level.


