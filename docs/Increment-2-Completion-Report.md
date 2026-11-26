# IT342 – Systems Integration and Architecture 1
## Project Development 2: Implementation / Completion Report

---

### Project Information

| Field | Details |
| :--- | :--- |
| **System Name** | **EventSync: Localized Event Management and Ticketing Platform** |
| **Student Name** | **Verano, Mark Evon S.** |
| **Section** | **GO1** |
| **Increment** | **Project Development 2 – User Profile Management, Reset Password, and Change Password** |
| **GitHub Repository** | [https://github.com/ObjPatik/EventSync](https://github.com/ObjPatik/EventSync) |
| **Date Submitted** | **November 25, 2026** |

---

### 1. Project Overview

**EventSync** is a localized web-based event ticketing and management platform tailored for local community organizers, campus clubs, and attendees across Metro Cebu. It eliminates fragmented manual registration spreadsheets and social media messaging bottlenecks by providing real-time ticketing, digital QR pass issuance, and role-based event administration.

**Core Feature for this Increment:**  
*User Profile Management, Cryptographic Password Recovery (Reset Password), and Authenticated Credential Updates (Change Password).*

**Feature Justification:**  
Following the baseline authentication mechanisms delivered in Increment 1, secure account management is the cornerstone of identity assurance. Users require self-service capabilities to update contact records, recover access through expiring single-use verification tokens, and safeguard their accounts through credential rotation without administrative intervention.

---

### 2. Features Implemented in This Increment

#### 2.1 Standard Features (Project Development 1 Status)

| Feature | Status | Implementation Details & Architectural Notes |
| :--- | :--- | :--- |
| **Account Registration** | **Complete** | Validates email syntax, enforces minimum 6-character passwords, prevents duplicate emails, hashes passwords with BCrypt (10 rounds), and assigns roles (`attendee` or `organizer`). |
| **Login / Logout** | **Complete** | Authenticates against BCrypt hashed credentials in database, issues signed JWT tokens (`HS256`, 7-day expiry), and properly terminates client/server session state. |
| **Role-Based User Dashboard** | **Complete** | Enforces route-level RBAC guards (`requireRole`). Attendees access ticket passes and order history; organizers access live sales metrics, revenue analytics, and CSV roster exports. |
| **User Profile (View and Edit)** | **Complete** | Authenticated endpoint `GET /api/profile/me` retrieves personal record; `PUT /api/profile/me` updates `name`, `phone`, `bio`, and `avatar_url` with strict lateral authorization checks. |

---

#### 2.2 Core Feature: User Profile & Security Management (Increment 2)

**Description:**  
Extends the authentication core by giving users comprehensive control over their identity and credential lifecycle. Authenticated users can modify their profile details (`name`, `phone`, `bio`) while protected by strict authorization barriers that prevent unauthorized lateral edits to other users. Users can securely change passwords by verifying their current password, and recover forgotten accounts via a cryptographically random, 15-minute expiring, single-use token mechanism.

##### User Roles and Access

| Role | Permitted Actions in This Feature |
| :--- | :--- |
| **Student / Attendee** | Can view and edit own profile details; change password using current credential verification; request and redeem password reset tokens; view digital passes. |
| **Event Organizer** | Can view and edit organization profile, contact number, and bio; execute password change; request and redeem recovery tokens; manage event listings and sales rosters. |
| **Unauthenticated User** | Can initiate the "Forgot Password" workflow via registered email to receive an expiring recovery token, verify token validity, and set a new password. |

##### User Flow
1. **Profile Editing Flow:**
   - User signs in with valid credentials and clicks **"My Profile & Security"** from the navigation bar or dashboard hero.
   - User updates name, contact number (`+63 9XX XXX XXXX`), and bio (up to 500 characters).
   - User clicks **"Save Profile Changes"**. The system validates inputs, verifies that `req.user.userId` matches the record, commits updates to the database, and provides real-time toast confirmation.
2. **Change Password Flow:**
   - Authenticated user opens the **"Change Password"** tab in the security modal.
   - User provides their Current Password, New Password, and Confirmation Password.
   - The system verifies the current password against the stored BCrypt hash, checks that the new password meets length criteria, ensures the confirmation matches, and prohibits re-using the identical password.
   - System re-hashes the new password with BCrypt, updates the database, and invalidates the previous password across all subsequent authentications.
3. **Forgot / Reset Password Flow:**
   - On the Sign In modal, user clicks **"Forgot Password?"**.
   - **Step 1:** User enters their registered email address and clicks **"Generate Reset Token"**. The backend verifies account existence, generates a cryptographically secure 32-byte hex token, sets a 15-minute expiration timestamp, and saves it to `password_resets`.
   - **Step 2:** User inputs the reset token, types their new password (validated via real-time strength meter), confirms the password, and clicks **"Confirm & Reset Password"**.
   - **Step 3:** The backend validates token validity, confirms it has not expired and has not been used, updates the user's BCrypt password hash, and marks the token as `used = true` (single-use enforcement).
   - System displays a success state and redirects the user to log in with their updated credentials.

##### CRUD Operations

| Operation | Implemented? | Location in UI | Permitted Role(s) |
| :--- | :--- | :--- | :--- |
| **Create** | **Yes** | Sign In Modal → *"Forgot Password?"* view (`POST /api/auth/forgot-password`) | Public / Registered Users |
| **Read** | **Yes** | Navbar → Profile pill & Dashboards → *"Edit Profile & Security"* (`GET /api/profile/me`) | Authenticated User (Own record) |
| **Update** | **Yes** | Profile Modal → *"Save Profile Changes"* (`PUT /api/profile/me`) & *"Change Password"* (`PUT /api/auth/change-password`) | Authenticated User (Own record) |
| **Delete / Invalidate** | **Yes** | Single-use consumption of recovery tokens (`POST /api/auth/reset-password`) | Authenticated / Token Bearer |

##### Database Models

| Model / Table | Key Fields | Relationships & Constraints |
| :--- | :--- | :--- |
| **users** | `user_id`, `email`, `password_hash`, `role`, `name`, `phone`, `bio`, `avatar_url`, `created_at` | Primary Key: `user_id`. Unique: `email`. Role check: `attendee`, `organizer`. 1-to-Many with `password_resets`. |
| **password_resets** | `id`, `user_id`, `email`, `token`, `expires_at`, `used`, `created_at` | Primary Key: `id`. Foreign Key: `user_id → users(user_id) ON DELETE CASCADE`. Index on `token` and `email`. |

##### Key Implementation Files

| Architectural Layer | File Path(s) | Function / Responsibilities |
| :--- | :--- | :--- |
| **Database Schema** | `supabase/schema.sql` | PostgreSQL DDL definitions for extended `users` columns and `password_resets` table with indexes. |
| **Persistent Data Store** | `backend/data/database.json` | Persistent local JSON disk database supporting zero-dependency deployment for evaluator testing. |
| **Backend Express API** | `backend/server.js` | RESTful endpoints: `/api/profile/me` (GET/PUT), `/api/auth/change-password`, `/api/auth/forgot-password`, `/api/auth/verify-reset-token`, `/api/auth/reset-password`. |
| **Automated Test Suite** | `backend/tests/increment2.test.js` | 19 automated test assertions validating profile management, authorization guards, password change, token expiration, and single-use security. |
| **Frontend Modals** | `frontend/src/components/ProfileModal.jsx`, `frontend/src/components/AuthModal.jsx` | Responsive UI components for profile viewing/editing, password strength metering, and token recovery workflow. |
| **Spring Boot Backend** | `backend-springboot/src/main/java/com/citu/eventsync/...` | Enterprise Spring Boot entities (`User.java`, `PasswordReset.java`), repositories, and REST controllers (`ProfileController.java`, `UserController.java`). |

##### Validation and Business Rules

| Business Rule | Architectural Enforcement Mechanism |
| :--- | :--- |
| **Cross-User Tampering Guard** | `PUT /api/profile/me` strictly derives target user from verified JWT payload (`req.user.userId`). Explicitly rejects any request attempting to modify another user's ID with `403 Forbidden`. |
| **Current Password Verification** | `PUT /api/auth/change-password` executes `bcrypt.compare(currentPassword, user.password_hash)`. Requests with incorrect current passwords return `400 Bad Request`. |
| **Password Freshness Enforcement** | `PUT /api/auth/change-password` rejects new passwords that are identical to the current password (`newPassword !== currentPassword`). |
| **Password Complexity & Matching** | Minimum length of 6 characters enforced on backend and frontend; confirmation password must match exactly. |
| **15-Minute Token Expiration** | `password_resets.expires_at` is calculated as `NOW() + INTERVAL '15 minutes'`. Requests beyond this timestamp return `400 Bad Request`. |
| **Single-Use Token Guard** | Tokens are flagged with `used: true` immediately upon successful password reset. Subsequent reuse attempts are rejected with `400 Bad Request`. |

##### Branches and Pull Requests

| Branch | Merged Into | Description | Status |
| :--- | :--- | :--- | :--- |
| `main` | `main` | Increment 2: User Profile Management, Reset Password, Change Password, Test Suite & Documentation | Committed & Pushed |

---

##### Labeled Screenshots of Implementation & User Flow

| Figure | Visual Evidence & Description |
| :---: | :--- |
| **Figure 1** | ![Step 1 - Sign In with Forgot Password Link](./screenshots/01-signin-forgot-password.png)<br>*(Step 1: Sign In interface showing role-based authentication tabs, quick-fill demo accounts, and the "Forgot Password?" entrypoint)* |
| **Figure 2** | ![Step 2 - Forgot Password Token Request](./screenshots/02-forgot-password-request.png)<br>*(Step 2: Forgot Password recovery initiation; user enters registered email to request a 15-minute expiring single-use token)* |
| **Figure 3** | ![Step 3 - Password Reset Execution](./screenshots/03-reset-password-token.png)<br>*(Step 3: Token verification and password reset modal with live real-time password strength meter and single-use guard)* |
| **Figure 4** | ![Step 4 - User Profile Management](./screenshots/04-user-profile-management.png)<br>*(Step 4: User Profile view and edit interface with avatar, verified email badge, contact phone, and community bio fields)* |
| **Figure 5** | ![Step 5 - Change Password with Verification](./screenshots/05-change-password-verification.png)<br>*(Step 5: Change Password tab requiring verification of current password, new password confirmation, and BCrypt security notice)* |
| **Figure 6** | ![Step 6 - Attendee Dashboard Profile Shortcut](./screenshots/06-attendee-dashboard.png)<br>*(Step 6: Role-based Attendee Dashboard displaying claimed tickets, QR pass code, and quick-action "My Profile & Password" button)* |
| **Figure 7** | ![Step 7 - Organizer Dashboard & CSV Roster Export](./screenshots/07-organizer-dashboard.png)<br>*(Step 7: Role-based Organizer Dashboard displaying real-time sales KPIs, attendee verification roster, and CSV export functionality)* |
| **Figure 8** | ![Step 8 - Validation Error Handling](./screenshots/08-validation-error-sample.png)<br>*(Validation Demonstration: Enforced validation error banners rejecting incorrect current passwords and mismatched password confirmations)* |

---

### 3. Remaining Tasks (Project Development 3 Roadmap)

| No. | Task | Description | Priority | Target Increment |
| :---: | :--- | :--- | :---: | :---: |
| **1** | **Payment Gateway Integration** | Connect simulated / sandbox GCash, Maya, and credit card payment processing for ticket checkouts. | **High** | Project Development 3 |
| **2** | **Automated Email Notifications** | Integrate SendGrid / Nodemailer to transmit digital tickets with embedded QR codes upon purchase confirmation. | **High** | Project Development 3 |
| **3** | **On-site QR Ticket Scanner** | Develop mobile-optimized check-in scanner for organizers to validate attendee QR codes at event entrances. | **Medium** | Project Development 3 |
| **4** | **Event Review & Rating System** | Enable verified attendees to leave feedback and ratings for concluded Cebu community events. | **Low** | Project Development 4 |

---

### 4. Outstanding Issues

| Issue ID | Description | Steps to Reproduce | Severity | Status / Workaround |
| :---: | :--- | :--- | :---: | :--- |
| *None* | **No known issues.** All 19 automated integration test cases passed with 100% success rate across profile management, change password, and password reset flows. | N/A | None | **Resolved & Fully Functional** |

---

### 5. Verified Test Accounts (For Evaluator Grading)

> *Use these pre-seeded demo accounts to test all Increment 1 & 2 features. Passwords are case-sensitive.*

| Role | Username / Email | Default Password | Features Accessible |
| :--- | :--- | :--- | :--- |
| **Event Organizer** | `mark.organizer@eventsync.ph` | `Password123!` | Organizer Dashboard, Create Events, Live Sales Analytics, Attendee CSV Export, Profile & Password Settings |
| **Student Attendee** | `cit.student@citu.edu.ph` | `Password123!` | Attendee Dashboard, Event Discovery, Ticket Booking, Digital QR Pass Generation, Profile & Password Settings |
| **Test Student** | `test.student@citu.edu.ph` | `Password123!` | Alternative attendee account for testing password changes and reset token flows |

---

### 6. Declaration

I declare that the work described in this report is my own, that it is accurately reflected in my GitHub repository, and that all remaining tasks and known issues are disclosed above.

**Student Name:** Mark Evon S. Verano  
**Date:** November 25, 2026  
**Course & Section:** IT342 – GO1 Systems Integration and Architecture 1  
**Institution:** Cebu Institute of Technology – University  
