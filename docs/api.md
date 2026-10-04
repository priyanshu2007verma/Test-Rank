# API Contract: TestRank V2

**Document Identifier:** TR-API-001  
**Status:** Approved Blueprint (Phase 0)  
**Classification:** REST Interface Specification  
**Base URL:** `/api/v1`  
**Content-Type:** `application/json`  

---

## 1. Global Conventions

### 1.1 Envelope Structure
All API responses follow a standardized JSON envelope:

#### Successful Response (`2xx`)
```json
{
  "success": true,
  "data": { ... },
  "error": null,
  "meta": {
    "timestamp": "2026-10-02T12:00:00Z",
    "request_id": "req_01jf8x..."
  }
}
```

#### Error Response (`4xx`, `5xx`)
```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "ATTEMPT_EXPIRED",
    "message": "The assessment window has lapsed. Answers can no longer be recorded.",
    "details": []
  },
  "meta": {
    "timestamp": "2026-10-02T12:00:00Z",
    "request_id": "req_01jf8x..."
  }
}
```

### 1.2 Authentication Headers
Protected endpoints require either:
- An `Authorization` header: `Bearer <jwt_token>`
- Or an authenticated `HttpOnly` cookie: `tr_session=<jwt_token>`

---

## 2. Authentication & Identity Endpoints

### 2.1 Admin Login
- **Endpoint:** `POST /api/v1/auth/admin/login`
- **Auth:** None (Public)
- **Role:** Administrator
- **Description:** Authenticates one of the three pre-configured admin identities against environment hashes.
- **Request Body:**
  ```json
  {
    "username": "admin_alpha",
    "password": "SecurePassword123!"
  }
  ```
- **Validation:** `username` must match one of configured `ADMIN_X_USERNAME`.
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "access_token": "eyJhbGciOi...",
      "token_type": "bearer",
      "expires_in": 43200,
      "csrf_token": "a1b2c3d4e5...",
      "user": {
        "username": "admin_alpha",
        "role": "ROLE_ADMIN"
      }
    }
  }
  ```
- **Cookies Set:** `tr_session` (`HttpOnly`, `SameSite=Lax`, `Secure`), `tr_csrf` (`HttpOnly=False`, `SameSite=Lax`, `Secure`).
- **Errors:** `401 Unauthorized` (`INVALID_CREDENTIALS`), `429 Too Many Requests`.

### 2.2 Student Registration
- **Endpoint:** `POST /api/v1/auth/register`
- **Auth:** None (Public)
- **Role:** Student
- **Description:** Self-service registration for candidates.
- **Request Body:**
  ```json
  {
    "username": "student_jdoe",
    "password": "StrongPassword89#",
    "display_name": "John Doe",
    "discord_id": "314159265358979323"
  }
  ```
- **Validation:** 
  - `username`: 3-32 alphanumeric characters and underscores.
  - `password`: minimum 8 characters with at least one number and special character.
  - `display_name`: 2-100 characters.
  - `discord_id`: optional numeric snowflake string (17-20 digits).
- **Cookies Set:** `tr_session` (`HttpOnly`, `SameSite=Lax`, `Secure`), `tr_csrf` (`HttpOnly=False`, `SameSite=Lax`, `Secure`).
- **Response (`201 Created`):** Returns token, CSRF token + user profile.
- **Errors:** `409 Conflict` (`USERNAME_ALREADY_EXISTS`), `422 Unprocessable Entity`.

### 2.3 Student Login
- **Endpoint:** `POST /api/v1/auth/login`
- **Auth:** None (Public)
- **Request Body:** `{"username": "...", "password": "..."}`
- **Cookies Set:** `tr_session` (`HttpOnly`, `SameSite=Lax`, `Secure`), `tr_csrf` (`HttpOnly=False`, `SameSite=Lax`, `Secure`).
- **Response (`200 OK`):** Access token, CSRF token + candidate profile.
- **Errors:** `401 Unauthorized` (`INVALID_CREDENTIALS`).

### 2.4 CSRF Token Retrieval
- **Endpoint:** `GET /api/v1/auth/csrf`
- **Auth:** None (Public)
- **Description:** Retrieves the double-submit CSRF token and sets the `tr_csrf` cookie.
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "csrf_token": "4vK9lM...secure_random_token..."
    }
  }
  ```
- **Cookies Set:** `tr_csrf` (`HttpOnly=False`, `SameSite=Lax`, `Secure`).

### 2.5 Current Identity (`Me`)
- **Endpoint:** `GET /api/v1/auth/me`
- **Auth:** Required (HttpOnly Cookie or `Authorization: Bearer <token>`)
- **Role:** Any Authenticated
- **CSRF:** Safe method (`GET`) — No CSRF header required.
- **Response (`200 OK`):** Identity payload containing `id`, `username`, `role`, and student details if applicable.

### 2.6 Logout
- **Endpoint:** `POST /api/v1/auth/logout`
- **Auth:** Optional / Any Authenticated
- **CSRF:** Required if cookie-authenticated (`X-CSRF-Token` matching `tr_csrf` cookie). Bypassed if Bearer token present.
- **Cookies Cleared:** `tr_session`, `tr_csrf`
- **Response (`200 OK`):** `{"message": "Logged out successfully."}`
- **Errors:** `403 Forbidden` (`CSRF_VERIFICATION_FAILED` if cookie-authenticated and CSRF missing/invalid).

---

## 3. Student Assessment Endpoints

