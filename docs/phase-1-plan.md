# Phase 1 Execution Plan: Foundation & Scaffolding

**Document Identifier:** TR-PLAN-001  
**Status:** Approved Blueprint (Phase 0)  
**Classification:** Engineering Roadmap  
**Phase State:** PENDING APPROVAL (DO NOT EXECUTE IN PHASE 0)  

---

## 1. Objective of Phase 1

The objective of **Phase 1** is to establish the complete, runnable development foundation for TestRank V2. It will implement the skeleton backend and frontend environments, wire up database connectivity, configure Alembic migrations, establish structured logging, and implement basic health probes.

> **CRITICAL DIRECTIVE:** Phase 1 focuses purely on infrastructure, configurations, and core connectivity. **No domain business logic, test-taking engines, or production authentication handlers will be built in Phase 1.**

---

## 2. Phase 1 Milestones & Work Breakdown

```
Phase 1: Foundation Setup
├── Milestone 1.1: Repository Structure & Shared Tooling
├── Milestone 1.2: Backend Core Scaffolding
├── Milestone 1.3: Database & Alembic Migration Foundation
├── Milestone 1.4: Frontend Scaffolding & Design Tokens
└── Milestone 1.5: Automated Verification & Health Checks
```

---

### Milestone 1.1: Repository Structure & Shared Tooling
1. **Target Directory Structure Scaffolding:**
   Create empty folders and placeholder configuration files according to the standard target architecture:
   - `backend/`
   - `frontend/`
   - `docs/`
2. **Version Control & Quality Config:**
   - Root `.gitignore` configured for Python (`__pycache__`, `.venv`, `.pytest_cache`), Node (`node_modules`, `.next`), and environment files (`.env`).
   - `.editorconfig` enforcing UTF-8, 2-space indentation for web files, 4-space indentation for Python.
   - Setup code formatters and linters (`ruff` and `black` for Python; `eslint` and `prettier` for TypeScript).

---

### Milestone 1.2: Backend Core Scaffolding
1. **Dependency Definition:**
   Create `backend/requirements.txt` containing stable, pinned versions:
   - `fastapi`
   - `uvicorn[standard]`
   - `pydantic-settings`
   - `sqlalchemy>=2.0.0`
   - `asyncpg`
   - `aiosqlite` (for lightweight local testing)
   - `alembic`
   - `argon2-cffi`
   - `python-jose[cryptography]`
   - `pytest` & `pytest-asyncio`
   - `httpx` (for test client)
2. **Application Bootstrap (`backend/app/main.py`):**
   - Initialize `FastAPI` instance with title `"TestRank V2 Assessment API"`.
   - Mount CORS middleware referencing `config.settings.ALLOWED_ORIGINS`.
   - Register root router under prefix `/api/v1`.
3. **Configuration System (`backend/app/config.py`):**
   - Implement `Settings` class using `pydantic_settings.BaseSettings`.
   - Define variables: `ENVIRONMENT`, `DATABASE_URL`, `SECRET_KEY`, `ADMIN_1_USERNAME`, `ADMIN_1_PASSWORD_HASH`, etc.
   - Generate template `backend/.env.example`.
4. **Structured Logging (`backend/app/utils/logger.py`):**
   - Configure Python `logging` to output JSON in production and readable colored text in development.
5. **System Health Endpoints (`backend/app/routes/health.py`):**
   - `GET /api/v1/health`: Returns `{"status": "ok", "version": "2.0.0"}`.
   - `GET /api/v1/ready`: Performs database ping and returns readiness state.

---

### Milestone 1.3: Database & Migration Foundation
1. **Session & Engine Factory (`backend/app/database.py`):**
   - Configure asynchronous SQLAlchemy engine using `create_async_engine()`.
   - Configure `async_sessionmaker` for scoped session injection.
   - Implement declarative base `Base(DeclarativeBase)`.
2. **Alembic Initialization:**
   - Initialize `backend/alembic/` configuration.
   - Update `alembic/env.py` to import `Base.metadata` and resolve async connections.
   - Verify generation of empty initial migration (`alembic revision -m "init_baseline"`).

---

### Milestone 1.4: Frontend Scaffolding & Design Tokens
1. **Next.js Project Initialization:**
   - Scaffold Next.js 14+ App Router project in `frontend/` with TypeScript and Tailwind CSS.
2. **Tailwind Design System Tokens (`frontend/tailwind.config.js`):**
   - Inject color tokens defined in `docs/design-system.md` (`surface-canvas`, `border-subtle`, palette states).
   - Configure custom font families (`Inter`, `JetBrains Mono`).
3. **Core Scaffolding:**
   - `frontend/src/app/layout.tsx`: Root layout with font imports and basic meta tags.
   - `frontend/src/app/page.tsx`: Minimal status landing view.
   - `frontend/src/lib/api-client.ts`: Typed fetch wrapper stub pointing to `NEXT_PUBLIC_API_URL`.
   - `frontend/.env.example`: Documenting `NEXT_PUBLIC_API_URL`.

---

### Milestone 1.5: Automated Verification & Health Checks
1. **Backend Integration Test:**
   - Write `backend/tests/test_health.py` validating that `GET /api/v1/health` returns status code `200`.
   - Validate that settings load cleanly from mock environment variables.
2. **Frontend Build Verification:**
   - Execute `npm run build` in `frontend/` to assert zero TypeScript or linting errors.

---

## 3. Strict Non-Goals for Phase 1

To maintain strict discipline and prevent premature implementation, the following are **EXPLICITLY OUT OF SCOPE** for Phase 1:
- ❌ Do NOT create domain database models (User, Test, Question, Attempt).
- ❌ Do NOT implement authentication or JWT generation logic.
- ❌ Do NOT build question bank or test builder UI.
- ❌ Do NOT implement candidate assessment views or question palettes.
- ❌ Do NOT build scoring logic or calculation services.

---

## 4. Phase 1 Acceptance Criteria

Phase 1 will be considered complete when:
- [ ] Backend starts cleanly with `uvicorn app.main:app` and answers `GET /api/v1/health` with `200 OK`.
- [ ] Backend passes all pytest tests in `backend/tests/`.
- [ ] Alembic connects to the designated database and completes `alembic upgrade head` without errors.
- [ ] Frontend builds cleanly with zero errors via `npm run build`.
- [ ] All code conforms to linting and formatting standards (`ruff check .`, `eslint .`).
