# Database Design: TestRank V2

**Document Identifier:** TR-DATA-001  
**Status:** Approved Blueprint (Phase 0)  
**Classification:** Conceptual & Logical Data Model  
**Target RDBMS:** PostgreSQL 15+ (SQLite compatible for local development)  

---

## 1. Data Modeling Philosophy

The data architecture of TestRank V2 prioritizes **referential integrity**, **strict transactional safety**, **auditability**, and **normalized relationships**. 

- **No Schema Guesswork:** Every domain relationship is enforced by relational constraints (Foreign Keys, Unique Constraints, Check Constraints, and Composite Indexes).
- **Server-Authoritative Evaluation:** Evaluation results (`Result`) are stored as immutable snapshots, protecting historical performance records from post-hoc changes to question definitions or test scoring rules.
- **Answer Key Isolation:** While Question and Answer entities coexist within the relational database, access boundaries in the service layer strictly prohibit the transmission of answer keys into candidate payloads.
- **Migration-Driven Evolution:** All database structures will be managed exclusively through Alembic migrations.

---

## 2. Conceptual Entity-Relationship Diagram

```mermaid
erDiagram
    User ||--o| Student : "is specialized as"
    User ||--o{ AuditLog : "initiates actions"
    
    Test ||--|{ TestQuestion : "contains ordered"
    Question ||--|{ TestQuestion : "is referenced by"
    
    Student ||--o{ Attempt : "takes"
    Test ||--o{ Attempt : "is attempted in"
    
    Attempt ||--|{ AttemptAnswer : "records answers in"
    Question ||--o{ AttemptAnswer : "answers evaluate against"
    
    Attempt ||--|| Result : "produces single"

    User {
        uuid id PK
        varchar username UK
        varchar password_hash
        varchar role
        boolean is_active
        timestamp created_at
        timestamp updated_at
    }

    Student {
        uuid id PK
        uuid user_id FK,UK
        varchar display_name
        varchar discord_id
        timestamp registered_at
    }

    Test {
        uuid id PK
        varchar title
        text description
        varchar subject
        int duration_minutes
        numeric max_marks
        boolean negative_marking
        numeric default_negative_marks
        int attempt_limit
        varchar status
        varchar result_visibility
        timestamp start_time
        timestamp end_time
        timestamp created_at
    }

    Question {
        uuid id PK
        text question_text
        text option_a
        text option_b
        text option_c
        text option_d
        varchar correct_answer
        numeric marks
        numeric negative_marks
        varchar difficulty
        varchar subject
        varchar topic
        text explanation
        timestamp created_at
    }

    TestQuestion {
        uuid id PK
        uuid test_id FK
        uuid question_id FK
        int sequence_order
        numeric override_marks
        numeric override_negative_marks
    }

    Attempt {
        uuid id PK
        uuid student_id FK
        uuid test_id FK
        int attempt_number
        varchar status
        timestamp started_at
        timestamp expires_at
        timestamp submitted_at
        jsonb telemetry_metadata
    }

    AttemptAnswer {
        uuid id PK
        uuid attempt_id FK
        uuid question_id FK
        varchar selected_option
        boolean is_marked_for_review
        timestamp answered_at
    }

    Result {
        uuid id PK
        uuid attempt_id FK,UK
        numeric total_score
        numeric max_score
        numeric percentage
        int correct_count
        int incorrect_count
        int unanswered_count
        int time_taken_seconds
        timestamp generated_at
    }

    AuditLog {
        uuid id PK
        varchar event_type
        varchar actor_id
        varchar actor_role
        varchar target_type
        varchar target_id
        varchar ip_address
        jsonb metadata
        timestamp created_at
    }
```

---

## 3. Core Entity Specifications

### 3.1 User (`users`)
**Purpose:** Central authentication identity record. Supports students and tracks system accounts.
> Note: Admin identities can be represented as system users or resolved directly against secure environment configuration; modeling them in the relational schema allows audit log foreign keys to reference all system actors.