### 3.1 List Published Tests
- **Endpoint:** `GET /api/v1/tests`
- **Auth:** Required
- **Role:** `ROLE_STUDENT`
- **Query Params:** `subject` (optional), `page` (default: 1), `limit` (default: 20)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "items": [
        {
          "id": "7b8f9e2a-...",
          "title": "Data Structures & Algorithms Mock 01",
          "subject": "Computer Science",
          "duration_minutes": 60,
          "max_marks": 100.0,
          "negative_marking": true,
          "question_count": 25,
          "start_time": "2026-10-05T09:00:00Z",
          "end_time": "2026-10-05T12:00:00Z",
          "attempt_status": "NOT_STARTED"
        }
      ],
      "total": 1
    }
  }
  ```

### 3.2 Get Test Rules & Details
- **Endpoint:** `GET /api/v1/tests/{id}`
- **Auth:** Required
- **Role:** `ROLE_STUDENT`
- **Response (`200 OK`):** Detailed description, marking scheme, rules, attempt limit, and instructions prior to starting.

---

## 4. Assessment Delivery & Interaction Endpoints

### 4.1 Start or Resume Attempt
- **Endpoint:** `POST /api/v1/attempts/start`
- **Auth:** Required
- **Role:** `ROLE_STUDENT`
- **Request Body:**
  ```json
  {
    "test_id": "7b8f9e2a-..."
  }
  ```
- **Validation:** 
  - Test must be in `PUBLISHED` status.
  - Current server timestamp must fall between `start_time` and `end_time` (if set).
  - Student must not have exceeded `attempt_limit`.
- **Response (`200 OK` or `201 Created`):**
  ```json
  {
    "success": true,
    "data": {
      "attempt_id": "c1a9e3b4-...",
      "test_id": "7b8f9e2a-...",
      "status": "IN_PROGRESS",
      "started_at": "2026-10-02T14:00:00Z",
      "expires_at": "2026-10-02T15:00:00Z",
      "server_time": "2026-10-02T14:00:01Z",
      "duration_seconds": 3600,
      "questions": [
        {
          "question_id": "d4e5f6a7-...",
          "sequence_order": 1,
          "question_text": "What is the worst-case time complexity of QuickSort?",
          "option_a": "O(N log N)",
          "option_b": "O(N^2)",
          "option_c": "O(N)",
          "option_d": "O(log N)",
          "marks": 4.0,
          "negative_marks": 1.0,
          "saved_option": null,
          "is_marked_for_review": false
        }
      ]
    }
  }
  ```
- **CRITICAL SECURITY NOTE:** `correct_answer`, `explanation`, and `topic` are strictly excluded from this payload.

### 4.2 Save / Update Answer
- **Endpoint:** `PUT /api/v1/attempts/{attempt_id}/answers`
- **Auth:** Required
- **Role:** `ROLE_STUDENT`
- **Request Body:**
  ```json
  {
    "question_id": "d4e5f6a7-...",
    "selected_option": "B"
  }
  ```
- **Validation:** 
  - `attempt_id` belongs to authenticated student.
  - `attempt.status == 'IN_PROGRESS'`.
  - `server_time <= attempt.expires_at + 5s`.
  - `selected_option` in `['A', 'B', 'C', 'D']`.
  - `question_id` belongs to the test associated with the attempt.
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "question_id": "d4e5f6a7-...",
      "selected_option": "B",
      "saved_at": "2026-10-02T14:15:22Z"
    }
  }
  ```
- **Errors:** `403 Forbidden` (`ATTEMPT_EXPIRED`, `UNAUTHORIZED_ATTEMPT`), `404 Not Found`.

### 4.3 Clear Answer
- **Endpoint:** `DELETE /api/v1/attempts/{attempt_id}/answers/{question_id}`
- **Auth:** Required
- **Role:** `ROLE_STUDENT`
- **Response (`200 OK`):** Sets `selected_option = NULL`.

### 4.4 Toggle Mark for Review
- **Endpoint:** `PATCH /api/v1/attempts/{attempt_id}/answers/{question_id}/review`
- **Auth:** Required
- **Role:** `ROLE_STUDENT`
- **Request Body:** `{"is_marked_for_review": true}`
- **Response (`200 OK`):** Confirms updated review status.

### 4.5 Submit Assessment
- **Endpoint:** `POST /api/v1/attempts/{attempt_id}/submit`
- **Auth:** Required
- **Role:** `ROLE_STUDENT`
- **Request Body:** `{}` (Empty trigger)
- **Validation:** Attempt belongs to student and `status == 'IN_PROGRESS'`.
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "attempt_id": "c1a9e3b4-...",
      "status": "SUBMITTED",
      "submitted_at": "2026-10-02T14:52:10Z",
      "result_available": true
    }
  }
  ```

### 4.6 Browser Telemetry Ingestion
- **Endpoint:** `POST /api/v1/attempts/{attempt_id}/telemetry`
- **Auth:** Required
- **Role:** `ROLE_STUDENT`
- **Request Body:**
  ```json
  {
    "event_type": "TAB_BLUR",
    "timestamp": "2026-10-02T14:32:05Z",
    "context": { "duration_unfocused_ms": 3200 }
  }
  ```
- **Response (`204 No Content`)**

---

## 5. Results & Review Endpoints

### 5.1 Get Attempt Result
- **Endpoint:** `GET /api/v1/results/{attempt_id}`
- **Auth:** Required
- **Role:** `ROLE_STUDENT` (Owner) or `ROLE_ADMIN`
- **Access Rule:** If test `result_visibility == 'DEFERRED'` and test status is `PUBLISHED`, detailed question reviews are withheld; only aggregate score is provided (or a deferred notice).
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "attempt_id": "c1a9e3b4-...",
      "test_title": "Data Structures & Algorithms Mock 01",
      "total_score": 88.0,
      "max_score": 100.0,
      "percentage": 88.0,
      "correct_count": 22,
      "incorrect_count": 2,
      "unanswered_count": 1,
      "time_taken_seconds": 3130,
      "submitted_at": "2026-10-02T14:52:10Z",
      "breakdown": [
        {
          "question_id": "d4e5f6a7-...",
          "sequence_order": 1,
          "question_text": "What is the worst-case time complexity of QuickSort?",
          "option_a": "O(N log N)",
          "option_b": "O(N^2)",
          "option_c": "O(N)",
          "option_d": "O(log N)",
          "selected_option": "B",
          "correct_option": "B",
          "is_correct": true,
          "marks_awarded": 4.0,
          "explanation": "QuickSort degrades to O(N^2) when poor pivots are chosen."
        }
      ]
    }
  }
  ```

