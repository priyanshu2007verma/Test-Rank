# Architecture Decision Records (ADRs): TestRank V2

**Document Identifier:** TR-ADR-001  
**Status:** Approved Blueprint (Phase 0)  
**Classification:** Architectural Governance  

---

## Index of Decisions

- [ADR-001: Modular Monolith Architecture](#adr-001-modular-monolith-architecture)
- [ADR-002: Backend Framework Selection (FastAPI)](#adr-002-backend-framework-selection-fastapi)
- [ADR-003: Frontend Framework Selection (Next.js)](#adr-003-frontend-framework-selection-nextjs)
- [ADR-004: Language Selection for Client (TypeScript)](#adr-004-language-selection-for-client-typescript)
- [ADR-005: PostgreSQL-Ready Relational Storage](#adr-005-postgresql-ready-relational-storage)
- [ADR-006: RESTful API Communication Protocol](#adr-006-restful-api-communication-protocol)
- [ADR-007: Encapsulated Domain Service Layer](#adr-007-encapsulated-domain-service-layer)
- [ADR-008: Absolute Server Authority Over Mechanics](#adr-008-absolute-server-authority-over-mechanics)
- [ADR-009: Strict Migration Management via Alembic](#adr-009-strict-migration-management-via-alembic)
- [ADR-010: Feature-Sliced Frontend Organization](#adr-010-feature-sliced-frontend-organization)
- [ADR-011: Independent Deployment Model](#adr-011-independent-deployment-model)
- [ADR-012: Deferral of Immediate SSO Integration](#adr-012-deferral-of-immediate-sso-integration)
- [ADR-013: Deferral of Immediate AI Capabilities](#adr-013-deferral-of-immediate-ai-capabilities)
- [ADR-014: Deferral of Dynamic Question Randomization](#adr-014-deferral-of-dynamic-question-randomization)
- [ADR-015: Explicit Rejection of Microservices](#adr-015-explicit-rejection-of-microservices)

---

### ADR-001: Modular Monolith Architecture
- **Status:** Accepted
- **Context:** An assessment platform requires transaction-safe state management, tight cohesion between scoring and attempts, and operational agility. Distributing domain entities across multiple deployable microservices introduces immense distributed transaction complexity (Sagas, two-phase commits).
- **Decision:** Architect the backend as a single deployable Modular Monolith with strictly defined internal package boundaries (`auth`, `test_mgmt`, `assessment`, `scoring`, `results`, `audit`).
- **Reason:** Provides the high developer velocity, in-memory function calls, and atomic ACID transactions of a monolith, while preserving clean modular boundaries for future extraction if scale demands it.
- **Tradeoffs:** Requires discipline to prevent developers from bypassing domain service boundaries or introducing circular dependencies.
- **Future Evolution:** If a specific sub-domain (e.g., intensive code execution or video proctoring) demands independent auto-scaling, it can be carved out into an auxiliary worker without rewriting the core monolith.

---

### ADR-002: Backend Framework Selection (FastAPI)
- **Status:** Accepted
- **Context:** Test taking requires handling high concurrent volumes of lightweight, asynchronous requests (answer saving, heartbeat pings) alongside strict schema validation.
- **Decision:** Use FastAPI (Python 3.11+) as the core backend API framework.
- **Reason:** Native Python `asyncio` delivers exceptional I/O throughput; first-class Pydantic v2 integration guarantees strict request/response data contracts; automatic OpenAPI documentation accelerates frontend integration.
- **Tradeoffs:** Asynchronous database access with SQLAlchemy requires familiarity with `AsyncSession` patterns.
- **Future Evolution:** FastAPI's modular `APIRouter` structure allows trivial extension as new domains are added.

---

### ADR-003: Frontend Framework Selection (Next.js)
- **Status:** Accepted
- **Context:** TestRank requires both SEO-friendly static marketing/catalog pages and rich, highly reactive client-side interactive assessment engines.
- **Decision:** Build the frontend using Next.js 14+ (App Router).
- **Reason:** The App Router seamlessly unifies Server Components (for fast layout rendering and catalog browsing) with Client Components (for low-latency, stateful candidate test delivery).
- **Tradeoffs:** Next.js caching behaviors must be explicitly managed to avoid stale exam state data.
- **Future Evolution:** Supports edge rendering and standalone Docker node compilation for flexible deployment.

---

### ADR-004: Language Selection for Client (TypeScript)
- **Status:** Accepted
- **Context:** An assessment engine cannot tolerate runtime `undefined` errors during exam sessions, and candidate question payloads must be strictly typed.
- **Decision:** Standardize 100% of frontend development on strict TypeScript.
- **Reason:** Eliminates whole classes of runtime bugs and allows frontend data models to mirror backend Pydantic schemas with type safety.
- **Tradeoffs:** Additional compile step and interface authoring overhead.
- **Future Evolution:** Can auto-generate TypeScript SDK interfaces directly from FastAPI's OpenAPI `openapi.json` schema.

---

### ADR-005: PostgreSQL-Ready Relational Storage
- **Status:** Accepted
- **Context:** Exam attempts, scoring rules, and student profiles are fundamentally relational data with strict ACID transaction requirements.
- **Decision:** Standardize on PostgreSQL 15+ as the production database engine, accessed via SQLAlchemy 2.0 with dialect compatibility for SQLite during isolated local unit tests.
- **Reason:** Postgres offers enterprise-grade JSONB support (for telemetry), robust check constraints, row-level locking (`FOR UPDATE`), and rock-solid ACID reliability.
- **Tradeoffs:** More complex local setup than a single file SQLite DB (mitigated by optional SQLite fallback in dev).
- **Future Evolution:** Connection pooling via PgBouncer and horizontal read-replicas for analytics queries.

---

### ADR-006: RESTful API Communication Protocol
- **Status:** Accepted
- **Context:** Need a standardized, well-understood network interface between Next.js, FastAPI, and future external platform consumers.
- **Decision:** Implement standard RESTful JSON interfaces under `/api/v1/`.
- **Reason:** Boring, predictable, universally supported, easy to cache, inspect, and secure. Avoids the query-complexity and security authorization challenges of GraphQL or gRPC web proxies.
- **Tradeoffs:** Multiple endpoints required for complex dashboard queries compared to GraphQL.
- **Future Evolution:** Webhook publication for event-driven downstream consumers.

---

### ADR-007: Encapsulated Domain Service Layer
- **Status:** Accepted
- **Context:** Putting business logic inside FastAPI route handlers leads to monolithic spaghetti code and untestable endpoints.
- **Decision:** Mandate a dedicated Service Layer (`AuthService`, `TestService`, `AttemptService`, `ScoringEngine`) that mediates between API controllers and the database.
- **Reason:** Controllers remain wafer-thin (handling only HTTP parameters and status codes); domain rules can be unit-tested in isolation without mocking the entire HTTP request cycle.
- **Tradeoffs:** Slight increase in boilerplate class files.
- **Future Evolution:** Services can be converted into standalone Celery/background workers if asynchronous batch tasks arise.

---

### ADR-008: Absolute Server Authority Over Mechanics
- **Status:** Accepted
- **Context:** Clients can be tampered with via browser developer tools, clock adjustments, or custom HTTP requests.
- **Decision:** The server is the sole authority for: remaining test duration, expiration, answer validation, score calculation, and submission state.
- **Reason:** Prevents candidate tampering, answer key theft, and fraudulent score injection.
- **Tradeoffs:** Requires the candidate's browser to sync with the server regularly.
- **Future Evolution:** Enhanced anomaly detection on submission timestamps to flag suspicious network tampering.

---

### ADR-009: Strict Migration Management via Alembic
- **Status:** Accepted
- **Context:** Manual database changes or reliance on `metadata.create_all()` causes schema drift and unrecoverable production deployment failures.
- **Decision:** Manage 100% of schema definitions through versioned Alembic migration scripts.
- **Reason:** Enables reproducible deployments, auditable schema history in Git, and rollback capabilities.
- **Tradeoffs:** Developers must generate and review migration files for every entity change.
- **Future Evolution:** Automated CI migration verification checks against ephemeral test databases.

---

### ADR-010: Feature-Sliced Frontend Organization
- **Status:** Accepted
- **Context:** Grouping frontend files solely by technical types (`components/`, `pages/`, `hooks/`) causes massive file scattering as features grow.
- **Decision:** Organize code into feature folders (`features/test-taking/`, `features/admin/`, `features/results/`) containing their own components, hooks, and types.
- **Reason:** Maximizes code co-location and allows independent evolution of student assessment tools and administrative builders.
- **Tradeoffs:** Requires clear guidelines on what belongs in shared `components/ui/` vs. feature-local directories.
- **Future Evolution:** Features can be extracted into internal shared UI packages if multi-app setups emerge.

---

### ADR-011: Independent Deployment Model
- **Status:** Accepted
- **Context:** TestRank V2 will eventually integrate with a broader platform, but coupling deployments will introduce cross-team release bottlenecks.
- **Decision:** Maintain TestRank V2 as a standalone deployable repository and process.
- **Reason:** Guarantees that assessment infrastructure can be updated, scaled, and secured independently from community, blog, or project services.
- **Tradeoffs:** Cross-service integration must be achieved via clean API contracts rather than shared database models.
- **Future Evolution:** Downstream API gateways can route `testrank.main-platform.com` to TestRank V2 seamlessly.

---

### ADR-012: Deferral of Immediate SSO Integration
- **Status:** Accepted
- **Context:** Designing complex OAuth2/OIDC/SAML integration before core assessment mechanics are rock-solid creates premature coupling.
- **Decision:** Use native student auth (Argon2id) and fixed 3-admin identity config for V2 Core, leaving clean user ID hooks for future SSO.
- **Reason:** Allows the core assessment engine to be fully built and verified without waiting for an external identity provider to stabilize.
- **Tradeoffs:** Students create local credentials for TestRank initially.
- **Future Evolution:** Introduce OAuth2 authorization code flow adapters in `AuthService`.

---

### ADR-013: Deferral of Immediate AI Capabilities
- **Status:** Accepted
- **Context:** Incorporating non-deterministic AI generation or grading into Phase 0 introduces scope creep and compromises reliability.
- **Decision:** Exclude AI dependencies from V2 Core. AI is strictly designated as a future auxiliary authoring tool.
- **Reason:** Assessments require absolute determinism and predictable grading.
- **Future Evolution:** Future admin tools can call external LLMs to suggest question drafts into the admin review queue.

---

### ADR-014: Deferral of Dynamic Question Randomization
- **Status:** Accepted
- **Context:** Randomizing questions per candidate adds stateful mapping complexity that obscures fundamental test-taking bugs in initial implementation.
- **Decision:** Keep test question ordering sequential ($1, 2, ..., N$) during initial V2 Core implementation, while ensuring the database schema (`test_questions`, `attempt_answers`) supports individual attempt ordering extensions later.
- **Reason:** Simplifies candidate debugging and administrative verification.
- **Future Evolution:** Add a `seed` column to `attempts` to generate deterministic per-attempt permutations.

---

### ADR-015: Explicit Rejection of Microservices
- **Status:** Accepted
- **Context:** Microservice architectures are frequently adopted prematurely, resulting in high cloud costs, distributed latency, and complex debugging.
- **Decision:** Explicitly forbid microservices, message queues, and Kubernetes for TestRank V2.
- **Reason:** A single, well-architected FastAPI service can comfortably handle tens of thousands of concurrent assessments on modest compute resources.
- **Tradeoffs:** None at current scale.
- **Future Evolution:** Horizontal scaling of stateless API nodes behind standard HTTP load balancers.
