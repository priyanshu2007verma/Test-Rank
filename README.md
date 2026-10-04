# TestRank V2

> **High-Integrity Online Assessment & Evaluation Platform**  
> **Current Status:** `PRODUCTION READINESS SPRINT (P0 → P2 HARDENED — CONTROLLED BETA READY)` (Greenfield Project)

---

## 1. What is TestRank V2?

**TestRank V2** is a serious, production-grade online assessment and evaluation platform engineered for rigorous academic and technical testing. It is built to support weekly tests, standardized mock examinations, practice drills, sectional evaluations, and full-length competitive exams with uncompromising integrity.

TestRank V2 is **not** a basic quiz toy, an informal form builder, or a quick CRUD script. It is architected from first principles as an independently deployable service capable of scaling autonomously or integrating seamlessly into a broader educational platform.

---

## 2. Core Architectural Philosophy

- **Absolute Server Authority:** Timers, expirations, answer validations, and scoring calculations execute exclusively on the backend. The client frontend is treated as an untrusted presentation layer.
- **Zero-Knowledge Delivery:** Candidate question payloads are strictly stripped of answer keys, rationales, and internal scoring parameters during active test sessions.
- **Modular Monolith:** Built as a clean, cohesive modular monolith (FastAPI + Next.js + PostgreSQL) that avoids the operational overhead, network latency, and distributed transaction complexity of premature microservices.
- **Stable, Boring Technology:** Engineered with proven, robust tools (Python 3.11+, FastAPI, SQLAlchemy 2.0, PostgreSQL, Next.js 15+, React 19, TypeScript, Tailwind CSS).
- **Greenfield Foundation:** 100% clean implementation. No legacy code, assets, or architectures migrated from TestRank V1.

---

## 3. Technology Stack

| Layer | Technology | Primary Rationale |
| :--- | :--- | :--- |
| **Backend API** | Python 3.11+ / FastAPI | High asynchronous I/O performance, Pydantic type validation, automatic OpenAPI specs |
| **Persistence** | PostgreSQL 15+ / SQLAlchemy 2.0 | ACID compliance, JSONB telemetry storage, row-level locking, Alembic migrations |
| **Database Migrations** | Alembic (Async) | Strict migration management; production never relies on `create_all` |
| **Web Frontend** | Next.js 15+ (App Router) / React 19 | Hybrid server/client rendering, fast static catalog views, reactive exam delivery |
| **Client Language** | TypeScript | Strict end-to-end typing matching backend schemas, preventing runtime exceptions |
| **Styling & UI** | Tailwind CSS / Custom Design Tokens | Distraction-free, minimal, high-contrast, accessible (WCAG 2.1 AA) ergonomics |
| **Testing & Quality** | Pytest, Ruff, Black, ESLint, Prettier | Automated regression tests (137 tests passing), static type verification, and formatting enforcement |

---

## 4. Repository Structure