---

## 6. Question Bank Endpoints (Admin Only)

> **Routing Note:** All Question Bank endpoints are mounted at both `/api/v1/questions` and `/api/v1/admin/questions` for REST and admin client compatibility.

### 6.1 List Questions
- **Endpoint:** `GET /api/v1/questions` or `GET /api/v1/admin/questions`
- **Auth:** Required (`ROLE_ADMIN`)
- **Query Params:**
  - `page` (int, default: 1, $\ge 1$)
  - `page_size` / `limit` (int, default: 20, 1-100)
  - `search` (string, optional: searches `question_text`, `topic`, `subtopic`, and `tags`)
  - `subject` (string, optional)
  - `topic` (string, optional)
  - `subtopic` (string, optional)
  - `difficulty` (string, optional: `EASY`, `MEDIUM`, `HARD`)
  - `status` (string, optional: `ACTIVE`, `ARCHIVED`, `INACTIVE`)
  - `tag` (string, optional: searches comma-separated tags)
  - `sort_by` (string, default: `created_at`, allowed: `created_at`, `updated_at`, `subject`, `topic`, `difficulty`, `marks`)
  - `sort_dir` (string, default: `desc`, allowed: `asc`, `desc`)
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "items": [
        {
          "id": "c3d4e5f6-...",
          "question_text": "What is the time complexity of binary search?",
          "option_a": "O(1)",
          "option_b": "O(log N)",
          "option_c": "O(N)",
          "option_d": "O(N^2)",
          "correct_answer": "B",
          "marks": 4.0,
          "negative_marks": 1.0,
          "subject": "Computer Science",
          "topic": "Algorithms",
          "subtopic": "Searching",
          "difficulty": "EASY",
          "tags": ["dsa", "search", "logarithmic"],
          "explanation": "Binary search divides the search space in half with each iteration.",
          "status": "ACTIVE",
          "created_at": "2026-10-02T21:00:00Z",
          "updated_at": "2026-10-02T21:00:00Z"
        }
      ],
      "total": 1,
      "page": 1,
      "page_size": 20,
      "total_pages": 1
    }
  }
  ```

### 6.2 Get Question by ID
- **Endpoint:** `GET /api/v1/questions/{id}` or `GET /api/v1/admin/questions/{id}`
- **Auth:** Required (`ROLE_ADMIN`)
- **Response (`200 OK`):** Full question details including `correct_answer`, `explanation`, and metadata.
- **Response (`404 Not Found`):** When question does not exist.

### 6.3 Create Question
- **Endpoint:** `POST /api/v1/questions` or `POST /api/v1/admin/questions`
- **Auth:** Required (`ROLE_ADMIN`)
- **Request Body:**
  ```json
  {
    "question_text": "What is the time complexity of binary search?",
    "option_a": "O(1)",
    "option_b": "O(log N)",
    "option_c": "O(N)",
    "option_d": "O(N^2)",
    "correct_answer": "B",
    "marks": 4.0,
    "negative_marks": 1.0,
    "subject": "Computer Science",
    "topic": "Algorithms",
    "subtopic": "Searching",
    "difficulty": "EASY",
    "tags": ["dsa", "search", "logarithmic"],
    "explanation": "Binary search divides the search space in half with each iteration."
  }
  ```
- **Response (`201 Created`):** Returns created question with assigned UUID. Emits `QUESTION_CREATED` audit log.

### 6.4 Update Question
- **Endpoint:** `PUT /api/v1/questions/{id}` or `PUT /api/v1/admin/questions/{id}`
- **Auth:** Required (`ROLE_ADMIN`)
- **Request Body:** Partial or complete update of question fields.
- **Response (`200 OK`):** Updated question object. Emits `QUESTION_UPDATED` audit log.

### 6.5 Duplicate Question
- **Endpoint:** `POST /api/v1/questions/{id}/duplicate` or `POST /api/v1/admin/questions/{id}/duplicate`
- **Auth:** Required (`ROLE_ADMIN`)
- **Response (`201 Created`):** Returns newly cloned question with `(Copy)` suffix appended to `question_text`. Emits `QUESTION_DUPLICATED` audit log.

### 6.6 Delete / Archive Question
- **Endpoint:** `DELETE /api/v1/questions/{id}` or `DELETE /api/v1/admin/questions/{id}`
- **Auth:** Required (`ROLE_ADMIN`)
- **Query Params:** `permanent` (boolean, default: `false`)
- **Behavior:**
  - By default (`permanent=false`), soft-archives the question by setting `status = 'ARCHIVED'`. Emits `QUESTION_ARCHIVED` audit log.
  - If `permanent=true`, permanently deletes the question row from the database. Emits `QUESTION_DELETED` audit log.
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "id": "c3d4e5f6-...",
      "archived": true
    },
    "message": "Question archived successfully"
  }
  ```