| Field | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | No | `gen_random_uuid()` | Primary Key |
| `username` | `VARCHAR(64)` | No | - | Unique login identifier (normalized lowercase) |
| `password_hash`| `VARCHAR(255)`| No | - | Argon2id cryptographic hash |
| `role` | `VARCHAR(32)` | No | `'ROLE_STUDENT'` | Access role (`ROLE_STUDENT`, `ROLE_ADMIN`) |
| `is_active` | `BOOLEAN` | No | `TRUE` | Soft-disable switch for account deactivation |
| `created_at` | `TIMESTAMP WITH TZ` | No | `NOW()` | Timestamp of creation |
| `updated_at` | `TIMESTAMP WITH TZ` | No | `NOW()` | Timestamp of last modification |

- **Primary Key:** `id`
- **Unique Constraints:** `uq_users_username` on `(username)`
- **Indexes:** `idx_users_username` on `(username)`, `idx_users_role` on `(role)`
- **Relationships:** One-to-One with `Student`. One-to-Many with `AuditLog`.
- **Lifecycle:** Created upon student registration; updated on profile changes; soft-deactivated via `is_active=False`.

---

### 3.2 Student (`students`)
**Purpose:** Profile and academic attributes associated with candidate accounts.

| Field | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | No | `gen_random_uuid()` | Primary Key |
| `user_id` | `UUID` | No | - | Foreign Key to `users.id` |
| `display_name`| `VARCHAR(100)`| No | - | Candidate's public/academic display name |
| `discord_id` | `VARCHAR(64)` | Yes | `NULL` | Optional external Discord snowflake identifier |
| `registered_at`| `TIMESTAMP WITH TZ` | No | `NOW()` | Registration timestamp |

- **Primary Key:** `id`
- **Foreign Keys:** `fk_students_user_id` references `users(id)` ON DELETE CASCADE
- **Unique Constraints:** `uq_students_user_id` on `(user_id)`, `uq_students_discord_id` on `(discord_id)` WHERE `discord_id IS NOT NULL`
- **Indexes:** `idx_students_user_id` on `(user_id)`, `idx_students_discord_id` on `(discord_id)`
- **Relationships:** Belongs to `User`. Has many `Attempts`.

---

### 3.3 Test (`tests`)
**Purpose:** Assessment metadata, scheduling rules, duration, and publication lifecycle.

| Field | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | No | `gen_random_uuid()` | Primary Key |
| `title` | `VARCHAR(200)`| No | - | Official title of the assessment |
| `description`| `TEXT` | Yes | `NULL` | Markdown description / syllabus details |
| `instructions`| `TEXT` | Yes | `NULL` | Candidate test instructions and code of conduct |
| `subject` | `VARCHAR(100)`| No | - | Academic subject classification (e.g., Mathematics, CS) |
| `topics` | `VARCHAR(255)`| Yes | `NULL` | Comma-delimited list of covered syllabus topics |
| `difficulty` | `VARCHAR(20)` | No | `'MEDIUM'` | Overall test difficulty (`EASY`, `MEDIUM`, `HARD`, `MIXED`) |
| `duration_minutes`| `INTEGER` | No | - | Time allowed in minutes ($\ge 1$) |
| `max_marks` | `NUMERIC(6,2)`| No | `0.00` | Total maximum attainable score (computed automatically) |
| `negative_marking`| `BOOLEAN` | No | `TRUE` | Flag enabling deduction for wrong answers |
| `default_negative_marks`| `NUMERIC(4,2)`| No | `1.00` | Default penalty deducted for wrong answer |
| `allow_negative_total`| `BOOLEAN` | No | `FALSE` | Allow total test score to fall below zero |
| `question_count`| `INTEGER` | No | `0` | Number of attached questions (computed automatically) |
| `attempt_limit`| `INTEGER` | No | `1` | Maximum attempts allowed per student |
| `status` | `VARCHAR(20)` | No | `'DRAFT'` | State: `'DRAFT'`, `'PUBLISHED'`, `'CLOSED'` |
| `result_visibility`| `VARCHAR(20)` | No | `'IMMEDIATE'`| Release policy: `'IMMEDIATE'`, `'DEFERRED'` |
| `ranking_visibility`| `VARCHAR(20)` | No | `'IMMEDIATE'`| Rank release policy: `'IMMEDIATE'`, `'DEFERRED'`, `'HIDDEN'` |
| `start_time` | `TIMESTAMP WITH TZ` | Yes | `NULL` | Beginning of scheduled availability window |
| `end_time` | `TIMESTAMP WITH TZ` | Yes | `NULL` | Hard cutoff for test availability |
| `created_by` | `UUID` | Yes | `NULL` | Admin User ID who authored the test |
| `created_at` | `TIMESTAMP WITH TZ` | No | `NOW()` | Timestamp of authoring |
| `updated_at` | `TIMESTAMP WITH TZ` | No | `NOW()` | Timestamp of last modification |

