# Frontend Architecture: TestRank V2

**Document Identifier:** TR-FE-001  
**Status:** Approved Blueprint (Phase 0)  
**Classification:** Client Architecture & UI Engineering  
**Technology Framework:** Next.js 14+ (App Router), TypeScript, Tailwind CSS  

---

## 1. Architectural Philosophy

The TestRank V2 frontend is designed around three non-negotiable principles:
1. **Zero Assessment Authority:** The frontend acts as a high-fidelity presentation and interaction capture terminal. It never calculates scores, determines remaining test validity, or validates answer keys.
2. **Distraction-Free Ergonomics:** The candidate testing environment prioritizes focus, clarity, low cognitive load, and instant tactile feedback.
3. **Resilient Local State with Asynchronous Sync:** Network flickers or momentary lag must never cause input loss or disrupt the candidate's focus.

---

## 2. Directory & Feature Organization

The application code resides in `frontend/src/` organized according to a **feature-sliced** pattern:

```
frontend/src/
├── app/                              # Next.js App Router (pages and layouts)
│   ├── (auth)/                       # Public auth routes
│   │   ├── login/page.tsx
│   │   ├── register/page.tsx
│   │   └── admin/login/page.tsx
│   ├── (student)/                    # Student portal routes (Standard Layout)
│   │   ├── layout.tsx
│   │   ├── dashboard/page.tsx
│   │   ├── tests/page.tsx
│   │   ├── tests/[id]/page.tsx
│   │   ├── results/[attemptId]/page.tsx
│   │   └── profile/page.tsx
│   ├── (exam)/                       # Dedicated Exam Delivery (Distraction-Free)
│   │   ├── layout.tsx
│   │   └── attempt/[attemptId]/page.tsx
│   ├── (admin)/                      # Admin management portal
│   │   ├── layout.tsx
│   │   ├── admin/dashboard/page.tsx
│   │   ├── admin/questions/page.tsx
│   │   ├── admin/questions/new/page.tsx
│   │   ├── admin/questions/[id]/page.tsx
│   │   ├── admin/tests/page.tsx
│   │   ├── admin/tests/new/page.tsx
│   │   └── admin/tests/[id]/builder/page.tsx
│   ├── layout.tsx                    # Root layout (Fonts, Providers)
│   └── page.tsx                      # Root landing page
│
├── components/                       # Shared atomic UI primitives
│   ├── ui/
│   │   ├── button.tsx
│   │   ├── input.tsx
│   │   ├── card.tsx
│   │   ├── modal.tsx
│   │   ├── badge.tsx
│   │   ├── table.tsx
│   │   ├── skeleton.tsx
│   │   └── alert.tsx
│   └── feedback/
│       ├── loading-spinner.tsx
│       ├── empty-state.tsx
│       └── error-boundary.tsx
│
├── features/                         # Domain-specific logic & feature components
│   ├── auth/
│   │   ├── components/ (LoginForm, RegisterForm, AdminLoginForm)
│   │   ├── hooks/use-auth.ts
│   │   └── types/auth.types.ts
│   ├── dashboard/
│   │   ├── components/ (UpcomingTestsCard, RecentResultsWidget, MetricCard)
│   │   └── hooks/use-student-stats.ts
│   ├── tests/
│   │   ├── components/ (TestCard, TestDetailsView, InstructionsModal)
│   │   └── hooks/use-test-catalog.ts
│   ├── test-taking/                  # Assessment Engine Core UI
│   │   ├── components/
│   │   │   ├── exam-header.tsx
│   │   │   ├── exam-timer.tsx
│   │   │   ├── question-view.tsx
│   │   │   ├── option-selector.tsx
│   │   │   ├── question-palette.tsx
│   │   │   ├── exam-action-bar.tsx
│   │   │   └── submit-confirm-modal.tsx
│   │   ├── hooks/
│   │   │   ├── use-attempt-engine.ts
│   │   │   ├── use-countdown.ts
│   │   │   └── use-security-telemetry.ts
│   │   ├── context/attempt-context.tsx
│   │   └── types/attempt.types.ts
│   ├── results/
│   │   ├── components/ (ScoreCard, MetricGrid, QuestionReviewList)
│   │   └── hooks/use-result.ts
│   └── admin/
│       ├── question-bank/ (QuestionListTable, QuestionForm, MarkdownPreview)
│       └── test-builder/ (StepMetadata, StepQuestionPicker, StepOrderRules)
│
├── layouts/                          # Layout shells
│   ├── student-shell.tsx
│   ├── admin-shell.tsx
│   └── exam-shell.tsx
│
├── lib/                              # Core utilities & API infrastructure
│   ├── api-client.ts                 # Strongly typed fetch wrapper
│   ├── auth-token.ts                 # Token decoding and cookie utilities
│   ├── formatters.ts                 # Time, date, score formatters
│   └── error-handling.ts             # API error deserializer
│
├── hooks/                            # Cross-cutting custom hooks
│   ├── use-debounce.ts
│   └── use-window-size.ts
│
└── styles/
    └── globals.css                   # Tailwind directives and design tokens
```

---

## 3. Server vs. Client Component Boundaries

Next.js App Router guidelines:
- **Server Components (Default):** Static marketing pages, initial layout scaffolding, and SEO wrappers.
- **Client Components (`'use client'`):**
  - All interactive exam components (`QuestionView`, `OptionSelector`, `QuestionPalette`, `ExamTimer`).
  - Interactive admin forms and builders (`QuestionForm`, `TestBuilder`).
  - Modal dialogues, dropdown menus, and authentication forms.

---