---

## 7. Test Management Endpoints

### 7.1 Admin Test Operations (`/api/v1/admin/tests`)

#### 7.1.1 Create Test Draft
- **Endpoint:** `POST /api/v1/admin/tests`
- **Auth:** Required (`ROLE_ADMIN`)
- **Request Body:**
  ```json
  {
    "title": "Operating Systems Midterm Mock",
    "description": "Covers processes, scheduling, and virtual memory.",
    "instructions": "No external calculators allowed.",
    "subject": "Computer Science",
    "topics": "Processes, Threads, CPU Scheduling",
    "difficulty": "MEDIUM",
    "duration_minutes": 90,
    "negative_marking": true,
    "default_negative_marks": 1.0,
    "allow_negative_total": false,
    "attempt_limit": 1,
    "result_visibility": "IMMEDIATE",
    "ranking_visibility": "IMMEDIATE",
    "start_time": "2026-10-10T10:00:00Z",
    "end_time": "2026-10-10T13:00:00Z"
  }
  ```
- **Response (`201 Created`):** Returns complete Test draft object with `status = 'DRAFT'`, `question_count = 0`, `max_marks = 0.00`.

#### 7.1.2 List Tests (Admin)
- **Endpoint:** `GET /api/v1/admin/tests`
- **Auth:** Required (`ROLE_ADMIN`)
- **Query Params:** `search`, `subject`, `difficulty`, `status`, `sort_by` (`title`, `subject`, `created_at`, `max_marks`, `duration_minutes`, `status`, `question_count`), `sort_order` (`asc` or `desc`), `page`, `page_size`.
- **Response (`200 OK`):** Paginated test summaries including question count, status, scheduling dates, and creator.

#### 7.1.3 Get Test Details (Admin)
- **Endpoint:** `GET /api/v1/admin/tests/{id}`
- **Auth:** Required (`ROLE_ADMIN`)
- **Response (`200 OK`):** Full administrative test object including ordered questions, effective marks, and full question details with correct answers.

#### 7.1.4 Update Test Draft
- **Endpoint:** `PATCH /api/v1/admin/tests/{id}`
- **Auth:** Required (`ROLE_ADMIN`)
- **Restrictions:** Mutable only while `status = 'DRAFT'`. Cannot change structural parameters if published or closed.
- **Response (`200 OK`):** Updated Test object.

#### 7.1.5 Delete or Archive Test
- **Endpoint:** `DELETE /api/v1/admin/tests/{id}`
- **Auth:** Required (`ROLE_ADMIN`)
- **Query Params:** `permanent` (boolean, default: `false`)
- **Rules:**
  - `permanent=true`: Only permitted for `DRAFT` tests without attempts. Hard-deletes test and cascade-removes test questions.
  - `permanent=false` (or published/closed tests): Transitions test to `CLOSED` status.
- **Response (`200 OK`)**

#### 7.1.6 Attach Question to Test
- **Endpoint:** `POST /api/v1/admin/tests/{id}/questions`
- **Auth:** Required (`ROLE_ADMIN`)
- **Restrictions:** Allowed only on `DRAFT` tests. Question must exist and have `status = 'ACTIVE'`. Duplicate questions rejected with `409 Conflict`.
- **Request Body:**
  ```json
  {
    "question_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    "sequence_order": 1,
    "override_marks": 5.0,
    "override_negative_marks": 1.25
  }
  ```
- **Response (`201 Created`):** Returns attached `TestQuestion` mapping with effective marks and embedded question details.

#### 7.1.7 List Test Questions
- **Endpoint:** `GET /api/v1/admin/tests/{id}/questions`
- **Auth:** Required (`ROLE_ADMIN`)
- **Response (`200 OK`):** Ordered list of all questions attached to the test.

#### 7.1.8 Update Attached Question Mapping
- **Endpoint:** `PATCH /api/v1/admin/tests/{id}/questions/{test_question_id}`
- **Auth:** Required (`ROLE_ADMIN`)
- **Request Body:** Optional `override_marks`, `override_negative_marks`, and target `sequence_order` (triggers automatic shifting of surrounding questions).
- **Response (`200 OK`):** Updated mapping.

#### 7.1.9 Remove Question from Test
- **Endpoint:** `DELETE /api/v1/admin/tests/{id}/questions/{test_question_id}`
- **Auth:** Required (`ROLE_ADMIN`)
- **Behavior:** Removes mapping and automatically compacts remaining questions into contiguous $1..N$ sequence. Recalculates `test.max_marks` and `test.question_count`.
- **Response (`200 OK`)**

#### 7.1.10 Reorder Test Questions
- **Endpoint:** `POST /api/v1/admin/tests/{id}/questions/reorder`
- **Auth:** Required (`ROLE_ADMIN`)
- **Request Body:** `{"question_ids": ["uuid_q3", "uuid_q1", "uuid_q2"]}`
- **Validation:** Must be an exact permutation of all currently attached question IDs.
- **Response (`200 OK`):** Contiguously resequenced list of test questions.