```
TestRank-V2/
├── backend/                          # FastAPI Modular Monolith
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                   # Application entrypoint & middleware
│   │   ├── config.py                 # Pydantic Settings & environment variables
│   │   ├── database.py               # SQLAlchemy async engine & session maker
│   │   ├── models/                   # SQLAlchemy 2.0 ORM entities
│   │   │   ├── __init__.py
│   │   │   ├── user.py               # User and Student models
│   │   │   ├── question.py           # Question model with check constraints
│   │   │   ├── test.py               # Test and TestQuestion models & enums
│   │   │   ├── attempt.py            # Attempt, AttemptAnswer, Result models & AttemptStatus enum
│   │   │   └── audit.py              # AuditLog model
│   │   ├── schemas/                  # Pydantic DTO request/response schemas
│   │   │   ├── __init__.py
│   │   │   ├── envelope.py           # Standard ApiResponse & ApiError envelopes
│   │   │   ├── auth.py               # Authentication and identity schemas
│   │   │   ├── question.py           # Question admin & isolated candidate schemas
│   │   │   ├── test.py               # Test Admin, Questions, and Candidate DTOs
│   │   │   └── attempt.py            # Attempt candidate DTOs, answers, submit, ResultResponse
│   │   ├── services/                 # Domain logic & transactional services
│   │   │   ├── __init__.py
│   │   │   ├── auth_service.py       # Student & Admin auth workflows
│   │   │   ├── question_service.py   # Question Bank CRUD, filtering & duplication
│   │   │   ├── test_service.py       # Test Management, composition & lifecycle
│   │   │   ├── scoring_service.py    # Pure, deterministic evaluation & scoring engine
│   │   │   └── attempt_service.py    # Transactional attempt lifecycle & delivery orchestration
│   │   ├── routes/                   # API route handlers (/api/v1/*)
│   │   │   ├── __init__.py
│   │   │   ├── health.py             # Liveness & readiness probes
│   │   │   ├── auth.py               # Registration, login, me, logout, csrf
│   │   │   ├── questions.py          # Question bank CRUD (/questions, /admin/questions)
│   │   │   ├── tests_admin.py        # Admin test management (/api/v1/admin/tests)
│   │   │   ├── tests_candidate.py    # Candidate test catalog & detail (/api/v1/tests)
│   │   │   └── attempts.py           # Assessment delivery (/tests/{id}/attempts, /attempts, /results)
│   │   ├── security/                 # Password hashing, JWTs, Double-Submit CSRF, RBAC
│   │   │   ├── __init__.py
│   │   │   ├── hashing.py            # Argon2id password hasher
│   │   │   ├── tokens.py             # JWT issuance and decoding
│   │   │   ├── dependencies.py       # require_admin, require_student RBAC
│   │   │   └── csrf.py               # Double-Submit Cookie CSRF middleware & validator
│   │   └── utils/                    # Logging, formatters, helpers
│   │       ├── __init__.py
│   │       └── logger.py             # Structured JSON & contextual logging
│   ├── alembic/                      # Database migration scripts
│   │   ├── versions/                 # Versioned migration revisions
│   │   ├── env.py                    # Async migration environment
│   │   └── script.py.mako            # Migration template
│   ├── tests/                        # Automated pytest suite (137 tests passing, 0 failures)
│   │   ├── __init__.py
│   │   ├── conftest.py               # Async test client & fixtures
│   │   ├── test_health.py            # Liveness, readiness & trace tests
│   │   ├── test_config.py            # Environment settings tests
│   │   ├── test_errors.py            # Error sanitization & envelope tests
│   │   ├── test_auth.py              # Identity, registration, login & admin tests
│   │   ├── test_csrf.py              # Double-Submit CSRF protection tests
│   │   ├── test_questions_crud.py    # Question Bank creation, retrieval, update, delete
│   │   ├── test_questions_query.py   # Question Bank filtering, search, pagination, sort
│   │   ├── test_questions_security.py# Answer-key isolation & RBAC permission tests
│   │   ├── test_tests_crud.py        # Test creation, retrieval, update, delete
│   │   ├── test_tests_questions.py   # Question attachment, override, sequence & reorder
│   │   ├── test_tests_lifecycle.py   # State machine, publish validation & closing
│   │   ├── test_tests_security.py    # RBAC enforcement, zero-knowledge candidate isolation
│   │   ├── test_attempts_creation.py # Attempt initiation, scheduling windows & timer calculation
│   │   ├── test_attempts_answers.py  # Answer save, clear, review marker & upsert idempotency
│   │   ├── test_attempts_timer_expiry.py # Authoritative timer cutoff & on-access auto-finalization
│   │   ├── test_attempts_scoring.py  # Pure ScoringService & API end-to-end scoring evaluation
│   │   ├── test_attempts_submission.py# Idempotent submission & post-submission immutability
│   │   └── test_attempts_security.py # Candidate IDOR isolation, zero-knowledge & deferred visibility
│   ├── alembic.ini                   # Alembic configuration
│   ├── requirements.txt              # Pinned backend dependencies
│   ├── pyproject.toml                # Project metadata, Ruff, Black, Pytest config
│   └── .env.example                  # Backend environment variable template
│
├── frontend/                         # Next.js 15+ Application
│   ├── src/
│   │   ├── app/                      # Next.js App Router (pages and layouts)
│   │   │   ├── layout.tsx            # Root HTML layout & fonts
│   │   │   └── page.tsx              # Foundational shell landing view
│   │   ├── components/               # Atomic UI primitives
│   │   ├── features/                 # Domain feature slices
│   │   │   ├── auth/                 # Auth hooks, context & forms
│   │   │   ├── questions/            # Question types & API service client
│   │   │   ├── tests/                # Test management & candidate types & client
│   │   │   └── attempts/             # Assessment attempt contracts & API client service
│   │   ├── layouts/                  # Shell wrappers (student, admin, exam)
│   │   ├── lib/                      # Utilities & API client
│   │   │   ├── api-client.ts         # Typed fetch wrapper with ApiResponse parsing
│   │   │   └── auth/                 # CSRF & token helpers
│   │   ├── hooks/                    # Custom React hooks (Phase 2+)
│   │   └── styles/                   # Stylesheets & CSS tokens
│   │       └── globals.css           # Tailwind directives and CSS variables
│   ├── public/                       # Static public assets
│   ├── package.json                  # Frontend dependencies and scripts
│   ├── tsconfig.json                 # TypeScript compiler configuration
│   ├── next.config.mjs               # Next.js build configuration
│   ├── tailwind.config.ts            # Tailwind CSS design system tokens
│   ├── postcss.config.mjs            # PostCSS configuration
│   ├── .eslintrc.json                # ESLint configuration
│   ├── .prettierrc                   # Prettier formatting rules
│   └── .env.example                  # Frontend environment variable template
│
├── docs/                             # Complete System Architecture & Specifications
│   ├── product-spec.md               # Complete functional & non-functional requirements
│   ├── architecture.md               # Modular monolith system architecture
│   ├── database-design.md            # Relational database models and constraints
│   ├── api.md                        # RESTful API interface contracts
│   ├── security.md                   # Security, threat model & anti-cheat specifications
│   ├── frontend-architecture.md      # Next.js & test-taking client architecture
│   ├── design-system.md              # UI tokens, components, and accessibility rules
│   ├── deployment.md                 # DevOps, Docker, PostgreSQL, and operational guide
│   ├── architecture-decisions.md     # 15 Architecture Decision Records (ADRs)
│   └── phase-1-plan.md               # Execution blueprint for Phase 1
│
├── docker-compose.yml                # Local development PostgreSQL service
├── .editorconfig                     # Consistent editor formatting rules
├── .gitignore                        # Git ignore patterns
└── README.md
```

