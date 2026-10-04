# Design System & UI Specification: TestRank V2

**Document Identifier:** TR-DS-001  
**Status:** Approved Blueprint (Phase 0)  
**Classification:** Design Tokens & Component Standards  
**Aesthetic Profile:** Clean, Modern, Minimal, High-Contrast, Distraction-Free  

---

## 1. Design Philosophy

TestRank V2 is a serious assessment platform. Its user interface is engineered to eliminate unnecessary cognitive overhead, decorative gimmicks, and visual distractions. 

### Core Principles
1. **Utility & Clarity Over Decoration:** No decorative gradients, gratuitous motion graphics, or whimsical rounded styling. Every pixel exists to serve candidate comprehension or administrative efficiency.
2. **High Legibility:** Typography and contrast levels are calibrated for prolonged reading during high-stakes exams.
3. **Ergonomic Tactility:** Buttons, options, and inputs offer immediate, unambiguous visual state confirmation.
4. **Accessibility First:** Strict adherence to WCAG 2.1 AA standards for keyboard traversal and color contrast.

---

## 2. Typography

The typographic hierarchy relies on a modern, highly legible sans-serif font stack with dedicated monospace formatting for code and technical terms.

### 2.1 Font Families
- **Primary Body & Interface:** `Inter`, `-apple-system`, `BlinkMacSystemFont`, `"Segoe UI"`, `Roboto`, `sans-serif`
- **Monospace (Code / Math / IDs):** `JetBrains Mono`, `"Fira Code"`, `Menlo`, `monospace`

### 2.2 Scale & Hierarchy

| Token | Class | Size | Line Height | Weight | Typical Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `display-1` | `text-3xl font-bold` | $30\text{px}$ ($1.875\text{rem}$) | $36\text{px}$ | 700 | Main Dashboard Heading, Score Displays |
| `heading-1` | `text-2xl font-semibold` | $24\text{px}$ ($1.5\text{rem}$) | $32\text{px}$ | 600 | Section Titles, Test Titles |
| `heading-2` | `text-xl font-semibold` | $20\text{px}$ ($1.25\text{rem}$) | $28\text{px}$ | 600 | Card Headers, Modal Titles |
| `heading-3` | `text-lg font-medium` | $18\text{px}$ ($1.125\text{rem}$) | $26\text{px}$ | 500 | Question Prompts |
| `body-base` | `text-base font-normal` | $16\text{px}$ ($1.0\text{rem}$) | $24\text{px}$ | 400 | Question Choices, Body Copy |
| `body-sm` | `text-sm font-normal` | $14\text{px}$ ($0.875\text{rem}$) | $20\text{px}$ | 400 | Form Labels, Table Cells, Hints |
| `caption` | `text-xs font-medium` | $12\text{px}$ ($0.75\text{rem}$) | $16\text{px}$ | 500 | Badges, Timestamps, Palette Labels |

---

## 3. Color Tokens

The color system is derived from a crisp slate palette with deliberate, semantic accents.

### 3.1 Neutral & Surface Grays
- `surface-canvas`: `#F8FAFC` (`slate-50`) — Page background
- `surface-card`: `#FFFFFF` (`white`) — Cards, modals, test sheets
- `surface-subtle`: `#F1F5F9` (`slate-100`) — Inputs, secondary buttons, headers
- `border-subtle`: `#E2E8F0` (`slate-200`) — Standard borders and dividers
- `border-focus`: `#0F172A` (`slate-900`) — High-visibility active outlines
- `text-primary`: `#0F172A` (`slate-900`) — Primary headings and body copy
- `text-secondary`: `#475569` (`slate-600`) — Subheaders, meta descriptions
- `text-muted`: `#94A3B8` (`slate-400`) — Placeholder text, disabled labels

### 3.2 Brand & Primary Tokens
- `primary`: `#0F172A` (`slate-900`) — Primary buttons, active tabs
- `primary-hover`: `#1E293B` (`slate-800`)
- `primary-active`: `#334155` (`slate-700`)
- `primary-contrast`: `#FFFFFF`

### 3.3 Semantic Accents

| Semantic Role | Token | Color Hex | Tailwind Equivalent | Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **Success** | `color-success` | `#059669` | `emerald-600` | Correct answers, submitted tests, passing badges |
| **Warning** | `color-warning` | `#D97706` | `amber-600` | Marked for review, expiring timer (<5 mins) |
| **Danger** | `color-danger` | `#DC2626` | `red-600` | Incorrect answers, negative marks, void actions |
| **Info** | `color-info` | `#2563EB` | `blue-600` | System notices, active question outline |

### 3.4 Assessment-Specific Palette Tokens