- **Primary Key:** `id`
- **Check Constraints:** 
  - `chk_tests_duration`: `duration_minutes > 0`
  - `chk_tests_status`: `status IN ('DRAFT', 'PUBLISHED', 'CLOSED')`
  - `chk_tests_difficulty`: `difficulty IN ('EASY', 'MEDIUM', 'HARD', 'MIXED')`
  - `chk_tests_result_vis`: `result_visibility IN ('IMMEDIATE', 'DEFERRED')`
  - `chk_tests_ranking_vis`: `ranking_visibility IN ('IMMEDIATE', 'DEFERRED', 'HIDDEN')`
  - `chk_tests_schedule`: `(start_time IS NULL AND end_time IS NULL) OR (start_time < end_time)`
- **Indexes:** `idx_tests_status` on `(status)`, `idx_tests_subject` on `(subject)`, `idx_tests_difficulty` on `(difficulty)`, `idx_tests_created_at` on `(created_at)`
- **Relationships:** Has many `TestQuestion` mappings. Has many `Attempt` sessions (Phase 4B).
- **Lifecycle:** Starts as `DRAFT` $\to$ transitions to `PUBLISHED` (locks structural modifications) $\to$ transitions to `CLOSED` (ends access).
- **Status (Phase 4A):** Fully implemented and verified with migration `4a7f29b01c3e_create_test_and_test_question_tables`.

---

### 3.4 Question (`questions`)
**Purpose:** Reusable question item bank with options, answer keys, scoring weights, and solutions.

| Field | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | No | `gen_random_uuid()` | Primary Key |
| `question_text`| `TEXT` | No | - | Question content (Markdown / LaTeX syntax) |
| `option_a` | `TEXT` | No | - | Option A text |
| `option_b` | `TEXT` | No | - | Option B text |
| `option_c` | `TEXT` | No | - | Option C text |
| `option_d` | `TEXT` | No | - | Option D text |
| `correct_answer`| `CHAR(1)` | No | - | Designated correct option: `'A'`, `'B'`, `'C'`, or `'D'` |
| `marks` | `NUMERIC(4,2)`| No | `4.00` | Points awarded for correct selection |
| `negative_marks`| `NUMERIC(4,2)`| No | `1.00` | Points deducted for incorrect selection |
| `subject` | `VARCHAR(100)`| No | - | Academic subject classification |
| `topic` | `VARCHAR(100)`| Yes | `NULL` | Topic within subject |
| `subtopic` | `VARCHAR(100)`| Yes | `NULL` | Specific subtopic |
| `difficulty` | `VARCHAR(20)` | No | `'MEDIUM'` | Difficulty: `'EASY'`, `'MEDIUM'`, `'HARD'` |
| `tags` | `VARCHAR(255)`| Yes | `NULL` | Comma-delimited search tags |
| `explanation`| `TEXT` | Yes | `NULL` | Pedagogical rationale and solution steps |
| `status` | `VARCHAR(20)` | No | `'ACTIVE'` | Item status: `'ACTIVE'`, `'ARCHIVED'` |
| `created_at` | `TIMESTAMP WITH TZ` | No | `NOW()` | Item creation timestamp |
| `updated_at` | `TIMESTAMP WITH TZ` | No | `NOW()` | Last modification timestamp |