---

## 5. Architectural Documentation Index

The complete Phase 0 architectural blueprint is documented in detail within the `docs/` directory:

1. [Product Specification (`docs/product-spec.md`)](docs/product-spec.md) — Product vision, user roles, feature map, lifecycles, and acceptance criteria.
2. [System Architecture (`docs/architecture.md`)](docs/architecture.md) — Layered modular monolith topology, boundaries, and telemetry architecture.
3. [Database Design (`docs/database-design.md`)](docs/database-design.md) — Entity-relationship models, tables, indexes, constraints, and lifecycle states.
4. [API Contract (`docs/api.md`)](docs/api.md) — Endpoint specifications, Pydantic DTO contracts, and zero-leakage payload verification.
5. [Security Architecture (`docs/security.md`)](docs/security.md) — Fixed 3-admin identity model, Argon2id, server authority, and anti-cheat telemetry.
6. [Frontend Architecture (`docs/frontend-architecture.md`)](docs/frontend-architecture.md) — Next.js App Router, feature-sliced design, and test-taking UI sync engine.
7. [Design System (`docs/design-system.md`)](docs/design-system.md) — Minimalist typographic scale, slate color tokens, question palette states, and WCAG 2.1 AA rules.
8. [Deployment Architecture (`docs/deployment.md`)](docs/deployment.md) — Local development, Docker, PostgreSQL pooling, health probes, and domain strategies.
9. [Architecture Decision Records (`docs/architecture-decisions.md`)](docs/architecture-decisions.md) — 15 formalized ADRs detailing decisions, reasons, tradeoffs, and future paths.
10. [Phase 1 Execution Plan (`docs/phase-1-plan.md`)](docs/phase-1-plan.md) — Phased blueprint for foundational repository, backend, frontend, and database scaffolding.