| State | Palette Swatch Appearance | Tailwind Token Combination |
| :--- | :--- | :--- |
| **Answered** | Solid slate-900 background, white text | `bg-slate-900 text-white font-medium` |
| **Unanswered** | White background, slate-200 border, slate-700 text | `bg-white border border-slate-300 text-slate-700` |
| **Marked for Review** | Amber-500 background, white text | `bg-amber-500 text-white font-medium` |
| **Review & Answered** | Amber-600 background with small white dot | `bg-amber-600 text-white ring-2 ring-amber-300` |
| **Current Active** | 2px solid blue-600 focus ring | `ring-2 ring-blue-600 ring-offset-2` |

---

## 4. Spacing, Geometry & Elevation

### 4.1 Spacing Scale (4px Baseline)
- `space-1`: $4\text{px}$
- `space-2`: $8\text{px}$
- `space-3`: $12\text{px}$
- `space-4`: $16\text{px}$ (Standard component padding)
- `space-6`: $24\text{px}$ (Card interior padding)
- `space-8`: $32\text{px}$ (Section gaps)
- `space-12`: $48\text{px}$ (Page layout margins)

### 4.2 Border Radius
We prefer crisp, architectural geometry over bubble-like rounding:
- `rounded-sm`: $2\text{px}$ (Small badges, tags)
- `rounded`: $4\text{px}$ (Standard buttons, inputs, table rows)
- `rounded-md`: $6\text{px}$ (Cards, modals, question options)
- `rounded-full`: Circular (Avatars, radio indicators)

### 4.3 Elevation & Shadows
We favor clean borders (`1px solid #E2E8F0`) over soft, diffuse drop shadows.
- `elevation-flat`: `border border-slate-200 shadow-none` (Default card styling)
- `elevation-raised`: `border border-slate-200 shadow-sm` (Dropdowns, popovers)
- `elevation-modal`: `shadow-lg border border-slate-200` (Submission confirmation modals)

---

## 5. Component Design Standards

### 5.1 Buttons
- **Primary:** Dark solid (`bg-slate-900 text-white hover:bg-slate-800 active:bg-slate-700`).
- **Secondary:** Neutral solid (`bg-slate-100 text-slate-900 hover:bg-slate-200`).
- **Outline:** Crisp border (`border border-slate-300 text-slate-700 hover:bg-slate-50`).
- **Destructive:** Red accent (`bg-red-600 text-white hover:bg-red-700`).
- **States:** All buttons include explicit `:focus-visible` ring outlines (`focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2`).

### 5.2 Input Controls
- Standard height: $40\text{px}$ (`h-10 px-3 py-2`).
- Border: `border border-slate-300 rounded focus:border-slate-900 focus:ring-1 focus:ring-slate-900`.
- Error state: `border-red-500 focus:border-red-600 focus:ring-red-600`.

### 5.3 Assessment Question Option Card
Candidate multiple-choice options are styled as full-width interactive cards:
- **Default State:** `border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer p-4 rounded-md flex items-center gap-3`
- **Selected State:** `border-2 border-slate-900 bg-slate-50 font-medium`
- **Option Indicator:** Circular badge `(A)`, `(B)`, `(C)`, `(D)` on the left.

### 5.4 Data Tables (Admin Console)
- Clean, borders-only format: `divide-y divide-slate-200`.
- Header: `bg-slate-50 text-slate-600 text-xs font-semibold uppercase tracking-wider py-3 px-4`.
- Rows: `hover:bg-slate-50/80 transition-colors py-3 px-4 text-sm text-slate-900`.

### 5.5 Status Badges
- `DRAFT`: `bg-slate-100 text-slate-700 border border-slate-200`
- `PUBLISHED`: `bg-emerald-50 text-emerald-700 border border-emerald-200`
- `CLOSED`: `bg-rose-50 text-rose-700 border border-rose-200`
- `EASY`: `bg-green-50 text-green-700`
- `MEDIUM`: `bg-blue-50 text-blue-700`
- `HARD`: `bg-purple-50 text-purple-700`

---

## 6. Feedback & Empty States

### 6.1 Skeleton Screens
- Shimmer animated rectangles (`animate-pulse bg-slate-200 rounded`) mirror actual content layouts to prevent cumulative layout shifts (CLS).

### 6.2 Empty States
- Composed of:
  1. Subtle monochromatic icon (24px or 32px stroke icon)
  2. Descriptive header ("No questions found")
  3. Actionable subtext ("Add your first question to the question bank to start building tests.")
  4. Primary Call-to-Action button.

---

## 7. Accessibility (WCAG 2.1 AA)

- **Color Contrast:** Text-to-background contrast exceeds $4.5:1$ across all interface states.
- **Keyboard Traversal:** Candidates can complete an entire test using keyboard navigation:
  - `Tab` / `Shift+Tab`: Move between Question navigation and choices.
  - `A`, `B`, `C`, `D`: Select options directly via hotkeys.
  - `J` / `K` or `Left` / `Right`: Previous / Next question.
  - `M`: Toggle "Mark for Review".
- **Focus Rings:** Distinct, non-overlapping 2px rings for all active elements.