- **Primary Key:** `id`
- **Check Constraints:**
  - `chk_questions_answer`: `correct_answer IN ('A', 'B', 'C', 'D')`
  - `chk_questions_difficulty`: `difficulty IN ('EASY', 'MEDIUM', 'HARD')`
  - `chk_questions_status`: `status IN ('ACTIVE', 'ARCHIVED', 'INACTIVE')`
  - `chk_questions_marks`: `marks > 0`
  - `chk_questions_negative_marks`: `negative_marks >= 0`
- **Indexes:** `idx_questions_subject_topic` on `(subject, topic)`, `idx_questions_difficulty` on `(difficulty)`, `idx_questions_status` on `(status)`
- **Relationships:** Linked to `Test` entities via `TestQuestion`.
- **Status (Phase 3):** Fully implemented and verified with reversible migration `8d0cbcc8e28f_create_question_bank_table`.

---

### 3.5 TestQuestion (`test_questions`)
**Purpose:** Join table linking Questions to Tests with explicit ordering and optional score overrides.

| Field | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | No | `gen_random_uuid()` | Primary Key |
| `test_id` | `UUID` | No | - | Foreign Key referencing `tests(id)` |
| `question_id`| `UUID` | No | - | Foreign Key referencing `questions(id)` |
| `sequence_order`| `INTEGER` | No | - | Display order in the test ($1, 2, 3...$) |
| `override_marks`| `NUMERIC(4,2)`| Yes | `NULL` | Custom marks overriding question default |
| `override_negative_marks`| `NUMERIC(4,2)`| Yes | `NULL` | Custom negative marks override |
| `created_at` | `TIMESTAMP WITH TZ` | No | `NOW()` | Mapping creation timestamp |

- **Primary Key:** `id`
- **Foreign Keys:**
  - `fk_test_questions_test_id` references `tests(id)` ON DELETE CASCADE
  - `fk_test_questions_question_id` references `questions(id)` ON DELETE RESTRICT
- **Unique Constraints:**
  - `uq_test_questions_test_seq` on `(test_id, sequence_order)`
  - `uq_test_questions_test_question` on `(test_id, question_id)`
- **Check Constraints:**
  - `chk_test_questions_seq`: `sequence_order > 0`
- **Indexes:** `idx_test_questions_test_seq` on `(test_id, sequence_order)`
- **Status (Phase 4A):** Fully implemented and verified with migration `4a7f29b01c3e_create_test_and_test_question_tables`.

---

### 3.6 Attempt (`attempts`)
**Purpose:** A student's active or completed test-taking session.

| Field | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | No | `gen_random_uuid()` | Primary Key |
| `student_id` | `UUID` | No | - | Foreign Key referencing `students(id)` |
| `test_id` | `UUID` | No | - | Foreign Key referencing `tests(id)` |
| `attempt_number`| `INTEGER` | No | `1` | Ordinal attempt index (1, 2, etc.) |
| `status` | `VARCHAR(20)` | No | `'IN_PROGRESS'` | `'IN_PROGRESS'`, `'SUBMITTED'`, `'EXPIRED'`, `'VOIDED'` |
| `started_at` | `TIMESTAMP WITH TZ` | No | `NOW()` | Session start timestamp |
| `expires_at` | `TIMESTAMP WITH TZ` | No | - | Strict server-calculated expiration deadline |
| `submitted_at`| `TIMESTAMP WITH TZ` | Yes | `NULL` | Finalization timestamp |
| `telemetry_metadata`| `JSONB` | Yes | `'{}'` | JSON audit of client browser events |