---

## 6. Development Setup & Commands

### Prerequisites
- Python 3.11+
- Node.js 18+ (Node 20+ / 22+ recommended)
- Docker (optional, for local PostgreSQL instance)

---

### Backend Setup

1. **Navigate to backend and create virtual environment:**
   ```bash
   cd backend
   python -m venv .venv
   # Windows:
   .venv\Scripts\activate
   # Linux/macOS:
   source .venv/bin/activate
   ```

2. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

3. **Configure environment:**
   ```bash
   cp .env.example .env
   ```

4. **Run database migrations:**
   ```bash
   alembic upgrade head
   ```

5. **Start development server:**
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```
   API interactive documentation available at: `http://localhost:8000/docs`

6. **Run backend tests:**
   ```bash
   pytest -v
   ```

7. **Run backend linting & formatting checks:**
   ```bash
   ruff check .
   black --check .
   ```

---

### Frontend Setup

1. **Navigate to frontend and install dependencies:**
   ```bash
   cd frontend
   npm install
   ```

2. **Configure environment:**
   ```bash
   cp .env.example .env.local
   ```

3. **Start development server:**
   ```bash
   npm run dev
   ```
   Application accessible at: `http://localhost:3000`

4. **Run production build:**
   ```bash
   npm run build
   ```

5. **Run frontend linting:**
   ```bash
   npm run lint
   ```

6. **Run formatting verification:**
   ```bash
   npm run format:check
   ```

---

### Local Database Setup (Docker)

To launch the local development PostgreSQL instance:
```bash
docker compose up -d
```
Connection URL: `postgresql+asyncpg://testrank:testrank_dev_password@localhost:5432/testrank_v2`

---

## 7. Health & Readiness Probes

| Endpoint | Method | Expected HTTP Status | Description |
| :--- | :---: | :---: | :--- |
| `/api/v1/health` | `GET` | `200 OK` | Liveness probe confirming ASGI loop is responsive. |
| `/api/v1/ready` | `GET` | `200 OK` / `503 Unavailable` | Readiness probe confirming database connectivity via `SELECT 1`. |

All probe responses follow the standardized `ApiResponse` envelope with request correlation metadata (`request_id` and UTC `timestamp`).

---

## 8. Authentication & Identity Endpoints (Phase 2 & 2.1 Hardened)

| Endpoint | Method | Role | CSRF Protection | Description |
| :--- | :---: | :---: | :---: | :--- |
| `/api/v1/auth/register` | `POST` | Public | None (Entrypoint) | Student registration (creates User + Student, sets `tr_session` & `tr_csrf`). |
| `/api/v1/auth/login` | `POST` | Public | None (Entrypoint) | Student login (sets `tr_session` HttpOnly cookie & `tr_csrf` cookie). |
| `/api/v1/auth/admin/login` | `POST` | Public | None (Entrypoint) | Admin login (validates 3 fixed identities, sets `tr_session` & `tr_csrf`). |
| `/api/v1/auth/csrf` | `GET` | Public | Exempt (Safe Method) | Issues/retrieves CSRF token and sets `tr_csrf` cookie. |
| `/api/v1/auth/me` | `GET` | Authenticated | Exempt (Safe Method) | Returns current profile (StudentProfile or AdminProfile). |
| `/api/v1/auth/logout` | `POST` | Authenticated | Enforced if Cookie-auth | Clears `tr_session` & `tr_csrf` cookies and records audit log. |