#### 7.1.11 Publish Test
- **Endpoint:** `POST /api/v1/admin/tests/{id}/publish`
- **Auth:** Required (`ROLE_ADMIN`)
- **Pre-publish Validation Engine:**
  - Title $\ge 3$ characters
  - Duration $\ge 1$ minute
  - $\ge 1$ attached question
  - All attached questions must be in `ACTIVE` status
  - Every attached question must have positive effective marks ($> 0$)
  - Sequence orders must form contiguous $1..N$
  - Schedule: if `end_time` specified, must be $> \text{start\_time}$ and $> \text{now()}$
- **Response (`200 OK`):** Published Test object with `status = 'PUBLISHED'`. Emits `TEST_PUBLISHED` audit log.

#### 7.1.12 Close Test
- **Endpoint:** `POST /api/v1/admin/tests/{id}/close`
- **Auth:** Required (`ROLE_ADMIN`)
- **Behavior:** Transitions test to `status = 'CLOSED'`. Locks candidate access. Emits `TEST_CLOSED` audit log.
- **Response (`200 OK`):** Closed Test object.

---

### 7.2 Candidate Test Catalog & Details (`/api/v1/tests`)

#### 7.2.1 Candidate Test Catalog
- **Endpoint:** `GET /api/v1/tests`
- **Auth:** Required (`ROLE_STUDENT` or `ROLE_ADMIN`)
- **Query Params:** `subject`, `search`, `page`, `page_size`
- **Security Guarantees:**
  - Strictly exposes only `PUBLISHED` tests (`DRAFT` and `CLOSED` tests never appear).
  - Omits `created_by`, audit metadata, and questions list.
  - Dynamically calculates `is_available` boolean based on server time window (`start_time` $\le$ `now` $\le$ `end_time`).
- **Response (`200 OK`):** Paginated candidate test summaries.

#### 7.2.2 Candidate Test Detail View
- **Endpoint:** `GET /api/v1/tests/{id}`
- **Auth:** Required (`ROLE_STUDENT` or `ROLE_ADMIN`)
- **Security Guarantees:**
  - Returns `404 Not Found` for non-published tests (no leakage of draft or closed existence).
  - **Zero Answer-Key Leakage:** Every question in `questions` array contains only `sequence_order`, `question_id`, `question_text`, `option_a`, `option_b`, `option_c`, `option_d`, `marks`, and `negative_marks`.
  - **Forbidden fields permanently omitted:** `correct_answer`, `explanation`, `tags`, `status`, `created_at`, `updated_at`.
- **Response (`200 OK`):** Sanitized Candidate Test detail payload.

---

## 8. Payload Comparison & Zero-Leakage Verification

To demonstrate compliance with core security mandates:

| Field | Admin Question Schema (`/admin/questions/*`) | Candidate Exam Schema (`/attempts/start`, `/attempts/{id}`) | Student Result Schema (`/results/{attempt_id}`) |
| :--- | :---: | :---: | :---: |
| `question_id` | Yes | Yes | Yes |
| `question_text` | Yes | Yes | Yes |
| `option_a` | Yes | Yes | Yes |
| `option_b` | Yes | Yes | Yes |
| `option_c` | Yes | Yes | Yes |
| `option_d` | Yes | Yes | Yes |
| `marks` | Yes | Yes | Yes |
| `negative_marks`| Yes | Yes | Yes |
| **`correct_answer`**| **YES** | **STRICTLY STRIPPED (NEVER PRESENT)** | **YES (Post-submission only)** |
| **`explanation`** | **YES** | **STRICTLY STRIPPED (NEVER PRESENT)** | **YES (Post-submission only)** |
| `internal_tags` | Yes | Stripped | Stripped |

---

## 9. Assessment Delivery & Attempt Engine Endpoints (Phase 4B)

### 9.1 Initiate Assessment Attempt
- **Endpoint:** `POST /api/v1/tests/{test_id}/attempts`
- **Auth:** Required (`ROLE_STUDENT`)
- **Eligibility Validation:**
  - Test must be in `PUBLISHED` status (returns `400 Bad Request` if `DRAFT` or `CLOSED`).
  - Active time window check: `start_time <= now <= end_time` (returns `400 Bad Request` if upcoming or past deadline).
  - Attempt count check: total prior attempts must be `< attempt_limit` (returns `409 Conflict` if exceeded).
- **Server Authoritative Timer:**
  - `started_at` is set to server UTC timestamp.
  - `expires_at` is calculated as $\min(\text{started\_at} + \text{duration\_minutes}, \text{test.end\_time})$.
- **Zero-Knowledge Delivery:** Response payload returns ordered questions stripped of all answer keys and explanations.
- **Response (`201 Created`):** `AttemptStartResponse` with `attempt_id`, `expires_at`, `time_remaining_seconds`, and candidate question items.

### 9.2 Get Active Attempt
- **Endpoint:** `GET /api/v1/attempts/{id}`
- **Auth:** Required (`ROLE_STUDENT` owner or `ROLE_ADMIN`)
- **Behavior:**
  - Checks if server time has crossed `expires_at`. If lapsed and attempt is `IN_PROGRESS`, automatically triggers server-authoritative auto-finalization (`AUTO_SUBMITTED`) and scores attempt.
  - Returns current attempt state, remaining seconds, question list, and recorded answers.
- **Response (`200 OK`):** `AttemptDetailResponse`