- **Primary Key:** `id`
- **Foreign Keys:**
  - `fk_attempts_student_id` references `students(id)` ON DELETE CASCADE
  - `fk_attempts_test_id` references `tests(id)` ON DELETE CASCADE
- **Check Constraints:**
  - `chk_attempts_status`: `status IN ('IN_PROGRESS', 'SUBMITTED', 'EXPIRED', 'VOIDED')`
  - `chk_attempts_expiry`: `expires_at > started_at`
- **Unique Constraints:** `uq_attempts_student_test_num` on `(student_id, test_id, attempt_number)`
- **Indexes:** 
  - `idx_attempts_student_status` on `(student_id, status)`
  - `idx_attempts_test_status` on `(test_id, status)`
  - `idx_attempts_expiry_reaper` on `(status, expires_at)` WHERE `status = 'IN_PROGRESS'`
- **Relationships:** Belongs to `Student` and `Test`. Has many `AttemptAnswer` rows. Has one `Result`.
- **Lifecycle:** Initialized as `IN_PROGRESS` $\to$ transitions to `SUBMITTED` upon explicit student trigger OR `AUTO_SUBMITTED` upon deadline lapse.
- **Status (Phase 4B):** Fully implemented and verified with migration `9c2f581e7d0a_create_attempts_answers_and_results_tables`.

---

### 3.7 AttemptAnswer (`attempt_answers`)
**Purpose:** Stores candidate selections and review markers for specific questions within an attempt.

| Field | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | No | `gen_random_uuid()` | Primary Key |
| `attempt_id` | `UUID` | No | - | Foreign Key referencing `attempts(id)` |
| `question_id`| `UUID` | No | - | Foreign Key referencing `questions(id)` |
| `selected_option`| `CHAR(1)` | Yes | `NULL` | Candidate's choice: `'A'`, `'B'`, `'C'`, `'D'`, or `NULL` |
| `is_marked_for_review`| `BOOLEAN`| No | `FALSE` | Candidate review marker flag |
| `answered_at`| `TIMESTAMP WITH TZ` | No | `NOW()` | Timestamp of last selection modification |

- **Primary Key:** `id`
- **Foreign Keys:**
  - `fk_attempt_answers_attempt_id` references `attempts(id)` ON DELETE CASCADE
  - `fk_attempt_answers_question_id` references `questions(id)` ON DELETE RESTRICT
- **Check Constraints:**
  - `chk_attempt_answers_choice`: `selected_option IS NULL OR selected_option IN ('A', 'B', 'C', 'D')`
- **Unique Constraints:** `uq_attempt_answers_att_q` on `(attempt_id, question_id)`
- **Indexes:** `idx_attempt_answers_att` on `(attempt_id)`
- **Status (Phase 4B):** Fully implemented and verified with migration `9c2f581e7d0a_create_attempts_answers_and_results_tables`.

---

### 3.8 Result (`results`)
**Purpose:** Finalized, immutable evaluation of a submitted or expired attempt.

| Field | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | No | `gen_random_uuid()` | Primary Key |
| `attempt_id` | `UUID` | No | - | Foreign Key referencing `attempts(id)` |
| `total_score`| `NUMERIC(6,2)`| No | `0.00` | Net calculated score (clamped $\ge 0$) |
| `max_score` | `NUMERIC(6,2)`| No | `0.00` | Maximum attainable score for the test |
| `percentage` | `NUMERIC(5,2)`| No | `0.00` | Total score as percentage ($0.00$ to $100.00$) |
| `correct_count`| `INTEGER` | No | `0` | Number of questions answered correctly |
| `incorrect_count`| `INTEGER` | No | `0` | Number of questions answered incorrectly |
| `unanswered_count`| `INTEGER` | No | `0` | Number of questions left unanswered |
| `time_taken_seconds`| `INTEGER`| No | `0` | Elapsed duration in seconds |
| `generated_at`| `TIMESTAMP WITH TZ` | No | `NOW()` | Evaluation timestamp |

