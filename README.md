# LogLens — Asynchronous Log Investigation & Diagnostics Platform

LogLens is a full-stack MERN + TypeScript observability and log investigation platform built for asynchronous log ingestion, normalized error-pattern grouping, severity/timeline diagnostics, and Super Admin platform governance.

---

## Repositories

- **Backend (`loglens-backend`):** [karthikeyan11-dev/LogLens-backend](https://github.com/karthikeyan11-dev/LogLens-backend)
- **Frontend (`loglens-web`):** [karthikeyan11-dev/LogLens-web](https://github.com/karthikeyan11-dev/LogLens-web)

---

## Features & Functionality

### User Workspace & Log Investigation

- **Verified 3-Step Authentication & Security:**
  - Registration with 3-step **Email OTP Verification** (`Name & Email` → `6-Digit OTP` → `Password`), server-side **30s resend cooldown** (`.env`-configurable), single-use hashed verification tokens, and single Welcome Email delivery on registration.
  - Password reset via 3-step OTP flow with atomic token consumption and session revocation.
  - Stateless JWT access tokens (`15m`) paired with rotating, hashed refresh sessions (`7d`) and automatic replay-theft detection.
- **Asynchronous Log Ingestion & Parsing:**
  - Upload `.log` / `.txt` files stored temporarily in Redis (with configurable TTL) and processed asynchronously by BullMQ workers.
  - Multi-format parser extracts timestamps, severity levels (`FATAL`, `ERROR`, `WARN`, `INFO`, `DEBUG`, `TRACE`, `UNKNOWN`), loggers, messages, and malformed lines.
  - Automated email notifications on log processing completion/failure.
- **Analytics, Error Grouping & Investigation:**
  - **Workspace Overview:** Bento KPI cards, Hourly UTC Activity Timeline with interactive tooltips, Severity Distribution, and Recent Log Files.
  - **File Investigation:** File-level severity breakdown, hourly timeline, deduplicated **Repeated Error Groups** (fingerprinted patterns with occurrence counts and `firstSeen`/`lastSeen`), and drill-down filtering.
  - **High-Speed Filtering & CSV Export:** Cursor-paginated log entries and files, debounced search, date-range picker, infinite-scroll logger/filename dropdowns, and formula-injection-safe CSV investigation report export.

### Super Admin Governance

- **Platform Metrics Dashboard:** Platform-wide user counts, active/inactive breakdown, file processing outcome donut chart, ingestion quality bars, and total ingested storage.
- **User Management:** Debounced search, `All | Active | Inactive` status toggle, role filtering, sorting, and account activation/deactivation (with Super Admin & self-protection guards).
- **Contact Inquiries & Bug Reports:** Public landing-page `#contact` form (`Discussion` & `Bug Report` categories) persisted in MongoDB, with a dedicated Super Admin triage console (`/dashboard/admin/inquiries`) supporting `Open` → `In Review` → `Resolved` status workflows.

---

## Technologies Used

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, TanStack React Query, React Router v7, Axios, Lucide React, OpenAPI Generator (`typescript-axios`)
- **Backend:** Node.js 20+, Express, TypeScript, OpenAPI 3.0.3 (`express-openapi-validator`, Redocly, `openapi-typescript`), Zod, Pino
- **Database & Queues:** MongoDB (Mongoose / Typegoose), Redis, BullMQ
- **Email:** Brevo (`@getbrevo/brevo`) & Console provider for local development
- **Testing & Quality:** Jest, React Testing Library, `ts-jest`, ESLint, Prettier

---

## Application Architecture

```mermaid
flowchart LR
  Web["loglens-web (React + Vite + TanStack Query)"] -->|"REST + OpenAPI Contract"| API["loglens-backend (Express + OpenAPI Validator)"]
  API -->|"Users, Logs, ErrorGroups, OTPs, Inquiries"| Mongo[("MongoDB (Typegoose)")]
  API -->|"Temp File Buffer + BullMQ Jobs"| Redis[("Redis + BullMQ")]
  Worker["Background Workers (logProcessing & email)"] -->|"Consume Jobs"| Redis
  Worker -->|"Persist Entries & ErrorGroups"| Mongo
  Worker -->|"Send OTP & Notifications"| Mail["Brevo / Console Email Provider"]
```

- **Contract-First API:** Endpoints originate in `loglens-backend/openapi/` (`openapi.yaml`), are validated at runtime by `express-openapi-validator`, generate backend TypeScript types (`openapi-typescript`), and generate the frontend Axios SDK (`pnpm generate:sdk`).
- **Layered Backend:** `route/index.ts` (role registry) → `controller/` (thin typed handlers) → `service/` (business logic) → `repo/` (MongoDB queries) → `transformer/` (safe DTO mapping).
- **Container–Component Frontend:** `containers/` own queries, mutations, and state; `components/` are purely presentational; copy, routes, and configuration live in `constants/`.

---

## Setup & Installation

### Prerequisites

- **Node.js** 20+
- **pnpm** 10+
- **Docker & Docker Compose** (for MongoDB and Redis)

### 1. Clone Both Repositories

```bash
git clone https://github.com/karthikeyan11-dev/LogLens-backend.git loglens-backend
git clone https://github.com/karthikeyan11-dev/LogLens-web.git loglens-web
```

### 2. Backend Setup (`loglens-backend`)

```bash
cd loglens-backend
pnpm install
cp .env.example .env
```

Update `.env` with your local credentials (for local evaluation without Brevo, set `EMAIL_PROVIDER=console` so OTPs print in the terminal).

Start MongoDB & Redis, seed the Super Admin, and start the API + Worker:

```bash
pnpm db:up
pnpm seed:super-admin
pnpm dev          # Terminal 1: API server (http://localhost:4000)
pnpm worker:dev   # Terminal 2: BullMQ log & email worker
```

### 3. Frontend Setup (`loglens-web`)

```bash
cd ../loglens-web
pnpm install
cp .env.example .env
pnpm dev          # Starts Vite at http://localhost:5173
```

---

## Running Tests & Quality Checks

### Backend (`loglens-backend`)

```bash
pnpm format:check
pnpm lint
pnpm test:coverage   # 54 test suites, 162 tests, 100% coverage
pnpm build
```

### Frontend (`loglens-web`)

```bash
pnpm format:check
pnpm lint
pnpm test:coverage   # 20 test suites, 35 tests, 100% coverage
pnpm build
```

---

## Screenshots & Demonstration

### Demo Videos

- **Application Walkthrough:** [Watch LogLens Demo Video (`loglens-demo.webm`)](./docs/demo/loglens-demo.webm)
- **Log File Upload & Asynchronous Parsing Flow:** [Watch Upload & Parsing Demo (`log-upload-and-parsing-demo.webm`)](./docs/demo/log-upload-and-parsing-demo.webm)

### Landing Page

<img src="./docs/screenshots/01-landing-hero.jpg" alt="LogLens Landing Page" width="100%" />

### 3-Step Sign Up & Email OTP Verification

<img src="./docs/screenshots/02-signup-otp-verification.png" alt="3-Step Sign Up Email OTP Verification" width="100%" />

### User Workspace Overview

<img src="./docs/screenshots/03-workspace-overview.png" alt="User Workspace Overview Dashboard" width="100%" />

### Uploaded Files & Async Status Tracking

<img src="./docs/screenshots/04-uploaded-files.png" alt="Uploaded Log Files Page" width="100%" />

### Log Entries Explorer

<img src="./docs/screenshots/05-log-entries.png" alt="Log Entries Explorer" width="100%" />

### File Investigation & Error Grouping

<img src="./docs/screenshots/06-file-investigation.png" alt="File Investigation and Severity Distribution" width="100%" />

### Super Admin — Platform Metrics

<img src="./docs/screenshots/07-admin-platform-metrics.png" alt="Super Admin Platform Metrics" width="100%" />

### Super Admin — User Management

<img src="./docs/screenshots/08-admin-user-management.png" alt="Super Admin User Management" width="100%" />

### Super Admin — Inquiries & Bug Reports

<img src="./docs/screenshots/09-admin-inquiries-bugs.png" alt="Super Admin Inquiries and Bug Reports" width="100%" />

---

## AI Development Experience (Code0)

I used the [Code0 VS Code Extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) with Codex and OpenCode providers during LogLens development for codebase understanding, security review, pull request review, frontend refactoring, and database pagination decisions.

### 1. Codebase Understanding & Implementation Gap Analysis

- **Provider / Models:** Codex & OpenCode (`GPT-6`, `Muse Ember 1.1`)
- **Task:** Analyzed the LogLens repositories, project architecture, and `LogLens_Project_Context.md` to identify completed modules and remaining feature gaps.
- **How Code0 Helped:** Mapped the full repository structure and highlighted missing pieces across investigation APIs, error grouping, CSV export, admin endpoints, and frontend views.
- **Independent Verification:** Reviewed the repository structure, existing source files, and project documentation directly to validate every identified gap.
- **Final Outcome:** Established a clear architectural roadmap for the remaining backend and frontend milestones.

### 2. Password Reset Security Review

- **Provider / Model:** Codex (`GPT-6 Luna`)
- **Task:** Reviewed the password-reset OTP flow for security vulnerabilities and evaluated a single-use token approach.
- **How Code0 Helped:** Identified two critical risks: OTP verification could be bypassed during password reset, and concurrent requests could reuse an OTP. Evaluated storing short-lived hashed reset tokens on the existing MongoDB `Otp` document.
- **Independent Verification:** Inspected `verifyOtpService` and `resetPasswordService` in `auth.service.ts` to verify the missing `verifiedAt` guard and atomic claim logic.
- **Final Outcome:** Adopted an atomic, single-use hashed token lifecycle on `OtpModel` without adding extra storage systems.

### 3. Frontend Pull Request Review

- **Provider / Model / Agent:** OpenCode (`Muse Ember 1.1`, PR Reviewer Agent)
- **Task:** Reviewed [LogLens Frontend PR #2](https://github.com/karthikeyan11-dev/LogLens-web/pull/2) for code quality, test coverage, and build readiness.
- **How Code0 Helped:** Audited the PR diff and summarized implementation quality, test pass status, and build readiness.
- **Independent Verification:** Reviewed the pull request diff and observations before merging.
- **Final Outcome:** Confirmed the PR met quality standards and was ready to merge.

### 4. Sidebar Logout Confirmation Implementation & Refactoring

- **Provider / Model:** Codex (`GPT-6 Luna`)
- **Task:** Added a confirmation dialog (`ConfirmDialog`) before calling the logout API from `SidebarProfileCard.tsx`, adhering to `ENGINEERING_STANDARDS.md`.
- **How Code0 Helped:** Located `ConfirmDialog`, wired the confirmation flow, and added tests for opening, cancelling, and confirming logout.
- **Independent Verification:** Audited the diff against `ENGINEERING_STANDARDS.md` and caught an ESLint `simple-import-sort/imports` error plus a Container–Component violation (dialog state inside `SidebarProfileCard.tsx`). Moved state/handlers into the container layer and fixed import sorting.
- **Final Outcome:** Delivered a clean, standards-compliant logout confirmation flow.

### 5. Pagination Strategy & Database Performance Analysis

- **Provider / Model:** Codex (`GPT-6 Luna`)
- **Task:** Evaluated cursor-based vs. offset pagination for ~25,000+ `LogEntry` records considering query latency and MongoDB indexes.
- **How Code0 Helped:** Inspected `logEntry.repo.ts`, `logFile.repo.ts`, `logEntry.model.ts`, and `CursorPaginationBar.tsx`, recommending cursor-based pagination for log entries/files with frontend cursor history for backward navigation.
- **Independent Verification:** Verified the recommendation against existing MongoDB compound indexes and the OpenAPI cursor contract.
- **Final Outcome:** Retained indexed cursor-based pagination for high-volume log tables while keeping offset pagination for bounded admin tables.

---

## Known Limitations

- **Temp File TTL in Redis:** Uploaded raw log payloads expire from Redis after `REDIS_LOG_TTL_SECONDS` (default `3600s`), while parsed `LogEntry`, `LogFile`, and `ErrorGroup` records remain persisted in MongoDB.
- **Query Execution Profiling:** Automated unit and live API tests cover correctness and edge cases; `explain("executionStats")` profiling under synthetic 100k+ entry datasets is a future benchmarking step.
- **Console Email Fallback:** When `EMAIL_PROVIDER=console` is used locally, OTPs and notifications are logged to the backend console instead of sending external emails.