### 9.3 Save / Update Question Answer
- **Endpoint:** `PUT /api/v1/attempts/{id}/answers/{question_id}`
- **Auth:** Required (`ROLE_STUDENT` owner)
- **Request Body:** `{"selected_answer": "A"}` (options `'A'`, `'B'`, `'C'`, `'D'` or `null`)
- **Behavior:**
  - Validates attempt is `IN_PROGRESS` (returns `409 Conflict` if submitted/terminal).
  - Validates timer has not expired (triggers auto-finalization and returns `403 Forbidden` / `409 Conflict` if expired).
  - Validates question belongs to the test (`400 Bad Request` if invalid question).
  - Upserts answer selection idempotently.
- **Response (`200 OK`):** `AnswerResponse`

### 9.4 Clear Question Answer
- **Endpoint:** `DELETE /api/v1/attempts/{id}/answers/{question_id}`
- **Auth:** Required (`ROLE_STUDENT` owner)
- **Behavior:** Clears candidate choice, leaving question in unanswered state.
- **Response (`200 OK`):** `AnswerResponse` with `selected_answer = null`

### 9.5 Toggle Review Marker
- **Endpoint:** `PATCH /api/v1/attempts/{id}/answers/{question_id}/review`
- **Auth:** Required (`ROLE_STUDENT` owner)
- **Request Body:** `{"is_marked_for_review": true}`
- **Response (`200 OK`):** `AnswerResponse` with updated review flag

### 9.6 Submit Assessment Attempt
- **Endpoint:** `POST /api/v1/attempts/{id}/submit`
- **Auth:** Required (`ROLE_STUDENT` owner)
- **Behavior:**
  - **Idempotent:** If already submitted, returns existing result immediately without duplicate calculation or database rows.
  - **Atomic Finalization:** Updates `Attempt.status` to `SUBMITTED`, locks answer mutation, runs pure deterministic `ScoringService.evaluate`, creates immutable `Result` row, and records `ATTEMPT_SUBMITTED` audit log.
- **Response (`200 OK`):** `AttemptSubmitResponse` confirming submission and indicating whether result is immediately available.

### 9.7 Retrieve Attempt Result Scorecard
- **Endpoint:** `GET /api/v1/attempts/{id}/result`
- **Auth:** Required (`ROLE_STUDENT` owner or `ROLE_ADMIN`)
- **Visibility Policy:**
  - If `result_visibility = 'IMMEDIATE'`: returns full score, percentage, correct/incorrect/unanswered counts, and time taken.
  - If `result_visibility = 'DEFERRED'` and test is still `PUBLISHED`: masks numerical score and returns `result_available = false` with deferral notice.
  - If test is `CLOSED` or caller is `ROLE_ADMIN`: releases full scorecard unconditionally.
- **Response (`200 OK`):** `ResultResponse`

### 9.8 Retrieve Result Record by ID
- **Endpoint:** `GET /api/v1/results/{id}`
- **Auth:** Required (`ROLE_STUDENT` owner or `ROLE_ADMIN`)
- **Response (`200 OK`):** `ResultResponse`

---

## 10. Phase 7 — Analytics & Performance Intelligence API

### 10.1 Student Overview Analytics
- **Endpoint:** `GET /api/v1/analytics/student/overview`
- **Auth:** Required (`ROLE_STUDENT`)
- **Behavior:** Returns high-level metrics for the authenticated student including total attempts, completed attempts, average score, average percentage, highest/lowest scores, accuracy, question breakdown counts, and average completion time.
- **Response (`200 OK`):** `ApiResponse[StudentOverviewAnalytics]`

### 10.2 Student Result History
- **Endpoint:** `GET /api/v1/analytics/student/history`
- **Auth:** Required (`ROLE_STUDENT`)
- **Query Parameters:**
  - `page`: int (default: 1, min: 1)
  - `page_size`: int (default: 10, min: 1, max: 50)
  - `subject`: string (optional filter)
  - `sort_by`: string (`submitted_at`, `percentage`, `score`, `test_title`)
  - `sort_dir`: string (`asc`, `desc`)
- **Response (`200 OK`):** `ApiResponse[PaginatedStudentHistoryResponse]`

### 10.3 Student Subject Analytics
- **Endpoint:** `GET /api/v1/analytics/student/subjects`
- **Auth:** Required (`ROLE_STUDENT`)
- **Behavior:** Returns aggregate performance statistics grouped by academic subject for the student.
- **Response (`200 OK`):** `ApiResponse[list[StudentSubjectAnalytics]]`

### 10.4 Student Single Test Analytics
- **Endpoint:** `GET /api/v1/analytics/student/tests/{test_id}`
- **Auth:** Required (`ROLE_STUDENT`)
- **Behavior:** Deep-dive historical metrics for a specific test attempted by the authenticated student.
- **Response (`200 OK`):** `ApiResponse[StudentTestAnalytics]`

### 10.5 Admin Platform Overview
- **Endpoint:** `GET /api/v1/admin/analytics/overview`
- **Auth:** Required (`ROLE_ADMIN`)
- **Behavior:** Platform-wide metrics: total students, total tests, published tests, total/completed attempts, completion rate, average score, accuracy, and recent completion stream.
- **Response (`200 OK`):** `ApiResponse[AdminOverviewAnalytics]`

