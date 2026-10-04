# Admin Platform & Assessment Operations: TestRank V2

**Document Identifier:** TR-OPS-001  
**Status:** Approved Specification (Phase 8)  
**Classification:** Operational & Administrative Guide  
**Base Route:** `/admin/*`  
**API Namespace:** `/api/v1/admin/*`  

---

## 1. Executive Overview

Phase 8 establishes the complete administrative control plane and assessment operations suite for TestRank V2. It unifies candidate lifecycle governance, test scheduling and state enforcement, real-time attempt tracking, authoritative result auditing, security event inspection, and operational diagnostics into a cohesive, high-performance interface.

The design strictly maintains the foundational architectural invariants established in Phases 0–7:
1. **Fixed 3-Admin Architecture**: Administrative identities (`admin_alpha`, `admin_beta`, `admin_gamma`) remain environment-configured with Argon2id credentials. No dynamic admin creation or privilege escalation endpoints exist.
2. **Single Authoritative Scoring Source**: The `Result` table produced by the server-authoritative scoring engine remains the sole ground truth. Administrative operations never re-calculate or distort score records.
3. **Immutable Audit Trail**: All governance, lifecycle mutations, and credential actions produce append-only audit log records with strict secret sanitization.
4. **Zero Database Migrations**: All operational queries operate against existing verified models via optimized SQLAlchemy 2.0 async joins and aggregations.
5. **Strict RBAC & Privilege Isolation**: Every administrative endpoint enforces the `require_admin` dependency; candidate endpoints remain isolated.

---

## 2. Core Functional Modules

```
                              ADMIN CONTROL PLANE
       ┌──────────────────────────────────────────────────────────────┐
       │                       AdminShell.tsx                         │
       └──────┬───────────────────────┬───────────────────────┬───────┘
              │                       │                       │
     CORE OPERATIONS          ASSESSMENTS & CANDIDATES   GOVERNANCE & INTELLIGENCE
  ┌──────────────────────┐  ┌─────────────────────────┐ ┌─────────────────────────┐
  │ • Dashboard (/admin) │  │ • Students (/students)  │ │ • Analytics (/analytics)│
  │ • Tests (/tests)     │  │ • Attempts (/attempts)  │ │ • Audit Logs (/audit)   │
  │ • Questions (/quest) │  │ • Results (/results)    │ │ • Settings (/settings)  │
  └──────────────────────┘  └─────────────────────────┘ └─────────────────────────┘
```

### 2.1 Operational Dashboard (`/admin`)
- **Metric Cards**: Real-time platform KPI metrics:
  - Total Candidates & Active Students count.
  - Published & Draft Tests authored.
  - Completed & In-Progress Assessment Attempts.
  - Questions Bank volume & active item tally.
- **Recent Attempts Activity Stream**: Chronological feed of recent candidate submissions with instantaneous status badges (`IN_PROGRESS`, `SUBMITTED`, `AUTO_SUBMITTED`, `EXPIRED`).
- **Recent Tests**: Summary list of recently authored assessments with question count, duration, and publishing state.
- **Audit Event Log Preview**: Real-time snapshot of the latest administrative and security events.

### 2.2 Candidate / Student Management (`/admin/students`)
- **Directory Search & Filtering**: Instantaneous debounced search across student names, usernames, and emails with status filtering (`ALL`, `ACTIVE`, `INACTIVE`).
- **Candidate Detail Drawer**: Slide-over inspector exposing candidate metadata, registration timestamp, account state, and complete assessment attempt history with direct links to attempt and result inspectors.
- **Account State Toggling**: Server-authoritative activation/deactivation (`PATCH /api/v1/admin/students/{id}/status`). Deactivating a student immediately revokes authentication privileges and prohibits initiating new assessment attempts.
- **Audit Logging**: Every status modification automatically records an `ADMIN_STUDENT_STATUS_UPDATE` audit event documenting the actor admin identity, target student ID, and previous vs. new status.

### 2.3 Assessment Attempt Operations (`/admin/attempts`)
- **Comprehensive Attempt Ledger**: Platform-wide catalog of all student assessment attempts across all tests.
- **Filtering & Search**: Filter by lifecycle status (`IN_PROGRESS`, `SUBMITTED`, `AUTO_SUBMITTED`, `EXPIRED`) and test ID with candidate name/username search.
- **Attempt Detail Inspector**: Deep-dive audit drawer displaying:
  - Exact session timestamps (`started_at`, `submitted_at`).
  - Total time spent vs. allocated duration.
  - Question-by-question breakdown showing selected answers, review flags, and submission states via an outer join preserving unvisited test questions.
  - Direct link to official evaluation result if submitted.

### 2.4 Authoritative Result Management (`/admin/results`)
- **Authoritative Ledger**: Filterable list of all finalized candidate results.
- **Result Detail Inspector**: Authoritative breakdown of candidate performance:
  - Final score, maximum possible marks, and percentage.
  - Authoritative accuracy percentage.
  - Itemized question count metrics (correct, incorrect, unattempted).
  - Time spent and submission mode (`SUBMITTED` candidate-initiated vs. `AUTO_SUBMITTED` server timer expiration).
- **Protection of Evaluation Integrity**: Results are strictly immutable records. Admin views inspect evaluation records without mutating scoring logic or overwriting historical candidate achievements.

### 2.5 Immutable Audit Log Viewer (`/admin/audit-logs`)
- **Security Audit Trail**: Append-only log of platform security and administrative mutations.
- **Filter Matrix**: Filter by `event_type`, `actor_type`, and search by actor identity or target ID.
- **Raw Metadata Inspector**: Interactive modal inspecting structured event metadata.
- **Secret Sanitization**: Backend guarantees that password hashes, JWT tokens, session cookies, and authentication keys are completely stripped and masked prior to serialization.

### 2.6 Platform Settings & Diagnostics (`/admin/settings`)
- **Read-Only System Diagnostic**: Safe operational view of the platform's running configuration.
- **System Specifications**: Environment (`development`, `staging`, `production`), API version, and database engine dialect (`sqlite` / `postgresql`).
- **Fixed Admin Identities**: Verification of configured admin usernames (`admin_alpha`, `admin_beta`, `admin_gamma`) with masked password hash status (never revealing raw hashes).
- **Session Policies**: Diagnostic display of access token TTL, refresh token TTL, cookie security flags (`Secure`, `HttpOnly`, `SameSite=Lax`), and assessment default limits.

---

## 3. Security & Governance Invariants

1. **Strict Role-Based Access Control**:
   Every route in `/api/v1/admin/*` is protected by `AdminIdentity = Depends(require_admin)`. If a student token or unauthenticated request targets these endpoints, FastAPI raises `HTTP 403 Forbidden` or `HTTP 401 Unauthorized`.
2. **Ambient Cookie Isolation**:
   In automated testing and production API consumption, CSRF tokens and HttpOnly session cookies (`tr_session`) are strictly validated on mutation methods (`POST`, `PATCH`, `PUT`, `DELETE`).
3. **No Dynamic Elevation**:
   Admins cannot create additional admin users or change passwords via the UI. System administration remains strictly governed by server environment configuration.
4. **Data Privacy & Zero Secret Leakage**:
   All DTO schemas explicitly omit sensitive internal fields. Candidate passwords, admin password hashes, and cryptographic signing keys are inaccessible to the admin control plane.
