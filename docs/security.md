# Security Architecture & Integrity Specification: TestRank V2

**Document Identifier:** TR-SEC-001  
**Status:** Approved Blueprint (Phase 0)  
**Classification:** Core Security & Threat Model  

---

## 1. Threat Model & Security Principles

TestRank V2 operates in an adversarial environment where candidates may attempt to manipulate test timing, intercept answer keys, forge scores, or script answer submissions. 

### Core Security Tenets
1. **Server Authority is Absolute:** No client-provided score, timer, or evaluation flag is ever accepted or trusted by the backend.
2. **Zero-Knowledge Payloads:** Answer keys and explanations never leave the database during an active assessment session.
3. **Defense in Depth:** Security is enforced at network ingress, reverse proxy, API routing, domain service, and database constraint layers.
4. **Transparent Audit Trails:** High-value actions (test publication, admin logins, attempt submissions) create tamper-evident, append-only audit records.

---

## 2. Authentication Architecture

### 2.1 Admin Authentication (Fixed Triad Model)
- **Zero Registration Footprint:** There is no registration endpoint, signup workflow, or administrative onboarding UI.
- **Fixed Identity Allocation:** The platform strictly provisions three administrative identities via environment variables:
  ```env
  ADMIN_1_USERNAME=admin_primary
  ADMIN_1_PASSWORD_HASH=$argon2id$v=19$m=65536,t=3,p=4$...
  
  ADMIN_2_USERNAME=admin_secondary
  ADMIN_2_PASSWORD_HASH=$argon2id$v=19$m=65536,t=3,p=4$...
  
  ADMIN_3_USERNAME=admin_audit
  ADMIN_3_PASSWORD_HASH=$argon2id$v=19$m=65536,t=3,p=4$...
  ```
- **Verification Routine:**
  1. Login request hits `POST /api/v1/auth/admin/login`.
  2. The service checks if the submitted username matches any `ADMIN_X_USERNAME`.
  3. Constant-time Argon2 verification evaluates the password against `ADMIN_X_PASSWORD_HASH`.
  4. Upon success, a JWT is generated with claim `"role": "ROLE_ADMIN"`.
  5. The event is recorded in the `audit_logs` table.

### 2.2 Student Authentication
- **Self-Service Onboarding:** Handled via `POST /api/v1/auth/register`.
- **Validation:** Username normalized to lowercase; checked for uniqueness in `users` table. Password validated for strength (minimum 8 characters, digit, special character).
- **Hashing:** Password hashed using Argon2id prior to database insertion.

### 2.3 Password Hashing Standards
- **Algorithm:** **Argon2id** (Winner of the Password Hashing Competition; resilient against GPU and ASIC side-channel attacks).
- **Parameters:**
  - Memory cost ($m$): $65536\text{ KiB}$ ($64\text{ MB}$)
  - Time cost ($t$): $3\text{ iterations}$
  - Parallelism ($p$): $4\text{ threads}$
  - Hash length: $32\text{ bytes}$

---

## 3. Session & Token Management Strategy

### 3.1 Token Format & Claims
TestRank V2 issues stateless JSON Web Tokens (JWT) signed via HMAC-SHA256 (`HS256`) or RSA-SHA256 (`RS256`):
```json
{
  "sub": "usr_c4a8b2d1-...",
  "role": "ROLE_STUDENT",
  "username": "student_jdoe",
  "iss": "testrank-v2-auth",
  "iat": 1790938800,
  "exp": 1790982000
}
```

### 3.2 Token Lifecycles & Storage (Phase 2.1 Hardened)
- **Access Token TTL:** 12 hours (covers standard continuous test sessions).
- **Browser Authentication Model:**
  - **Zero JavaScript Token Storage:** To permanently eliminate token exfiltration via Cross-Site Scripting (XSS), authentication JWTs are **never stored** in `localStorage`, `sessionStorage`, or JavaScript memory variables.
  - **HttpOnly Session Cookie (`tr_session`):** The backend issues an `HttpOnly=True`, `SameSite=Lax`, `Secure` (in production) cookie upon successful student or administrator login.
  - **Automatic Browser Handling:** All browser requests utilize `credentials: "include"`, allowing the user-agent to transmit ambient authentication credentials automatically.
  - **Identity Resolution:** On initial page load or route transition, the frontend queries `GET /api/v1/auth/me` to obtain user context without ever needing direct access to the raw JWT.
- **Non-Browser / API Clients:**
  - Standard `Authorization: Bearer <token>` header support is preserved on all backend endpoints for headless scripts, mobile applications, and platform integrations.

---

