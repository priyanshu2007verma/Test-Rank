# TestRank V2 — Staging Deployment & Operational Runbook
**Target Architecture**:
- Frontend: Netlify Free
- Backend: Google Cloud Run (Request-based autoscaling)
- Database: Neon Free (PostgreSQL 16 with PgBouncer)
- Repository Baseline: `phase-1-staging-compatibility`

---

## 1. Secrets & Environment Variables Specification

> [!CAUTION]
> Never copy production secrets, live user databases, or production credentials into staging environments.
> All secrets listed below must be independently generated for staging.

### Backend (Google Cloud Run Staging Service)
Configure these in Google Cloud Secret Manager or Cloud Run Environment Variables:

| Variable Name | Staging Value / Format | Purpose / Invariant |
| :--- | :--- | :--- |
| `ENVIRONMENT` | `staging` | Runtime environment identifier |
| `DEBUG` | `false` | Must never be `true` outside local development |
| `PORT` | `8080` (or leave default Cloud Run injection) | Port bound by Uvicorn container |
| `DATABASE_URL` | `postgresql+asyncpg://<staging_user>:<staging_pw>@<staging_neon_pooler_host>:6543/<staging_db>?sslmode=require` | **Must use pooled host (port 6543)** |
| `DB_POOL_SIZE` | `5` | Base connection pool per container instance |
| `DB_MAX_OVERFLOW` | `5` | Overflow connections per container instance |
| `DB_STATEMENT_CACHE_SIZE` | `0` | Disables prepared statement caching for PgBouncer |
| `WEB_CONCURRENCY` | `1` | 1 worker process per Cloud Run container |
| `JWT_SECRET` | `stg_<random_64_character_hex_secret>` | Isolated staging JWT signing secret (>= 32 chars) |
| `ALLOWED_ORIGINS` | `https://testrank-staging.netlify.app` | Comma-separated CORS allowed origins |
| `CSRF_PROTECTION_ENABLED` | `true` | Double-submit CSRF protection invariant |
| `COOKIE_SAMESITE` | `lax` (with proxy) or `none` (direct cross-site) | Defaults to `lax` when proxied through same origin |
| `COOKIE_SECURE` | `true` | Requires HTTPS transport for cookies |
| `ADMIN_1_USERNAME` | `stg_admin` | Dedicated staging admin user |
| `ADMIN_1_PASSWORD_HASH` | `$argon2id$v=19$m=65536,t=3,p=4$...` | Generated hash for staging admin |

### Frontend (Netlify Staging Site)
Configure these in Netlify Site Settings $\to$ Environment Variables:

| Variable Name | Staging Value | Purpose |
| :--- | :--- | :--- |
| `NODE_VERSION` | `20` | Node.js runtime for build |
| `NEXT_PUBLIC_API_BASE_URL` | `/api` | Resolves same-origin proxy through `netlify.toml` |
| `BACKEND_UPSTREAM_URL` | `https://testrank-backend-stg-xyz.a.run.app` | Target Cloud Run backend for proxy rewrites |

---

## 2. Theoretical Maximum Database Connections Calculation

With Neon Free Tier capping direct connections at ~100 connections, connection math across Cloud Run instances is critical:

### Calculation Formula:
$$\text{Max DB Connections} = \text{Cloud Run Max Instances} \times \text{WEB\_CONCURRENCY} \times (\text{DB\_POOL\_SIZE} + \text{DB\_MAX\_OVERFLOW})$$

- Staging Settings:
  - `WEB_CONCURRENCY` = 1
  - `DB_POOL_SIZE` = 5
  - `DB_MAX_OVERFLOW` = 5
  - Max connections per container instance = $1 \times (5 + 5) = 10\text{ connections}$
- Cloud Run Instance Bounds:
  - Max container instances capped at: **5 instances**
  - **Theoretical Peak DB Connections** = $5 \times 10 = \mathbf{50\text{ connections}}$
- Margin of Safety on Neon:
  - Neon direct limit: ~100 connections.
  - PgBouncer pooled port 6543 multiplexes client sessions down to 5–10 actual Postgres backend connections.
  - **Result**: Max 50 client connections fits comfortably within Neon's connection ceiling with a 50% safety margin.

---

## 3. Provisioning & Migration Rehearsal (Plan Only — Do Not Execute)

### Step 1: Provision Isolated Neon Staging Database
1. In the Neon Console, create a new separate project or dedicated staging branch (e.g., `staging-preview`).
2. Record the **Pooled connection string** (`-pooler.region.neon.tech:6543`).
3. Ensure no IP allowlist blocks Cloud Run egress.

### Step 2: Migration Rehearsal (Alembic)
1. In an isolated ephemeral container or staging CI job:
   ```bash
   alembic -x db_url="postgresql+asyncpg://..." upgrade head
   ```
2. Confirm all 7 migrations apply cleanly:
   - `4bfa85a67bb1` $\to$ `f4b2819c3e10`.
3. Rehearse downgrade to base:
   ```bash
   alembic -x db_url="postgresql+asyncpg://..." downgrade base
   ```
4. Re-apply to head:
   ```bash
   alembic -x db_url="postgresql+asyncpg://..." upgrade head
   ```

### Step 3: Cloud Run Service Deployment
1. Build backend container using Cloud Build:
   ```bash
   gcloud builds submit --tag gcr.io/<project-id>/testrank-backend-staging:phase1 backend/
   ```
2. Deploy to Cloud Run:
   ```bash
   gcloud run deploy testrank-backend-staging \
     --image gcr.io/<project-id>/testrank-backend-staging:phase1 \
     --platform managed \
     --region us-central1 \
     --concurrency 80 \
     --min-instances 0 \
     --max-instances 5 \
     --memory 512Mi \
     --cpu 1 \
     --set-env-vars "ENVIRONMENT=staging,DB_POOL_SIZE=5,DB_MAX_OVERFLOW=5,DB_STATEMENT_CACHE_SIZE=0,WEB_CONCURRENCY=1"
   ```

### Step 4: Netlify Frontend Deployment
1. Connect Netlify to repository branch `phase-1-staging-compatibility`.
2. Configure build environment variable `BACKEND_UPSTREAM_URL` pointing to the deployed Cloud Run HTTPS service URL.
3. Deploy preview.

---

## 4. Quota Monitoring & Teardown Protocol

### Monitoring Checkpoints During Pilot / Load Tests:
- **Neon Dashboard**: Check active compute hours, average connections, and storage (< 500 MB).
- **Google Cloud Run Metrics**: Monitor Container Instance Count, CPU Utilization, Memory Utilization, and 5xx Response Count.
- **Netlify Dashboard**: Monitor Functions invocations and bandwidth usage.

### Teardown & Rollback:
If an unexpected quota breach or instability occurs during staging tests:
1. **Immediate Traffic Disconnect**: In Netlify, delete or unpublish the deploy.
2. **Backend Pause**: Delete or reduce max-instances to 0 in Cloud Run:
   ```bash
   gcloud run services update testrank-backend-staging --max-instances 0
   ```
3. **Database Cleanup**: Delete the staging Neon branch or database to release compute and storage quotas.
