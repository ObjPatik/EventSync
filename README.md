# EventSync: Localized Event Management and Ticketing Platform
**Course:** IT342 – Systems Integration and Architecture 1  
**Institution:** Cebu Institute of Technology – University (CIT-U)  
**Author:** Mark Evon S. Verano | Section GO1  
**GitHub Repository:** [https://github.com/ObjPatik/EventSync](https://github.com/ObjPatik/EventSync)  
**Assignment:** Project Hardening – Core Feature, Account Security & External Integration Resilience  
**Official Hardening Report:** [`docs/EventSync-Verano-MarkEvon-GO1-Hardening.pdf`](./docs/EventSync-Verano-MarkEvon-GO1-Hardening.pdf) | [`docs/EventSync-Verano-MarkEvon-GO1-Hardening.md`](./docs/EventSync-Verano-MarkEvon-GO1-Hardening.md)  
**Previous Completion Reports:** [`docs/EventSync-Verano-MarkEvon-GO1-PD3.pdf`](./docs/EventSync-Verano-MarkEvon-GO1-PD3.pdf) | [`docs/Increment-2-Completion-Report.pdf`](./docs/Increment-2-Completion-Report.pdf)  

---

## 🛡️ Project Hardening: Security, Validation, Resilience & Automated Tests

This release hardens EventSync's existing core ticketing & event management features, account/profile module, and external system integrations (**SendGrid** and **Supabase**):

- **Validation & Error Handling**: Jakarta Bean Validation (`@Valid`, `@NotBlank`, `@Size`, `@Email`, `@Min`, `@Max`, `@DecimalMin`, `@Pattern`) on all request DTOs, service-layer business rules (overselling guard, tier capacity protection, duplicate gate check-in block), and a `@RestControllerAdvice` `GlobalExceptionHandler` returning consistent JSON error responses (`400`, `401`, `403`, `404`, `409`, `500`) with zero stack traces.
- **Security & Access Control**: Stateless Spring Security + HS256 JWT authentication with token expiration, BCrypt (strength 10) password hashing, backend role checks (`@PreAuthorize("hasRole('ORGANIZER')")`), strict IDOR/ownership checks on events, orders, and profiles, strict frontend-origin CORS (no `"*"`), environment-variable secrets only, and safe response DTOs (never returning JPA entities or password hashes).
- **Data Integrity & Database**: JPA column constraints (`nullable`, `unique`, `length`), `@Transactional` multi-step operations with pessimistic write locking (`SELECT ... FOR UPDATE`), safe delete/cancel cascade behavior, paginated list endpoints (`GET /api/events`, `/api/orders/me`, `/api/orders/organizer`, `/api/notifications/me`), and React duplicate-submission guards + confirm-delete modal.
- **External Integration Resilience (SendGrid & Supabase)**: Both external REST integrations are called strictly from the Spring Boot backend with explicit connect/read timeouts (`3000ms` / `5000ms`), SLF4J error logging, graceful fallbacks (`fallback_queued` / `fallback_local`), and zero API keys in React.
- **React UI Hardening**: Automatic 401 session-expiry redirect to Login, dedicated 404 Not Found page for unknown routes, loading states, clear error/success banners, and backend-only integration diagnostics modal.

### 🧪 How to Run the Spring Boot Backend Tests (JUnit 5 + Spring Boot Test + MockMvc)

The Spring Boot test suite runs against an isolated in-memory H2 database (PostgreSQL compatibility mode) with mocked external SendGrid and Supabase HTTP servers (`MockRestServiceServer`):

**Windows (PowerShell / Command Prompt):**
```powershell
cd backend-springboot
.\mvnw.cmd test
```

**macOS / Linux / Git Bash:**
```bash
cd backend-springboot
./mvnw test
```

---

## 🚀 Project Increment 3: Core System Features Implementation

Building on **Increment 1** (Role-Based Auth & Dashboards) and **Increment 2** (User Profile Management, Reset Password & Change Password), **Increment 3** delivers the complete end-to-end core system features aligned with the approved EventSync SRS (`FR-004` through `FR-013`):

- **Event Page Creation, Editing & Safe Cancellation (`FR-004`, `FR-005`)**: Full organizer event CRUD (`POST/PUT/DELETE /api/events`) with dynamic multi-tier pricing & capacity validation, ownership guards (`403 Forbidden`), and safe cancellation when active orders exist.
- **Live Public Event Discovery Feed (`FR-006`)**: Real-time backend-synced event catalog (`GET /api/events`) with keyword search, category filtering, and live remaining seat counts.
- **Real-Time Ticket Purchasing, Concurrency Lock & Digital Passes (`FR-007`, `FR-008`, `FR-009`)**: Payment method selection (`GCash`, `Maya`, `Credit/Debit Card`, or `Free Admission`), atomic per-ticket overselling lock (`409 Conflict` when sold out), cryptographically unique `ES-2026-XXXXXX` codes, and attendee order cancellation with instant inventory restoration.
- **Organizer Real-Time Sales Dashboard, Gate Check-In & CSV Export (`FR-010`, `FR-011`)**: Live revenue/occupancy KPIs, on-site Gate Ticket Verification Scanner (`POST /api/tickets/verify`) that blocks duplicate scans (`409 Conflict`), and server-side RFC-4180 attendee CSV export (`GET /api/events/:id/attendees/export`).
- **Automated SendGrid Receipts & 24-Hour Event Reminders (`FR-012`, `FR-013`)**: Immediate transactional ticket receipts and organizer-triggered 24-hour event reminders (`POST /api/events/:id/send-reminders`) persisted in `email_notifications`.
- **Automated Integration Tests**: **36 / 36 passing** (`19/19` Increment 2 regression tests + `17/17` Increment 3 core feature tests).

---

## 📌 Previous Increment Overview (Increment 2 — Preserved)

This repository extends the **User Accounts and Authentication** module developed in Increment 1 by implementing **User Profile Management**, **Reset Password (Forgot Password)**, and **Change Password** functionalities. All features are fully functional and integrated across the frontend, backend, and database while preserving 100% of Increment 1 features.

---

### 1. User Profile Management
- **View Profile (`GET /api/profile/me`)**:
  - Authenticated via JWT bearer token.
  - Returns `user_id`, `name`, `email`, `role`, `phone`, `bio`, `avatar_url`, and `created_at`.
- **Edit Profile (`PUT /api/profile/me`)**:
  - Validates user input (full name required, 2–100 characters; phone format regex; bio up to 500 characters).
  - Persists changes to the database (both local JSON and Supabase PostgreSQL).
  - **Strict Authorization Guard**: Prevents lateral cross-user profile modifications. Derives user strictly from verified session JWT; attempts to mutate another user's ID are rejected with `403 Forbidden`.

### 2. Reset Password (Forgot Password)
- **Forgot Password UI**:
  - Dedicated *"Forgot Password?"* workflow accessible on the sign-in modal.
- **Identity Verification & Expiring Token Generation (`POST /api/auth/forgot-password`)**:
  - User submits registered account email.
  - Generates a cryptographically secure 32-byte hex token (`crypto.randomBytes`).
  - Enforces a **15-minute expiration window** (`expires_at = NOW() + 15 mins`).
  - Saved to `password_resets` table.
- **Token Verification (`POST /api/auth/verify-reset-token`)**:
  - Validates token existence, unconsumed status, and expiration.
- **Password Reset Execution (`POST /api/auth/reset-password`)**:
  - Validates token and checks new password (min 6 characters, confirmation match).
  - Hashes new password with **BCrypt (10 salt rounds)** before storage.
  - **Single-Use Enforcement**: Marks token as `used = true` immediately upon password update to prevent replay attacks. Subsequent attempts with the same token return `400 Bad Request`.

### 3. Change Password
- **Authenticated Password Rotation (`PUT /api/auth/change-password`)**:
  - Authenticated endpoint accessible via the *"My Profile & Security"* modal.
  - Requires verification of the current password against the stored BCrypt hash via `bcrypt.compare()`. Invalid current passwords receive `400 Bad Request`.
  - Validates new password length (minimum 6 characters) and matches confirmation.
  - Rejects reusing the identical current password (`newPassword !== currentPassword`).
  - Hashes new password with BCrypt (10 salt rounds) and updates the database.
  - **Invalidation of Previous Password**: The old password immediately fails subsequent authentication attempts (`401 Unauthorized`), ensuring complete credential security.

---

## 🧪 Automated Test Suite (19/19 Passing)

EventSync includes a comprehensive automated integration test suite validating all functional and security requirements for Increment 2:

```powershell
cd backend
node -e "
const { spawn } = require('child_process');
const env = { ...process.env, PORT: '8089', TEST_PORT: '8089' };
const server = spawn('node', ['server.js'], { cwd: './', env, stdio: ['ignore', 'pipe', 'inherit'] });
server.stdout.on('data', data => {
  if (data.toString().includes('running on port 8089')) {
    const test = spawn('node', ['tests/increment2.test.js'], { cwd: './', env, stdio: 'inherit' });
    test.on('close', code => { server.kill(); process.exit(code); });
  }
});
"
```

**Test Verification Results:**
- ✅ **Test 1:** Authenticate Juan Dela Cruz for testing (`200 OK`)
- ✅ **Test 2:** `GET /api/profile/me` returns authenticated user profile (`200 OK`)
- ✅ **Test 3:** `PUT /api/profile/me` updates and persists profile fields (`200 OK`)
- ✅ **Test 4:** `PUT /api/profile/me` rejects empty name with `400 Bad Request`
- ✅ **Test 5:** `PUT /api/profile/me` rejects invalid phone format with `400 Bad Request`
- ✅ **Test 6:** `PUT /api/profile/me` rejects cross-user profile tampering with `403 Forbidden`
- ✅ **Test 7:** `GET /api/profile/me` rejects unauthenticated request with `401 Unauthorized`
- ✅ **Test 8:** `PUT /api/auth/change-password` rejects incorrect current password (`400 Bad Request`)
- ✅ **Test 9:** `PUT /api/auth/change-password` rejects mismatched confirmation password (`400 Bad Request`)
- ✅ **Test 10:** `PUT /api/auth/change-password` rejects reusing identical password (`400 Bad Request`)
- ✅ **Test 11:** `PUT /api/auth/change-password` succeeds with valid credentials (`200 OK`)
- ✅ **Test 12:** Login with previous password is rejected with `401 Unauthorized`
- ✅ **Test 13:** Login with new password succeeds and returns fresh JWT (`200 OK`)
- ✅ **Test 14:** `POST /api/auth/forgot-password` returns `404 Not Found` for unregistered email
- ✅ **Test 15:** `POST /api/auth/forgot-password` generates 15-minute expiring reset token (`200 OK`)
- ✅ **Test 16:** `POST /api/auth/verify-reset-token` verifies active token status (`200 OK`)
- ✅ **Test 17:** `POST /api/auth/reset-password` resets password and BCrypt hash (`200 OK`)
- ✅ **Test 18:** `POST /api/auth/reset-password` rejects reused token — Single-Use Guard (`400 Bad Request`)
- ✅ **Test 19:** Login with restored password succeeds (`200 OK`)

---

## 📁 Repository Structure

```text
EventSync/
├── docs/                                 # Documentation & Completion Reports
│   ├── Increment-2-Completion-Report.pdf # Official PDF Report (CIT-U Template)
│   ├── Increment-2-Completion-Report.md  # Markdown Completion Report
│   └── Increment-2-Completion-Report.html# Formatted Printable Report Source
├── frontend/                             # ReactJS Frontend (Vite + Tailwind CSS + Lucide Icons)
│   ├── src/
│   │   ├── components/
│   │   │   ├── ProfileModal.jsx          # User Profile Management & Change Password Modal
│   │   │   ├── AuthModal.jsx             # Auth (Login, Register & Forgot Password Flow)
│   │   │   ├── AttendeeDashboard.jsx     # Attendee Dashboard with Profile Shortcuts
│   │   │   ├── OrganizerDashboard.jsx    # Organizer Dashboard with Profile Shortcuts
│   │   │   ├── EventDiscovery.jsx        # Public Event Discovery Feed
│   │   │   ├── DigitalTicketModal.jsx    # Digital Passes with Unique Code
│   │   │   ├── Navbar.jsx                # Navigation with User Profile Quick-Access
│   │   │   └── ...
│   │   ├── App.jsx                       # Root Application Orchestrator
│   │   └── ...
├── backend/                              # Express REST API Server
│   ├── data/
│   │   └── database.json                 # Persistent JSON Disk Database
│   ├── tests/
│   │   ├── increment2.test.js            # Increment 2 Automated Integration Test Suite (19 tests)
│   │   └── auth.test.js                  # Increment 1 Auth Test Suite
│   ├── server.js                         # Profile, Password Reset & Auth API Endpoints
│   └── package.json
├── backend-springboot/                   # Spring Boot 3 Architecture (SRS Aligned)
│   ├── src/main/java/com/citu/eventsync/
│   │   ├── controller/
│   │   │   ├── ProfileController.java    # /api/profile/me (GET, PUT)
│   │   │   └── UserController.java       # /api/auth/* (Registration, Login, Change & Reset Password)
│   │   ├── model/
│   │   │   ├── User.java                 # User entity with phone, bio, avatar
│   │   │   └── PasswordReset.java        # PasswordReset entity with token expiration
│   │   └── repository/
│   │       ├── UserRepository.java
│   │       └── PasswordResetRepository.java
│   └── pom.xml
└── supabase/
    └── schema.sql                        # PostgreSQL DDL with profile columns & password_resets table
```

---

## 🚀 How to Run and Test

### 1. Start the Backend API Server
```powershell
cd backend
npm install
npm start
```
The server listens on port `8080`.

### 2. Start the Frontend
```powershell
cd frontend
npm install
npm run dev
```
Open **`http://localhost:5173`** in your browser.

### 3. Demo Accounts for Grading
| Role | Username / Email | Default Password | Features Accessible |
| :--- | :--- | :--- | :--- |
| **Event Organizer** | `mark.organizer@eventsync.ph` | `Password123!` | Organizer Dashboard, Create Events, Sales Analytics, CSV Export, Profile & Security |
| **Student Attendee** | `cit.student@citu.edu.ph` | `Password123!` | Attendee Dashboard, Event Discovery, Book Tickets, Digital Pass, Profile & Security |
| **Test Student** | `test.student@citu.edu.ph` | `Password123!` | Credential verification & password reset testing |

---

## 📄 Completion Report

The completed Project Development Increment 2 report is saved in:
- 📄 **[`docs/Increment-2-Completion-Report.pdf`](./docs/Increment-2-Completion-Report.pdf)** (PDF format as requested)
- 📝 **[`docs/Increment-2-Completion-Report.md`](./docs/Increment-2-Completion-Report.md)** (Markdown format for repository browsing)