### 3.3 CSRF Protection Strategy (Double-Submit Cookie Pattern)
Because browser authentication relies on ambient session cookies (`tr_session`), state-changing requests are fortified against Cross-Site Request Forgery (CSRF) via the **Double-Submit Cookie Pattern**:

1. **CSRF Cookie (`tr_csrf`):**
   - Issued by the backend during login, registration, and via explicit `GET /api/v1/auth/csrf`.
   - Attributes: `HttpOnly=False` (accessible to client JavaScript), `SameSite=Lax`, `Secure` (in production), `Path="/"`.
2. **CSRF Request Header (`X-CSRF-Token`):**
   - On state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`), the frontend API client automatically reads `tr_csrf` from `document.cookie` and sends its value in the `X-CSRF-Token` request header.
3. **Backend Enforcement Rules:**
   - **Safe Methods (`GET`, `HEAD`, `OPTIONS`, `TRACE`):** Completely exempt from CSRF checks.
   - **Bearer Token Requests:** When a valid `Authorization: Bearer <token>` is present, CSRF validation is bypassed because Bearer tokens are not ambient credentials.
   - **Cookie-Authenticated Mutating Requests:** If a session cookie (`tr_session`) is present and no Bearer token is provided, the backend enforces:
     $$\text{compare\_digest}(\text{cookie}(\mathtt{tr\_csrf}), \text{header}(\mathtt{X\text{-}CSRF\text{-}Token})) == \text{True}$$
   - Any missing token or mismatch immediately aborts request execution with **HTTP 403 Forbidden** (`code: "CSRF_VERIFICATION_FAILED"`).
   - **Session Termination (`/auth/logout`):** The server explicitly instructs the browser to delete both `tr_session` and `tr_csrf`.

## 4. Authorization & Access Control

Access control is enforced via declarative dependency injection in FastAPI routers:

```python
# Conceptual Dependency Pattern
async def require_admin(current_user: TokenData = Depends(get_current_user)):
    if current_user.role != "ROLE_ADMIN":
        raise HTTPException(status_code=403, detail="Administrative privileges required.")
    return current_user

async def require_attempt_owner(
    attempt_id: UUID,
    current_user: TokenData = Depends(get_current_user),
    service: AttemptService = Depends()
):
    attempt = await service.get_attempt(attempt_id)
    if current_user.role != "ROLE_ADMIN" and attempt.student_id != current_user.student_id:
        raise HTTPException(status_code=403, detail="Access to this attempt is forbidden.")
    return attempt
```

---

## 5. Web Application Vulnerability Mitigations

### 5.1 SQL Injection Protection
- 100% of database access is mediated by **SQLAlchemy 2.0 ORM** or parameterized Core expressions.
- Raw string interpolation (`f"SELECT * FROM ... WHERE id = '{user_input}'"`) is strictly prohibited and enforced via static linting rules (`flake8-bandit`).

### 5.2 Cross-Site Scripting (XSS)
- Frontend rendering is powered by React (Next.js), which auto-escapes variable interpolations.
- Assessment question prompts and mathematical notations support Markdown and KaTeX. Markdown parsing is run through a strict sanitizer (`DOMPurify` / `rehype-sanitize`) that strips `<script>`, `<iframe>`, inline event handlers (`onload`, `onerror`), and untrusted URI schemes.

### 5.3 Cross-Site Request Forgery (CSRF)
- State-changing endpoints are strictly mapped to `POST`, `PUT`, `PATCH`, `DELETE`.
- When utilizing cookie-based authentication, cookies enforce `SameSite=Lax` or `SameSite=Strict`.
- Custom request headers (e.g., `X-Requested-With: XMLHttpRequest` or `Authorization: Bearer ...`) are required on mutating endpoints, blocking cross-origin simple-form submissions.

### 5.4 Security Headers
All HTTP responses from the API and Next.js reverse proxy must inject:
```http
Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self';
```

---

## 6. Assessment Engine Integrity & Tamper Resistance

### 6.1 Answer-Key Isolation (Zero-Knowledge Delivery)
- Question items stored in `questions` contain `correct_answer` and `explanation`.
- Active assessment queries serialize records through `CandidateQuestionPayload`:
  ```python
  class CandidateQuestionPayload(BaseModel):
      question_id: UUID
      sequence_order: int
      question_text: str
      option_a: str
      option_b: str
      option_c: str
      option_d: str
      marks: Decimal
      negative_marks: Decimal
      # NO correct_answer
      # NO explanation
  ```
- Automated pipeline tests query `/api/v1/attempts/start` and assert that `"correct_answer"` and `"explanation"` never appear in the serialized JSON.

### 6.2 Server-Authoritative Scoring
- Scoring requests (`POST /api/v1/attempts/{id}/submit`) take no scoring input from the client.
- The backend acquires an exclusive database lock on the attempt, fetches the actual student selections, joins them with official answer keys from `questions`, calculates points, and commits the immutable `results` row atomically.

### 6.3 Server-Authoritative Expiration & Clock Independence
- Upon attempt start:
  $$\text{expires\_at} = \text{server\_timestamp()} + (\text{test.duration\_minutes} \times 60)$$
- Client timers are for user visual convenience only.
- Answer updates are accepted only if:
  $$\text{current\_server\_timestamp}() \le \text{attempt.expires\_at} + \Delta_{\text{grace}}$$
  (where $\Delta_{\text{grace}} = 5\text{ seconds}$ to accommodate transport packet latency).
- Any attempt past expiration is rejected for answers and marked for automatic evaluation.

---

## 7. Rate Limiting & Abuse Prevention

Rate limiting is enforced at the API gateway / FastAPI middleware layer using a sliding window algorithm:

| Endpoint Domain | Rate Limit | Scope | Action on Breach |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/auth/*` | 5 req / minute | IP Address | Return 429 Too Many Requests |
| `PUT /api/v1/attempts/*/answers` | 120 req / minute | Authenticated User | Return 429 Too Many Requests |
| `GET /api/v1/tests` | 60 req / minute | IP Address | Return 429 Too Many Requests |
| General API | 120 req / minute | Token / IP | Return 429 Too Many Requests |