### Browser Security & CSRF Strategy
- **HttpOnly Session Cookies:** Browser authentication relies exclusively on `tr_session` (`HttpOnly=True`, `SameSite=Lax`, `Secure` in production). Token storage in `localStorage` or `sessionStorage` has been eliminated to prevent XSS exfiltration.
- **Double-Submit CSRF Protection:** All mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) authenticated via session cookies must present an `X-CSRF-Token` header matching the `tr_csrf` cookie. Safe methods (`GET`, `HEAD`, `OPTIONS`) and programmatic Bearer token requests bypass CSRF checks.

---

## 9. Question Bank Endpoints (Phase 3 Engine)

All Question Bank endpoints are dual-mounted at `/api/v1/questions` and `/api/v1/admin/questions` and require administrative privileges (`ROLE_ADMIN`). Non-admin and unauthenticated requests are strictly rejected with `403 Forbidden` and `401 Unauthorized`.

| Endpoint | Method | Role | CSRF Protection | Description |
| :--- | :---: | :---: | :---: | :--- |
| `/api/v1/questions` | `GET` | Admin | Exempt (Safe Method) | List questions with pagination, search, topic/subject/difficulty/status filters, tag search, and sorted ordering. |
| `/api/v1/questions/{id}` | `GET` | Admin | Exempt (Safe Method) | Retrieve full question details including options, correct answer, scoring weights, and explanation. |
| `/api/v1/questions` | `POST` | Admin | Enforced if Cookie-auth | Create a new question with options A-D, answer key validation, taxonomy, marks, and audit logging. |
| `/api/v1/questions/{id}` | `PUT` | Admin | Enforced if Cookie-auth | Update question fields with strict schema validation and audit logging. |
| `/api/v1/questions/{id}/duplicate` | `POST` | Admin | Enforced if Cookie-auth | Clones an existing question with `(Copy)` suffix for fast authoring. |
| `/api/v1/questions/{id}` | `DELETE` | Admin | Enforced if Cookie-auth | Soft-archives question (`status='ARCHIVED'`) by default, or hard-deletes if `?permanent=true`. |

### Zero-Knowledge Answer-Key Isolation
- Candidate question payloads (`QuestionCandidateResponse`) strictly exclude `correct_answer`, `explanation`, and internal admin metadata.
- Automated regression suite (`test_questions_security.py`) enforces schema isolation, preventing answer keys or pedagogical explanations from ever appearing in student-facing response objects.

---

## 10. Test Management Endpoints (Phase 4A Engine)

### Admin Test Operations (`/api/v1/admin/tests`)
Requires administrative privileges (`ROLE_ADMIN`). Non-admin and unauthenticated requests are strictly rejected with `403 Forbidden` and `401 Unauthorized`.

