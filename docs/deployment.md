# Deployment & Operations Architecture: TestRank V2

**Document Identifier:** TR-DEP-001  
**Status:** Approved Blueprint (Phase 0)  
**Classification:** DevOps & Infrastructure Architecture  
**Philosophy:** Pragmatic, Containerized, Independently Deployable  

---

## 1. Architectural Deployment Model

TestRank V2 is designed to run as an **independently deployable system**. It has no operational dependencies on external platforms, Discord servers, or shared monolith databases during runtime.

```
                                  PUBLIC INTERNET
                                         │
                                         ▼
                 ┌───────────────────────────────────────────────┐
                 │       Ingress / Reverse Proxy (Port 443)      │
                 │              (Cloudflare / Caddy)             │
                 └───────────────┬───────────────┬───────────────┘
                                 │               │
               Route: /api/v1/*  │               │ Route: /*
                                 ▼               ▼
                 ┌──────────────────┐ ┌──────────────────────────┐
                 │ FastAPI Backend  │ │ Next.js Frontend         │
                 │ (Uvicorn Worker) │ │ (Standalone Node Server) │
                 │ Port: 8000       │ │ Port: 3000               │
                 └────────┬─────────┘ └──────────────────────────┘
                          │
                          │ SQL (Asyncpg / TLS)
                          ▼
                 ┌──────────────────┐
                 │ Managed Postgres │
                 │ (PostgreSQL 15+) │
                 └──────────────────┘
```

---

## 2. Local Development Environment

To provide maximum developer ergonomics and rapid iteration:

### 2.1 Backend Local Setup
- **Runtime:** Python 3.11+ managed via virtual environment (`venv` or `poetry`).
- **Database:** Local PostgreSQL via Docker Compose (`docker run --name tr-db -p 5432:5432 -e POSTGRES_PASSWORD=dev postgres:15`) or SQLite fallback (`sqlite+aiosqlite:///./testrank_dev.db`).
- **Command:** `uvicorn app.main:app --reload --port 8000`

### 2.2 Frontend Local Setup
- **Runtime:** Node.js 20+ (LTS) with `pnpm` or `npm`.
- **Command:** `npm run dev` (Runs on `http://localhost:3000`).
- **Development Proxying:** Next.js `next.config.js` rewrites `/api/v1/:path*` to `http://localhost:8000/api/v1/:path*` to avoid browser CORS friction during development.

---

## 3. Production Backend Deployment

- **Containerization:** Multi-stage Docker build utilizing official Python slim image.
- **ASGI Process Manager:** Standard `uvicorn` workers behind `gunicorn` or native multi-worker `uvicorn`:
  ```bash
  uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4 --proxy-headers --forwarded-allow-ips='*'
  ```
- **Process Isolation:** Runs as non-root user (`appuser`).
- **Resource Envelope:**
  - Recommended minimum per replica: $1\text{ vCPU}$, $1\text{ GB RAM}$.
  - Scalable horizontally behind load balancer.

---

## 4. Production Frontend Deployment

- **Deployment Vectors:**
  1. **Option A (Containerized Node):** Next.js output configured with `output: 'standalone'`. Built container runs `node server.js` on port 3000.
  2. **Option B (Managed Edge / Serverless):** Native deployment to Vercel or Cloudflare Pages with edge runtime optimization.

---

## 5. PostgreSQL Architecture

- **Engine Version:** PostgreSQL 15 or higher.
- **Connection Management:**
  - Backend utilizes SQLAlchemy 2.0 with `QueuePool` (min 5 connections, max 20 connections per worker node).
  - High-concurrency setups fronted by **PgBouncer** in transaction pooling mode.
- **Data Safeguards:**
  - Automated daily snapshots + Continuous WAL archiving (Point-In-Time Recovery to $\le 5\text{ minutes}$).
  - Connection encryption enforced via SSL (`sslmode=require`).

---

## 6. Environment Configuration & Secret Management

Configuration is strictly loaded through Pydantic `BaseSettings` reading environment variables. Zero credentials are committed to version control.

### 6.1 Backend Environment Variables

```env
# Runtime
ENVIRONMENT=production
DEBUG=false
PORT=8000
ALLOWED_ORIGINS=https://testrank.domain.com

# Persistence
DATABASE_URL=postgresql+asyncpg://tr_user:SecretPassword@db.internal:5432/testrank_v2

# Security & Tokens
SECRET_KEY=super-secret-random-32-byte-hex-string
JWT_ALGORITHM=HS256
JWT_EXPIRATION_HOURS=12

# Admin Fixed Identities (Argon2id Hashes)
ADMIN_1_USERNAME=admin_alpha
ADMIN_1_PASSWORD_HASH=$argon2id$v=19$m=65536,t=3,p=4$bWFya2Vyc2FsdA$Y43J+...

ADMIN_2_USERNAME=admin_bravo
ADMIN_2_PASSWORD_HASH=$argon2id$v=19$m=65536,t=3,p=4$bWFya2Vyc2FsdA$Z92L-...

ADMIN_3_USERNAME=admin_charlie
ADMIN_3_PASSWORD_HASH=$argon2id$v=19$m=65536,t=3,p=4$bWFya2Vyc2FsdA$W11K-...

# Telemetry & Tuning
RATE_LIMIT_ENABLED=true
GRACE_PERIOD_SECONDS=5
```

### 6.2 Frontend Environment Variables

```env
NEXT_PUBLIC_API_URL=https://api.testrank.domain.com/api/v1
NEXT_PUBLIC_APP_NAME="TestRank V2"
```

---

## 7. Database Migration Pipeline

- Schema changes are authored and applied strictly using **Alembic**.
- **Deployment Hook:** CI/CD runners or container entrypoint scripts execute:
  ```bash
  alembic upgrade head
  ```
  before new backend container traffic is enabled.
- **Zero-Downtime Rule:** Migrations must be backwards-compatible (expand-and-contract pattern). Never drop or rename columns in a single step while active traffic is running.

---

## 8. Health Checks & Probes

| Probe Endpoint | Purpose | Validation Logic |
| :--- | :--- | :--- |
| `GET /api/v1/health` | **Liveness** | Verifies ASGI event loop is active. Returns `200 OK`. |
| `GET /api/v1/ready` | **Readiness** | Executes `SELECT 1` on database pool. Returns `200 OK` or `503 Service Unavailable`. |

---

## 9. Domain & Routing Strategy

TestRank V2 supports two deployment topologies:

### Topology A: Subdomain Separation
- Web Frontend: `https://testrank.domain.com`
- REST API: `https://api.testrank.domain.com/api/v1`

### Topology B: Unified Path Routing (Reverse Proxy)
- Unified Host: `https://testrank.domain.com`
  - `/api/v1/*` $\to$ routed to FastAPI Backend
  - `/*` $\to$ routed to Next.js Frontend

### Future Platform Integration
When integrated with a broader platform:
- `https://main-platform.com/tests` or `https://testrank.main-platform.com`
- TestRank APIs remain unchanged under `/api/v1/*`.