- **Primary Key:** `id`
- **Foreign Keys:**
  - `fk_results_attempt_id` references `attempts(id)` ON DELETE CASCADE
  - `fk_results_student_id` references `students(id)` ON DELETE CASCADE
  - `fk_results_test_id` references `tests(id)` ON DELETE CASCADE
- **Unique Constraints:** `uq_results_attempt_id` on `(attempt_id)` (strictly 1:1 relationship)
- **Check Constraints:**
  - `chk_results_counts`: `correct_count >= 0 AND incorrect_count >= 0 AND unanswered_count >= 0`
  - `chk_results_percentage`: `percentage >= 0.00 AND percentage <= 100.00`
- **Indexes:** `idx_results_score` on `(total_score)`, `idx_results_test_score` on `(test_id, total_score DESC)`
- **Status (Phase 4B):** Fully implemented and verified with migration `9c2f581e7d0a_create_attempts_answers_and_results_tables`.

---

### 3.9 AuditLog (`audit_logs`)
**Purpose:** Immutable record of security and administrative operations across the platform.

| Field | Type | Nullable | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `UUID` | No | `gen_random_uuid()` | Primary Key |
| `event_type` | `VARCHAR(64)` | No | - | Identifier (e.g., `AUTH_LOGIN`, `TEST_PUBLISHED`) |
| `actor_id` | `VARCHAR(64)` | No | - | Identity of the initiator (User UUID or `ADMIN_1`) |
| `actor_role` | `VARCHAR(32)` | No | - | Role of the initiator at time of event |
| `target_type`| `VARCHAR(64)` | Yes | `NULL` | Target entity type (`TEST`, `QUESTION`, `ATTEMPT`) |
| `target_id` | `VARCHAR(64)` | Yes | `NULL` | ID of target entity |
| `ip_address` | `VARCHAR(45)` | Yes | `NULL` | Client IP address (IPv4 or IPv6) |
| `metadata` | `JSONB` | Yes | `'{}'` | Structured JSON context for the event |
| `created_at` | `TIMESTAMP WITH TZ` | No | `NOW()` | Timestamp of the event |

- **Primary Key:** `id`
- **Indexes:**
  - `idx_audit_logs_event_type` on `(event_type)`
  - `idx_audit_logs_actor` on `(actor_id)`
  - `idx_audit_logs_created_at` on `(created_at)`

---

## 4. Potential Future Entities (Post-V2 Core)

To ensure future architectural compatibility without premature implementation:
- **`Topic` & `Subject` Entities:** Currently modeled as normalized `VARCHAR` strings in `questions`. Future phases can introduce dedicated relational lookup tables to support hierarchical taxonomy trees.
- **`Tag` Entity:** Currently modeled as comma-delimited strings; can be normalized into `tags` and `question_tags` join tables.
- **`QuestionPool`:** Dynamic grouping of questions allowing tests to specify "select $K$ random questions from Pool $P$".
- **`Leaderboard`:** Materialized view or periodic table snapshot recording cohort percentiles and rankings.
- **`Notification`:** Multi-channel event queue for test availability and reminder alerts.

---

## 5. Relational Integrity & Transaction Rules

1. **Atomic Scoring Transaction:** When an attempt is submitted:
   ```sql
   BEGIN TRANSACTION;
   -- 1. Lock Attempt row for update
   SELECT * FROM attempts WHERE id = :attempt_id FOR UPDATE;
   -- 2. Validate status == 'IN_PROGRESS'
   -- 3. Calculate score from attempt_answers vs questions
   -- 4. INSERT INTO results ...
   -- 5. UPDATE attempts SET status = 'SUBMITTED', submitted_at = NOW() WHERE id = :attempt_id;
   COMMIT;
   ```
2. **Cascading Deletions:** Deleting a test cascades to `test_questions` and `attempts` (in development/staging environments). In production, tests with existing attempts cannot be deleted (`ON DELETE RESTRICT` via application policy).
3. **No Migration Shortcuts:** No table creation or alter statements will run outside Alembic migration files.