## 4. API Client & Typed Integration Architecture

### 4.1 Strongly Typed API Client (`lib/api-client.ts`)
The client wraps native `fetch` with automatic Bearer token injection, request ID tracing, and response deserialization:

```typescript
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error: { code: string; message: string; details?: unknown[] } | null;
  meta: { timestamp: string; request_id: string };
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`/api/v1${endpoint}`, { ...options, headers });
  const result: ApiResponse<T> = await response.json();

  if (!response.ok || !result.success) {
    throw new ApiError(result.error?.message || 'Request failed', result.error?.code, response.status);
  }

  return result.data;
}
```

---

## 5. Test-Taking Experience Architecture

The candidate assessment interface is the most critical frontend module.

```
┌────────────────────────────────────────────────────────────────────────┐
│ Exam Header: Title | Question Progress (14/30) | Countdown: 44:12      │
├────────────────────────────────────────┬───────────────────────────────┤
│                                        │  Question Palette (30)        │
│  Question 14 of 30       Marks: +4/-1  │  ┌──┬──┬──┬──┬──┐             │
│                                        │  │ 1│ 2│ 3│ 4│ 5│ (Answered)  │
│  Which data structure is primarily    │  ├──┼──┼──┼──┼──┤             │
│  used in Breadth-First Search (BFS)?   │  │ 6│ 7│ 8│ 9│10│ (Review)    │
│                                        │  ├──┼──┼──┼──┼──┤             │
│  ( ) A. Stack                          │  │11│12│13│14│15│ (Active)    │
│  (•) B. Queue                          │  └──┴──┴──┴──┴──┘             │
│  ( ) C. Binary Search Tree             │                               │
│  ( ) D. Priority Queue                 │  Legend:                      │
│                                        │  [•] Answered   [?] Review    │
│  [ Clear Selection ]                   │  [ ] Unanswered [!] Expiring  │
├────────────────────────────────────────┴───────────────────────────────┤
│ [Mark for Review]      [◄ Previous]   [Next ►]          [ Submit Test ]│
└────────────────────────────────────────────────────────────────────────┘
```

### 5.1 State Machine & Persistence Architecture
1. **Local State Immediate Reflection:** Selecting an option updates local React state immediately (0ms input lag).
2. **Debounced Server Sync:** An asynchronous worker dispatches a `PUT /api/v1/attempts/{id}/answers` payload debounced at $300\text{ ms}$.
3. **Dirty & Syncing Flags:** Visual indicator shows `All changes saved` or `Syncing...`.
4. **Retry Buffer:** If a network disconnection occurs, pending answers are held in an in-memory queue and retried with exponential backoff.

### 5.2 Server-Synchronized Countdown Timer (`useCountdown`)
- The countdown calculates remaining time using the server's absolute deadline:
  $$\text{remaining\_ms} = \text{expires\_at\_timestamp} - (\text{Date.now()} + \text{client\_server\_offset})$$
- The timer ticks every $200\text{ ms}$ (to guarantee smooth second updates).
- When $\text{remaining\_ms} \le 0$, the UI triggers an auto-submit action and transitions to the loading/evaluating state.

### 5.3 Question Palette States
Every question item in the palette reflects one of four discrete visual states:
- **Active:** Current question being viewed (Distinct focus ring).
- **Answered:** Candidate has saved an option (Primary solid fill).
- **Unanswered:** No option selected (Neutral border, white background).
- **Marked for Review:** Flagged for re-checking (Warning amber badge, regardless of answered status).

---

## 6. Authentication Boundary & Route Separation

```mermaid
flowchart TD
    Req[Incoming Navigation Request] --> MW{Next.js Middleware}
    MW -->|Public Route /login, /register| Allow[Render Public View]
    MW -->|Protected Student Route /tests, /dashboard| AuthCheckStudent{Valid Token & ROLE_STUDENT?}
    MW -->|Protected Admin Route /admin/*| AuthCheckAdmin{Valid Token & ROLE_ADMIN?}
    
    AuthCheckStudent -->|Yes| RenderStudent[Render Student Shell]
    AuthCheckStudent -->|No| RedirectLogin[Redirect /login]
    
    AuthCheckAdmin -->|Yes| RenderAdmin[Render Admin Shell]
    AuthCheckAdmin -->|No| RedirectAdminLogin[Redirect /admin/login]
```

- **Student Shell:** Clean navigation banner with links to Dashboard, Tests, and Profile.
- **Admin Shell:** Left-hand administrative sidebar (Question Bank, Tests, Attempts, Analytics).
- **Exam Shell:** Fullscreen, stripped chrome layout with zero navigation links to prevent accidental page exits.

---

## 7. Responsive Architecture & Breakpoint Rules

- **Desktop ($\ge 1024\text{px}$):** Two-column assessment layout. Left column: Question prompt and choices. Right column: Fixed Question Palette and summary stats.
- **Tablet ($768\text{px} - 1023\text{px}$):** Stacked view with collapsible drawer for Question Palette.
- **Mobile ($< 768\text{px}$):** Full-width question card. Palette opens via a bottom sheet modal. Sticky bottom navigation bar for Prev / Next / Submit actions.

---

## 8. Error, Loading, and Empty State Strategies

- **Loading States:** Skeleton place-holders matching exact card and table dimensions (`components/ui/skeleton.tsx`), eliminating layout shift (CLS).
- **Empty States:** Clear illustrations and calls-to-action (e.g., "No published tests available right now. Check back later.").
- **Error Boundaries:** React error boundaries wrap each major layout tier to catch unhandled client exceptions and present a clean recovery button.
