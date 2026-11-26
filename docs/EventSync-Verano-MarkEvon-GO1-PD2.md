# IT342 – Systems Integration and Architecture 1
## Project Development 2
### Implementation / Completion Report

---

## Project Information

| Field | Value |
| :--- | :--- |
| **System Name** | EventSync: Localized Event Management and Ticketing Platform |
| **Student Name** | Verano, Mark Evon S. |
| **Section** | GO1 |
| **Increment** | Project Development 2 – Core Feature (Vertical Slice) |
| **GitHub Repository** | [https://github.com/ObjPatik/EventSync](https://github.com/ObjPatik/EventSync) |
| **Date Submitted** | 11/25/2026 |

---

## 1. Project Overview

**EventSync** is a localized event ticketing and management web application designed for campus organizations, small business founders, and community event organizers across Metro Cebu. It provides real-time ticket discovery, multi-tier pricing, atomic capacity reservation, and digital QR passes to replace chaotic manual spreadsheet registration and fragmented social media coordination.

**Core feature for this increment:** User Profile Management, Reset Password (Forgot Password), and Change Password.

**Justification:** Extending the authentication system with self-service profile updates and cryptographic credential recovery provides essential identity assurance and account sovereignty. Users can maintain valid contact records, recover access via expiring single-use tokens, and rotate credentials securely without administrative intervention.

---

## 2. Features Implemented in This Increment

### 2.1 Standard Features (from Project Development 1)

*Status: Complete / Partial / Not Working.*

| Feature | Status | Notes |
| :--- | :---: | :--- |
| **Account Registration** | **Complete** | Validates full name, email format, minimum 6-character length; prevents duplicate emails; securely hashes passwords with BCrypt (10 salt rounds); assigns `attendee` or `organizer` roles. |
| **Login / Logout** | **Complete** | Authenticates against stored BCrypt hashes; issues signed JSON Web Tokens (JWT, 7-day expiration); provides explicit error messages for invalid credentials; terminates client and server session state properly. |
| **Role-Based User Dashboard** | **Complete** | Route-level guards (`requireRole`). Attendees access ticket orders and QR passes; organizers access live sales metrics, occupancy analytics, and attendee roster CSV exports. |
| **User Profile (view and edit)** | **Complete** | `GET /api/profile/me` serves user profile; `PUT /api/profile/me` persists validated updates with strict lateral cross-user modification protection (`403 Forbidden`). |

---

### 2.2 Core Feature: User Profile & Security Management (Increment 2)

**Description:** Enables authenticated users to view and update their profile details (name, phone, bio, avatar) and change their password with mandatory verification of their current password. It also provides an expiring, single-use token recovery mechanism for forgotten passwords accessible on the login page.

#### User Roles and Access

| Role | What this role can do in the feature |
| :--- | :--- |
| **Student / Attendee** | View own profile; edit name, phone (+63 format), and bio; change password with current password verification; request and redeem password reset tokens; access digital passes. |
| **Event Organizer** | View and edit organization profile, contact number, and bio; change organizer password; request and redeem recovery tokens; manage event listings and sales rosters. |
| **Unauthenticated User** | Initiate the "Forgot Password" workflow via registered email; receive 15-minute expiring single-use token; verify token validity; set new password with BCrypt hashing. |

#### User Flow

1. **Customer / Attendee logs in and opens Products / Events**: User navigates to *"My Profile & Security"* from the navigation bar or dashboard hero.
2. **Profile Update**: User updates their contact phone number or bio, and clicks *"Save Profile Changes"*. The system validates inputs, ensures the user cannot edit another user's profile (`403 Forbidden`), and saves updates to the database with instant toast confirmation.
3. **Change Password**: To change password, user navigates to *"Change Password"* tab, enters Current Password, New Password, and Confirmation. The system verifies the current password against BCrypt hash, checks complexity (min 6 chars), updates the database with a fresh BCrypt hash, and permanently invalidates the previous password.
4. **Forgot Password Recovery**: Unauthenticated user clicks *"Forgot Password?"* on the login modal, enters their registered email, and receives a 15-minute expiring single-use token. The user enters the token, chooses a new password, and confirms; the system validates the token, updates the credential, marks the token as used, and redirects to login.

#### CRUD Operations

| Operation | Implemented? (Yes/No) | Where in the UI | Who can do it |
| :--- | :---: | :--- | :--- |
| **Create** | **Yes** | Sign In Modal → *"Forgot Password?"* View (`POST /api/auth/forgot-password`) | Public / Registered Users |
| **Read** | **Yes** | Navbar Profile Pill & Dashboard Hero (`GET /api/profile/me`) | Authenticated User (Own record) |
| **Update** | **Yes** | Profile Modal → *"Save Profile Changes"* (`PUT /api/profile/me`) & *"Change Password"* (`PUT /api/auth/change-password`) | Authenticated User (Own record) |
| **Delete** | **Yes** | Single-use consumption and invalidation of reset tokens (`POST /api/auth/reset-password`) | Token Bearer |

#### Database Models

| Model / Table | Key Fields | Relationships (ForeignKey / ManyToMany) |
| :--- | :--- | :--- |
| **users** | `user_id, email, password_hash, role, oauth_id, name, phone, bio, avatar_url, created_at` | Primary Key: `user_id`. Unique: `email`. 1-to-Many with `password_resets`. |
| **password_resets** | `id, user_id, email, token, expires_at, used, created_at` | Primary Key: `id`. ForeignKey: `user_id → users(user_id) ON DELETE CASCADE`. Indexes on `token` & `email`. |

#### Key Files

| Layer | File path(s) |
| :--- | :--- |
| **Models** | `backend-springboot/src/main/java/com/citu/eventsync/model/User.java`<br>`backend-springboot/src/main/java/com/citu/eventsync/model/PasswordReset.java`<br>`backend/data/database.json` |
| **Views** | `frontend/src/components/ProfileModal.jsx`<br>`frontend/src/components/AuthModal.jsx`<br>`frontend/src/components/AttendeeDashboard.jsx`<br>`frontend/src/components/OrganizerDashboard.jsx` |
| **URLs** | `backend/server.js` (`/api/profile/me`, `/api/auth/change-password`, `/api/auth/forgot-password`, `/api/auth/verify-reset-token`, `/api/auth/reset-password`) |
| **Forms** | `ProfileModal.jsx` (Profile Form, Change Password Form)<br>`AuthModal.jsx` (Forgot Password Form, Reset Password Form) |
| **Templates** | `frontend/src/App.jsx`, `frontend/index.html`, `supabase/schema.sql` |

#### Validation and Business Rules

| Rule | How it is enforced |
| :--- | :--- |
| **Cross-User Tampering Guard** | `PUT /api/profile/me` derives user strictly from verified session JWT (`req.user.userId`). Explicitly rejects requests attempting to modify another user's ID with `403 Forbidden`. |
| **Current Password Verification** | `PUT /api/auth/change-password` compares entered current password with BCrypt hash; invalid current password returns `400 Bad Request`. |
| **Password Freshness Enforcement** | Rejects new passwords identical to current password (`newPassword !== currentPassword`). |
| **15-Minute Expiration Window** | `password_resets.expires_at` is set to `NOW() + INTERVAL '15 minutes'`. Requests with expired tokens return `400 Bad Request`. |
| **Single-Use Token Enforcement** | Token is marked `used = true` immediately upon successful password reset. Subsequent reuse attempts return `400 Bad Request`. |

#### Branches and Pull Requests

| Branch | Merged Into | Pull Request Link | What it contains |
| :--- | :--- | :--- | :--- |
| `feature/profile-and-password` | `main` | [Commit b09d07b](https://github.com/ObjPatik/EventSync/commit/b09d07b) | Profile management, change password, reset password APIs & tests. |
| `feature/completion-report` | `main` | [Commit 6ed0aed](https://github.com/ObjPatik/EventSync/commit/6ed0aed) | Completion report, embedded visual UI screenshots, documentation. |
| `main` | `main` | [Commit 386b185](https://github.com/ObjPatik/EventSync/commit/386b185) | Increment release and checklist. |

#### Screenshots

*Labeled screenshots of each step of the user flow, including at least one validation error message:*

| Figure | Visual Evidence & Caption |
| :---: | :--- |
| **Figure 1** | ![Figure 1 - Sign In](./screenshots/01-signin-forgot-password.png)<br>*(Figure 1: Sign In interface showing role-based authentication tabs, quick-fill demo accounts, and the "Forgot Password?" entrypoint)* |
| **Figure 2** | ![Figure 2 - Token Request](./screenshots/02-forgot-password-request.png)<br>*(Figure 2: Forgot Password recovery initiation; user enters registered email to request a 15-minute expiring single-use token)* |
| **Figure 3** | ![Figure 3 - Password Reset](./screenshots/03-reset-password-token.png)<br>*(Figure 3: Token verification and password reset modal with live real-time password strength meter and single-use guard)* |
| **Figure 4** | ![Figure 4 - Profile Management](./screenshots/04-user-profile-management.png)<br>*(Figure 4: User Profile view and edit interface with avatar, verified email badge, contact phone, and community bio fields)* |
| **Figure 5** | ![Figure 5 - Change Password](./screenshots/05-change-password-verification.png)<br>*(Figure 5: Change Password tab requiring verification of current password, new password confirmation, and BCrypt security notice)* |
| **Figure 6** | ![Figure 6 - Attendee Dashboard](./screenshots/06-attendee-dashboard.png)<br>*(Figure 6: Role-based Attendee Dashboard displaying claimed tickets, QR pass code, and quick-action "My Profile & Password" button)* |
| **Figure 7** | ![Figure 7 - Organizer Dashboard](./screenshots/07-organizer-dashboard.png)<br>*(Figure 7: Role-based Organizer Dashboard displaying real-time sales KPIs, attendee verification roster, and CSV export functionality)* |
| **Figure 8** | ![Figure 8 - Validation Error](./screenshots/08-validation-error-sample.png)<br>*(Figure 8: Validation Error Demonstration: Enforced validation error banners rejecting incorrect current passwords and mismatched password confirmations)* |

---

## 3. Remaining Tasks

*Work still needed to finish the core feature or the rest of your system. Priority: High / Medium / Low.*

| No. | Task | Description | Priority | Target Increment |
| :---: | :--- | :--- | :---: | :---: |
| **1** | **Payment Gateway Integration** | Connect sandbox GCash, Maya, and credit card payment processing for ticket checkouts. | **High** | Project Development 3 |
| **2** | **Automated Email Notifications** | Integrate SendGrid / Nodemailer to transmit digital tickets with embedded QR codes upon purchase confirmation. | **High** | Project Development 3 |
| **3** | **On-site QR Ticket Scanner** | Build mobile-optimized check-in scanner for organizers to validate attendee QR codes at event entrances. | **Medium** | Project Development 3 |
| **4** | **Event Review & Rating System** | Enable verified attendees to leave feedback and ratings for concluded Cebu community events. | **Low** | Project Development 4 |

---

## 4. Outstanding Issues

*Known bugs, errors, or limitations. Severity: Critical / Major / Minor. Write "No known issues" if there are none.*

| Issue ID | Description | Steps to Reproduce | Severity | Status / Workaround |
| :---: | :--- | :--- | :---: | :--- |
| *None* | **No known issues.** All 19 automated integration test cases passed with 100% success rate across profile management, change password, and reset password flows. | N/A | None | **Resolved & Fully Functional** |

---

## 5. Test Accounts

*Provide one working account per role. Use test passwords only, never your personal passwords.*

| Role | Username / Email | Password |
| :--- | :--- | :--- |
| **Admin / Organizer** | `mark.organizer@eventsync.ph` | `Password123!` |
| **Customer / Attendee** | `cit.student@citu.edu.ph` | `Password123!` |
| **Test Student** | `test.student@citu.edu.ph` | `Password123!` |

---

## 6. Declaration

I declare that the work described in this report is my own, that it is accurately reflected in my GitHub repository, and that all remaining tasks and known issues are disclosed above.

**Name:** Mark Evon S. Verano  
**Date:** 11/25/2026  