### 10.6 Admin Tests Analytics Catalog
- **Endpoint:** `GET /api/v1/admin/analytics/tests`
- **Auth:** Required (`ROLE_ADMIN`)
- **Query Parameters:** `page`, `page_size`, `subject`, `status`, `search`
- **Response (`200 OK`):** `ApiResponse[PaginatedAdminTestAnalyticsResponse]`

### 10.7 Admin Test In-Depth Analytics
- **Endpoint:** `GET /api/v1/admin/analytics/tests/{test_id}`
- **Auth:** Required (`ROLE_ADMIN`)
- **Behavior:** Test metrics, deterministic 10-bin score distribution, and per-question item discrimination/accuracy statistics.
- **Response (`200 OK`):** `ApiResponse[AdminTestDetailAnalytics]`

### 10.8 Admin Question Bank Analytics
- **Endpoint:** `GET /api/v1/admin/analytics/questions`
- **Auth:** Required (`ROLE_ADMIN`)
- **Query Parameters:** `page`, `page_size`, `subject`, `difficulty`, `search`
- **Response (`200 OK`):** `ApiResponse[PaginatedAdminQuestionAnalyticsResponse]`

### 10.9 Admin Subject Analytics
- **Endpoint:** `GET /api/v1/admin/analytics/subjects`
- **Auth:** Required (`ROLE_ADMIN`)
- **Behavior:** Platform-wide aggregate performance and participation metrics partitioned by academic subject.
- **Response (`200 OK`):** `ApiResponse[list[AdminSubjectAnalyticsItem]]`

---

## 11. Admin Operations APIs (Phase 8)

### 11.1 Admin Operational Dashboard
- **Endpoint:** `GET /api/v1/admin/dashboard`
- **Auth:** Required (`ROLE_ADMIN`)
- **Behavior:** Returns high-level platform operational counters (students, tests, attempts, results, questions), recent candidate attempts stream, recent tests authored, and recent audit activity.
- **Response (`200 OK`):** `ApiResponse[AdminDashboardResponse]`

### 11.2 Student Management List
- **Endpoint:** `GET /api/v1/admin/students`
- **Auth:** Required (`ROLE_ADMIN`)
- **Query Parameters:**
  - `page`: int (default: 1, min: 1)
  - `page_size`: int (default: 20, min: 1, max: 100)
  - `search`: string (optional candidate name, username, or email search)
  - `is_active`: bool (optional account status filter)
- **Response (`200 OK`):** `ApiResponse[PaginatedStudentAdminResponse]`

### 11.3 Student Detail Inspector
- **Endpoint:** `GET /api/v1/admin/students/{student_id}`
- **Auth:** Required (`ROLE_ADMIN`)
- **Path Parameters:** `student_id`: UUID
- **Behavior:** Returns full student profile, account state, and itemized history of all assessment attempts taken by the candidate.
- **Response (`200 OK`):** `ApiResponse[AdminStudentDetailResponse]`

### 11.4 Student Status Update
- **Endpoint:** `PATCH /api/v1/admin/students/{student_id}/status`
- **Auth:** Required (`ROLE_ADMIN`)
- **Path Parameters:** `student_id`: UUID
- **Request Body:**
  ```json
  {
    "is_active": false
  }
  ```
- **Behavior:** Updates candidate active status. Inactive candidates are immediately prohibited from logging in and initiating exams. Emits `ADMIN_STUDENT_STATUS_UPDATE` audit event.
- **Response (`200 OK`):** `ApiResponse[AdminStudentListItem]`

### 11.5 Candidate Attempt Management List
- **Endpoint:** `GET /api/v1/admin/attempts`
- **Auth:** Required (`ROLE_ADMIN`)
- **Query Parameters:**
  - `page`: int (default: 1, min: 1)
  - `page_size`: int (default: 20, min: 1, max: 100)
  - `test_id`: UUID (optional filter by test)
  - `status`: string (optional filter by `IN_PROGRESS`, `SUBMITTED`, `AUTO_SUBMITTED`, `EXPIRED`)
  - `search`: string (optional student name or username search)
- **Response (`200 OK`):** `ApiResponse[PaginatedAttemptAdminResponse]`

### 11.6 Attempt Detail Inspector
- **Endpoint:** `GET /api/v1/admin/attempts/{attempt_id}`
- **Auth:** Required (`ROLE_ADMIN`)
- **Path Parameters:** `attempt_id`: UUID
- **Behavior:** Returns full attempt lifecycle details, timing, submission mode, and question-by-question breakdown showing candidate responses and review flags (via outer join on test questions).
- **Response (`200 OK`):** `ApiResponse[AdminAttemptDetailResponse]`

### 11.7 Authoritative Results List
- **Endpoint:** `GET /api/v1/admin/results`
- **Auth:** Required (`ROLE_ADMIN`)
- **Query Parameters:**
  - `page`: int (default: 1, min: 1)
  - `page_size`: int (default: 20, min: 1, max: 100)
  - `test_id`: UUID (optional filter by test)
  - `search`: string (optional student name or username search)
- **Response (`200 OK`):** `ApiResponse[PaginatedResultAdminResponse]`

### 11.8 Result Detail Inspector
- **Endpoint:** `GET /api/v1/admin/results/{result_id}`
- **Auth:** Required (`ROLE_ADMIN`)
- **Path Parameters:** `result_id`: UUID
- **Behavior:** Returns authoritative evaluation details (score, max_marks, percentage, accuracy, correct/incorrect/unattempted breakdown) directly from the immutable `Result` record.
- **Response (`200 OK`):** `ApiResponse[AdminResultDetailResponse]`