---

## 8. Audit Logging & Security Events

All security-sensitive operations generate immutable entries in the `audit_logs` table:
- `AUTH_ADMIN_LOGIN_SUCCESS` / `AUTH_ADMIN_LOGIN_FAILURE`
- `AUTH_STUDENT_REGISTER` / `AUTH_STUDENT_LOGIN`
- `TEST_CREATED` / `TEST_PUBLISHED` / `TEST_CLOSED`
- `QUESTION_CREATED` / `QUESTION_UPDATED` / `QUESTION_ARCHIVED` / `QUESTION_DELETED` / `QUESTION_DUPLICATED`
- `ATTEMPT_STARTED` / `ATTEMPT_SUBMITTED` / `ATTEMPT_AUTO_EXPIRED`
- `SECURITY_SIGNAL_QUESTION_NOT_IN_ATTEMPT` (Attempt to save/answer question outside assigned attempt questions)
- `SECURITY_SIGNAL_EXPIRED_MUTATION_ATTEMPT` (Attempt to mutate answers or review flags on expired/terminal attempt)
- `SECURITY_SIGNAL_RATE_LIMIT_EXCEEDED` (Throttling event on protected endpoints)
- `SECURITY_TELEMETRY_SPIKE` (Excessive tab switches during test)

---

## 9. Browser Telemetry & Anti-Cheat Realism

### 9.1 Collected Telemetry Signals
During an active exam session, the frontend captures:
- Window blur and focus loss (`window.onblur`)
- Document visibility state shifts (`document.visibilitychange`)
- Departure from full-screen mode (if requested)
- Network disconnection and reconnection intervals

### 9.2 Limitations & Architectural Position
- **Signals, Not Proof:** Browser telemetry events are diagnostic indicators, not infallible proof of academic dishonesty. Spurious events occur due to OS notifications, accidental mouse movements, or browser updates.
- **No Disruption:** Telemetry triggers are sent asynchronously to `/telemetry` and logged to `attempts.telemetry_metadata` for admin review. The test is **never abruptly aborted** automatically by a telemetry event.
- **True Anti-Cheat Foundation:** Real assessment integrity is achieved through server-authoritative scoring, strict time pressure, deterministic seed-based randomized question pools, submission idempotency, and server-side validation—not through intrusive, brittle client-side surveillance.

---

## 10. Phase 9 Assessment Integrity & Rate Limiting

### 10.1 In-Memory Sliding Window Rate Limiting
- **Architecture:** Sliding-window rate limiter utilizing in-memory timestamp double-ended queues per client IP / subject.
- **Non-Disruptive Assessment Answering:** Exam answering and review mutations are protected with generous limits or bypasses so high-frequency candidate responses during examinations are never throttled.
- **Protected Vectors:** Auth login, registration, and administrative mutations are strictly rate-limited against brute force and DDoS.

### 10.2 Deterministic Random Seed & Delivery Security
- **Per-Attempt Isolation:** Each attempt records a unique `random_seed`.
- **Zero Client Regeneration:** Questions sampled from pools or shuffled statically are persisted permanently in `attempt_questions`. Repeated GET requests never re-sample or alter the question sequence.