| Endpoint | Method | Role | CSRF Protection | Description |
| :--- | :---: | :---: | :---: | :--- |
| `/api/v1/admin/tests` | `POST` | Admin | Enforced if Cookie-auth | Create draft test with scheduling, durations, negative marking rules, and visibility. |
| `/api/v1/admin/tests` | `GET` | Admin | Exempt (Safe Method) | List tests with pagination, subject, difficulty, and status filters, and sorting. |
| `/api/v1/admin/tests/{id}` | `GET` | Admin | Exempt (Safe Method) | Retrieve full test details, question count, max marks, and ordered question list. |
| `/api/v1/admin/tests/{id}` | `PATCH` | Admin | Enforced if Cookie-auth | Update test properties (allowed only in `DRAFT` status). |
| `/api/v1/admin/tests/{id}` | `DELETE` | Admin | Enforced if Cookie-auth | Soft-close test by default, or permanent deletion if `?permanent=true` and in `DRAFT`. |
| `/api/v1/admin/tests/{id}/questions` | `POST` | Admin | Enforced if Cookie-auth | Attach question from Question Bank with optional marks overrides and sequence positioning. |
| `/api/v1/admin/tests/{id}/questions` | `GET` | Admin | Exempt (Safe Method) | Retrieve all questions attached to a test in sequential order. |
| `/api/v1/admin/tests/{id}/questions/{tq_id}` | `PATCH` | Admin | Enforced if Cookie-auth | Update mark overrides or reposition question within test sequence. |
| `/api/v1/admin/tests/{id}/questions/{tq_id}` | `DELETE` | Admin | Enforced if Cookie-auth | Remove question from test and automatically compact remaining questions to contiguous 1..N. |
| `/api/v1/admin/tests/{id}/questions/reorder` | `POST` | Admin | Enforced if Cookie-auth | Atomically reorder all questions via question UUID sequence list. |
| `/api/v1/admin/tests/{id}/publish` | `POST` | Admin | Enforced if Cookie-auth | Authoritatively validate test rules and transition status from `DRAFT` to `PUBLISHED`. |
| `/api/v1/admin/tests/{id}/close` | `POST` | Admin | Enforced if Cookie-auth | Transition test from `PUBLISHED` to `CLOSED`. |

### Candidate Test Catalog & Views (`/api/v1/tests`)
Accessible to authenticated students and admins. Strictly enforces zero-knowledge answer isolation and state filtering.

| Endpoint | Method | Role | Description |
| :--- | :---: | :---: | :--- |
| `/api/v1/tests` | `GET` | Student/Admin | List only `PUBLISHED` tests. Computes `is_available` based on server time window. |
| `/api/v1/tests/{id}` | `GET` | Student/Admin | Candidate test detail view. Physically excludes `correct_answer`, `explanation`, and internal admin metadata. Returns 404 for non-published tests. |

---

## 11. Current Phase Status

> **PHASE 4A (TEST MANAGEMENT DOMAIN) COMPLETE.**  
> - `Test` and `TestQuestion` domain models with check constraints (`chk_tests_duration`, `chk_tests_status`, `chk_tests_difficulty`, `chk_tests_result_vis`, `chk_tests_ranking_vis`, `chk_tests_schedule`, `chk_test_questions_seq`) and unique constraints (`uq_test_questions_test_seq`, `uq_test_questions_test_question`).
> - Reversible Alembic migration `4a7f29b01c3e_create_test_and_test_question_tables` applied and verified with downgrade/upgrade tests.
> - Transactional Test service with question attachment, mark overrides, automatic contiguous resequencing ($1..N$), atomic question reordering, and dynamic metrics recalculation (`question_count`, `max_marks`).
> - Pre-publish validation engine verifying title length, duration, non-empty questions, active question status, positive marks, contiguous sequences, and future schedule bounds.
> - Candidate zero-knowledge DTO serialization strictly stripping answer keys and rationales, with 404 isolation for non-published tests.
> - Admin test REST APIs (`/api/v1/admin/tests/*`) and Candidate test APIs (`/api/v1/tests/*`).
> - Frontend TypeScript contracts and API client service (`src/features/tests/`).
> - Comprehensive test suite of **104 automated tests passing** (78 Phase 1–3 tests + 26 Phase 4A tests).
> - Code formatting and linting verified with Ruff, Black, ESLint, and Prettier; Next.js production build succeeded.

**Next Milestone:** **Phase 4B — Attempt Lifecycle & Assessment Delivery Engine** (Candidate attempt sessions, heartbeats, server-authoritative timers, and submission scoring engine).