### 11.9 Immutable Audit Trail
- **Endpoint:** `GET /api/v1/admin/audit-logs`
- **Auth:** Required (`ROLE_ADMIN`)
- **Query Parameters:**
  - `page`: int (default: 1, min: 1)
  - `page_size`: int (default: 20, min: 1, max: 100)
  - `event_type`: string (optional filter by event category)
  - `actor_type`: string (optional filter by `ADMIN`, `STUDENT`, `SYSTEM`)
  - `search`: string (optional search across actor or target ID)
- **Behavior:** Returns chronological audit log records with sensitive secret values (hashes, tokens, keys) automatically scrubbed and sanitized.
- **Response (`200 OK`):** `ApiResponse[PaginatedAuditLogResponse]`

### 11.10 Operational Platform Diagnostics
- **Endpoint:** `GET /api/v1/admin/settings`
- **Auth:** Required (`ROLE_ADMIN`)
- **Behavior:** Returns read-only operational specifications including runtime environment, database dialect, fixed admin account identities (passwords masked), session TTL configurations, and assessment limits.
- **Response (`200 OK`):** `ApiResponse[AdminPlatformSettingsResponse]`

---

## 12. Phase 9: Advanced Assessment, Engagement & Security

### 12.1 List Question Pools
- **Endpoint:** `GET /api/v1/admin/tests/{test_id}/pools`
- **Auth:** Required (`ROLE_ADMIN`)
- **Path Parameters:** `test_id`: UUID
- **Response (`200 OK`):** `ApiResponse[list[PoolResponse]]`

### 12.2 Create Question Pool
- **Endpoint:** `POST /api/v1/admin/tests/{test_id}/pools`
- **Auth:** Required (`ROLE_ADMIN`)
- **Path Parameters:** `test_id`: UUID
- **Request Body:**
  ```json
  {
    "name": "Organic Chemistry Pool",
    "subject": "Chemistry",
    "topic": "Organic",
    "difficulty": "MEDIUM",
    "tags": "reaction_mechanisms",
    "select_count": 5,
    "sequence_order": 1,
    "marks_per_question": "4.00",
    "negative_marks_per_question": "1.00"
  }
  ```
- **Response (`201 Created`):** `ApiResponse[PoolResponse]`

### 12.3 Validate Question Pools
- **Endpoint:** `POST /api/v1/admin/tests/{test_id}/pools/validate`
- **Auth:** Required (`ROLE_ADMIN`)
- **Path Parameters:** `test_id`: UUID
- **Behavior:** Verifies whether all configured pools have sufficient matching active questions in the Question Bank. Pre-publish guardrail.
- **Response (`200 OK`):** `ApiResponse[PoolValidationResponse]`

### 12.4 Official Assessment Leaderboard
- **Endpoint:** `GET /api/v1/tests/{test_id}/leaderboard`
- **Auth:** Optional / Authenticated (`ROLE_STUDENT` or `ROLE_ADMIN`)
- **Path Parameters:** `test_id`: UUID
- **Query Parameters:** `page` (default: 1), `page_size` (default: 20)
- **Behavior:** Evaluates deterministic rankings using finalized `Result` records with tie-breaking rules. Enforces test visibility policies (`IMMEDIATE`, `DEFERRED`, `NEVER`). Returns candidate's own rank when authenticated as a student.
- **Response (`200 OK`):** `ApiResponse[LeaderboardResponse]`

### 12.5 List Candidate Notifications
- **Endpoint:** `GET /api/v1/notifications`
- **Auth:** Required (`ROLE_STUDENT`)
- **Query Parameters:** `page` (default: 1), `page_size` (default: 20), `unread_only` (default: false)
- **Response (`200 OK`):** `ApiResponse[PaginatedNotificationResponse]`

### 12.6 Candidate Unread Notification Count
- **Endpoint:** `GET /api/v1/notifications/unread-count`
- **Auth:** Required (`ROLE_STUDENT`)
- **Response (`200 OK`):** `ApiResponse[UnreadCountResponse]`

### 12.7 Mark Notification Read
- **Endpoint:** `PATCH /api/v1/notifications/{notification_id}/read`
- **Auth:** Required (`ROLE_STUDENT`)
- **Path Parameters:** `notification_id`: UUID
- **Behavior:** Marks notification read. Strictly enforces recipient ownership (returns 403 if accessed by another student).
- **Response (`200 OK`):** `ApiResponse[NotificationResponse]`

### 12.8 Mark All Notifications Read
- **Endpoint:** `POST /api/v1/notifications/mark-all-read`
- **Auth:** Required (`ROLE_STUDENT`)
- **Response (`200 OK`):** `ApiResponse[dict[str, int]]`

### 12.9 Security Signals & Anomaly Telemetry
- **Endpoint:** `GET /api/v1/admin/security/signals`
- **Auth:** Required (`ROLE_ADMIN`)
- **Query Parameters:** `page`, `page_size`, `signal_type`, `actor_id`, `target_id`, `date_from`, `date_to`
- **Behavior:** Queries immutable audit log for assessment integrity signals (`SECURITY_SIGNAL_QUESTION_NOT_IN_ATTEMPT`, `SECURITY_SIGNAL_EXPIRED_MUTATION_ATTEMPT`, `SECURITY_SIGNAL_RATE_LIMIT_EXCEEDED`) and provides aggregate metrics.
- **Response (`200 OK`):** `ApiResponse[PaginatedSecuritySignalsResponse]`



