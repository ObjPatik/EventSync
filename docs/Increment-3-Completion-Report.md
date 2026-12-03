# IT342 – Systems Integration and Architecture 1
## Project Development 3
### Implementation / Completion Report

---

## Project Information

| Field | Value |
| :--- | :--- |
| **System Name** | EventSync: Localized Event Management and Ticketing Platform |
| **Student Name** | Verano, Mark Evon S. |
| **Section** | GO1 |
| **Increment** | Project Development 3 – Core System Features Implementation |
| **GitHub Repository** | [https://github.com/ObjPatik/EventSync](https://github.com/ObjPatik/EventSync) |
| **Branch** | `increment-3` |
| **Date Submitted** | 12/03/2026 |

---

## 1. Project Overview

**EventSync** is a localized event management and ticketing web platform built for campus organizations, small business founders, and community organizers across Metro Cebu. It streamlines event publishing, multi-tier ticket pricing, real-time inventory reservation, digital gate pass generation, and organizer sales analytics to replace manual spreadsheet tracking and fragmented social media registration.

**Core features for this increment:** Event Page Creation, Editing & Discovery (`FR-004`–`FR-006`), Real-Time Ticket Purchasing & Digital Pass Generation (`FR-007`–`FR-009`), Organizer Real-Time Sales Dashboard, Gate Check-In & Attendee CSV Export (`FR-010`–`FR-011`), and Automated SendGrid Ticket Receipts & 24-Hour Event Reminders (`FR-012`–`FR-013`).

**Justification:** These features represent the primary operational purpose of EventSync as specified in the approved SRS—enabling organizers to publish and manage events end-to-end while allowing attendees to discover events, check out securely without overselling, and receive verified digital tickets with automated email receipts.

---

## 2. Features Implemented in This Increment

### 2.1 Previously Completed Features (Increments 1 & 2 — Preserved & Verified)

*Status: Complete / Partial / Not Working.*

| SRS ID | Feature | Status | Notes |
| :---: | :--- | :---: | :--- |
| **FR-001** | **Account Registration & Login / Logout** | **Complete** | Full registration with email validation, duplicate prevention, BCrypt (10 salt rounds) password hashing, and 7-day JWT sessions. |
| **FR-002** | **Role-Based Access Control & Dashboards** | **Complete** | Distinct `attendee` and `organizer` roles enforced at API middleware (`requireRole`) and React route/component level. |
| **FR-003** | **User Profile Management (View & Edit)** | **Complete** | `GET/PUT /api/profile/me` with input validation and strict `403 Forbidden` cross-user tampering protection. |
| **Inc 2** | **Forgot Password & Change Password** | **Complete** | 15-minute expiring single-use recovery tokens (`POST /api/auth/forgot-password`, `/reset-password`) and verified password rotation (`PUT /api/auth/change-password`). All 19 Increment 2 tests pass. |

---

### 2.2 Core System Features (Mandatory — SRS Must Have)

| SRS ID | Priority | Feature | Status | Implementation Summary |
| :---: | :---: | :--- | :---: | :--- |
| **FR-004** | **Must Have** | **Event Page Creation, Editing & Cancellation** | **Complete** | Organizers create, edit, and delete/cancel event pages (`POST/PUT/DELETE /api/events`) with title, description, schedule, venue, category, banner, and visibility status. Ownership is strictly enforced (`403 Forbidden` for non-owners). |
| **FR-005** | **Must Have** | **Multi-Tier Ticket Capacity & Pricing** | **Complete** | Organizers define dynamic pricing tiers (Free or PHP-priced) with per-tier quantities. Editing tiers preserves already-sold counts and prevents reducing capacity below tickets sold. |
| **FR-006** | **Must Have** | **Public Event Discovery Feed** | **Complete** | Live backend-synced discovery feed (`GET /api/events`) displaying published events with real-time keyword search, category filtering, and live remaining seat badges. |
| **FR-007** | **Must Have** | **Secure Ticket Checkout & Payment Selection** | **Complete** | Authenticated attendees select ticket tier, quantity (1–10), and payment method (`GCash`, `Maya`, `Credit/Debit Card`, or automatic `Free Admission`) via `POST /api/tickets/purchase`. |
| **FR-008** | **Must Have** | **Real-Time Atomic Capacity Deduction** | **Complete** | Per-ticket concurrency lock (`withTicketLock`) and PostgreSQL `FOR UPDATE` RPC atomically deduct purchased seats and reject overselling with `409 Conflict`. |
| **FR-009** | **Must Have** | **Unique Digital Ticket Generation** | **Complete** | Generates cryptographically unique reference codes (`ES-2026-<HEX>`) with QR pass, barcode, print view, and Google Calendar export. |
| **FR-010** | **Must Have** | **Organizer Real-Time Sales Dashboard** | **Complete** | `GET /api/dashboard/organizer` and `GET /api/orders/organizer` display live revenue (PHP), tickets sold, gate check-in count, occupancy %, and per-event breakdown. |
| **FR-012** | **Must Have** | **Automated SendGrid Email Ticket Receipts** | **Complete** | Immediately dispatches ticket receipts via SendGrid REST API (when `SENDGRID_API_KEY` is configured) and persists structured delivery logs in `email_notifications` viewable in the Digital Ticket modal. |

---

### 2.3 Additional System Features (SRS Should Have, Could Have & Enhancements)

| SRS ID | Priority | Feature | Status | Implementation Summary |
| :---: | :---: | :--- | :---: | :--- |
| **FR-011** | **Should Have** | **Registered Attendee Roster & CSV Export** | **Complete** | Searchable, filterable attendee roster in Organizer Dashboard plus server-side RFC-4180 CSV export (`GET /api/events/:id/attendees/export`). |
| **FR-013** | **Could Have** | **Automated 24-Hour Event Reminders** | **Complete** | Organizers dispatch 24-hour event reminder notifications (`POST /api/events/:id/send-reminders`) to all unique registered attendees, persisted in `email_notifications`. |
| **Enhancement** | **Usability** | **Gate Pass Verification & Check-In Scanner** | **Complete** | `POST /api/tickets/verify` allows organizers to validate ticket codes at event entrances, mark attendees checked-in, and block duplicate gate entry (`409 Conflict`). |
| **Enhancement** | **Usability** | **Attendee Order Cancellation & Capacity Restore** | **Complete** | `POST /api/orders/:id/cancel` lets attendees cancel unchecked orders and atomically restores tickets to event and tier inventory. |

---

### 2.4 User Roles, Flows, CRUD & Architecture

#### User Roles and Access

| Role | What this role can do in Increment 3 |
| :--- | :--- |
| **Event Organizer** | Create, edit, and delete/cancel own events (`FR-004`); configure multi-tier pricing and capacity (`FR-005`); view real-time revenue and sales KPIs (`FR-010`); verify and check in attendee tickets at the gate; export attendee rosters to CSV (`FR-011`); dispatch 24-hour event reminders (`FR-013`). |
| **Student / Attendee** | Discover and filter published events (`FR-006`); select ticket tier, quantity, and payment method (`FR-007`); view unique digital passes and SendGrid email receipts (`FR-009`, `FR-012`); cancel unchecked orders to restore capacity. |
| **Public / Guest** | Browse and search published events on the discovery feed (`FR-006`); prompted to sign in before completing ticket checkout. |

#### End-to-End User Flow

1. **Organizer Publishes Event (`FR-004`, `FR-005`)**: Organizer logs in, clicks *Create Event*, enters title, schedule, venue, description, and multi-tier pricing, and submits to `POST /api/events`.
2. **Attendee Discovers & Purchases Ticket (`FR-006`, `FR-007`, `FR-008`)**: Attendee browses the live discovery feed, selects an event, chooses a tier, quantity, and payment method (`GCash` / `Maya` / `Card`), and clicks *Confirm & Purchase*.
3. **Digital Pass & Email Receipt Issued (`FR-009`, `FR-012`)**: The backend atomically deducts inventory, generates unique `ES-2026-XXXXXX` gate codes, logs the SendGrid receipt in `email_notifications`, and displays the interactive Digital Pass & Receipt modal.
4. **Organizer Monitors Sales, Checks In & Exports (`FR-010`, `FR-011`, `FR-013`)**: Organizer views updated revenue and seat counts in real time, verifies the attendee's ticket code in the Gate Check-In panel (blocking duplicate scans), sends 24-hour reminders, and downloads the verified attendee CSV roster.

#### CRUD Operations Matrix

| Operation | Implemented? | Where in the UI / API | Who can do it |
| :--- | :---: | :--- | :--- |
| **Create** | **Yes** | Create Event Modal (`POST /api/events`), Ticket Checkout (`POST /api/tickets/purchase`), Send Reminders (`POST /api/events/:id/send-reminders`) | Organizer (Events/Reminders), Authenticated Users (Orders) |
| **Read** | **Yes** | Event Discovery (`GET /api/events`), Attendee Orders (`GET /api/orders/me`), Organizer Analytics & CSV (`GET /api/dashboard/organizer`, `/attendees/export`), Notifications (`GET /api/notifications/me`) | Public (Published Events), Role-Restricted (Dashboards/Orders) |
| **Update** | **Yes** | Edit Event Modal (`PUT /api/events/:id`), Gate Check-In (`POST /api/tickets/verify`), Cancel Order (`POST /api/orders/:id/cancel`) | Event Owner (Organizer), Order Owner (Attendee) |
| **Delete** | **Yes** | Delete / Safe-Cancel Event button in Organizer Dashboard (`DELETE /api/events/:id`) | Event Owner (Organizer) |

#### Database Models (`supabase/schema.sql` & `backend/data/database.json`)

| Model / Table | Key Fields | Relationships |
| :--- | :--- | :--- |
| **users** | `user_id, email, password_hash, role, name, phone, bio, avatar_url, created_at` | PK: `user_id`. 1-to-Many with `events`, `orders`, `password_resets`, `email_notifications`. |
| **events** | `event_id, org_id, title, description, date, location, capacity, category, banner_url, status` | PK: `event_id`. FK: `org_id → users(user_id)`. 1-to-Many with `ticket_types`, `orders`. |
| **ticket_types** | `ticket_id, event_id, name, price, available_qty, initial_qty` | PK: `ticket_id`. FK: `event_id → events(event_id) ON DELETE CASCADE`. |
| **orders** | `order_id, user_id, event_id, total_amount, payment_method, payment_ref, status, date` | PK: `order_id`. FK: `user_id → users(user_id)`, `event_id → events(event_id)`. |
| **order_items** | `item_id, order_id, ticket_id, unique_code, checked_in, checked_in_at` | PK: `item_id`. Unique: `unique_code`. FK: `order_id → orders(order_id)`. |
| **email_notifications** | `notification_id, type, order_id, event_id, user_id, recipient_email, subject, provider, status, sent_at` | PK: `notification_id`. FK: `order_id`, `event_id`, `user_id`. |

#### Key Files

| Layer | File Path(s) |
| :--- | :--- |
| **Backend API & Business Logic** | `backend/server.js`, `backend/data/database.json` |
| **Database Schema (PostgreSQL)** | `supabase/schema.sql` |
| **Frontend Views & Modals** | `frontend/src/App.jsx`, `frontend/src/components/CreateEventModal.jsx`, `frontend/src/components/EventDetailModal.jsx`, `frontend/src/components/DigitalTicketModal.jsx`, `frontend/src/components/OrganizerDashboard.jsx`, `frontend/src/components/EventDiscovery.jsx` |
| **Automated Test Suites** | `backend/tests/increment3.test.js` (17 tests), `backend/tests/increment2.test.js` (19 tests), `backend/tests/auth.test.js` |

#### Validation and Business Rules

| Rule | How It Is Enforced |
| :--- | :--- |
| **Overselling Prevention (`FR-008`)** | Per-ticket async mutex (`withTicketLock`) + PostgreSQL `FOR UPDATE` row lock rejects purchases exceeding `available_qty` with `409 Conflict`. |
| **Event Ownership Guard (`FR-004`)** | `PUT/DELETE /api/events/:id` and `POST /api/events/:id/send-reminders` verify `event.org_id === req.user.userId` (`403 Forbidden` otherwise). |
| **Safe Event Cancellation** | `DELETE /api/events/:id` marks events with active orders as `cancelled` instead of hard-deleting, preserving attendee passes and receipts. |
| **Duplicate Gate Entry Prevention** | `POST /api/tickets/verify` tracks `checked_in_codes[code]` and returns `409 Conflict` with original timestamp on duplicate scans. |
| **Tier Capacity Integrity** | `PUT /api/events/:id` blocks reducing a tier's total capacity below its already-sold ticket count (`400 Bad Request`). |
| **Transaction Quantity Bounds** | `POST /api/tickets/purchase` enforces integer quantities between `1` and `10` (`400 Bad Request`). |

---

## 3. Automated Testing & Verification Results (36/36 Passing)

- **Increment 2 Regression Suite (`backend/tests/increment2.test.js`)**: **19 / 19 PASSED (100%)**
- **Increment 3 Core Features Suite (`backend/tests/increment3.test.js`)**: **17 / 17 PASSED (100%)**
- **Frontend Production Build (`npm run build --prefix frontend`)**: **Built in 3.65s, 0 errors**

---

## 4. Visual Evidence (Screenshots)

| Figure | Description |
| :---: | :--- |
| **Figure 1** | ![Event Discovery Feed](./screenshots/pd3-01-event-discovery.png)<br>*(Live Event Discovery Feed synced with backend database, displaying published Cebu events, category filters, and real-time seat inventory — FR-006)* |
| **Figure 2** | ![Organizer Dashboard](./screenshots/07-organizer-dashboard.png)<br>*(Organizer Control Center displaying real-time sales KPIs, event management actions, gate check-in verification, and attendee CSV export — FR-010, FR-011)* |
| **Figure 3** | ![Attendee Dashboard](./screenshots/06-attendee-dashboard.png)<br>*(Attendee Dashboard showing claimed digital passes, unique verification codes, and quick access to profile & event browsing — FR-009)* |
| **Figure 4** | ![Validation Error Handling](./screenshots/08-validation-error-sample.png)<br>*(Server and client input validation rejecting malformed requests and unauthorized actions with explicit error banners)* |

---

## 5. Remaining Tasks

| No. | Task | Description | Priority | Target Increment |
| :---: | :--- | :--- | :---: | :---: |
| **1** | **Live Production Deployment & Cloud Env** | Deploy frontend to Vercel/Firebase Hosting and backend to Render/Railway connected to live Supabase PostgreSQL & SendGrid API keys. | **High** | Final Deployment |
| **2** | **Event Reviews & Ratings** | Allow checked-in attendees to submit ratings and feedback for completed events. | **Low** | Optional Enhancement |

---

## 6. Outstanding Issues

| Issue ID | Description | Steps to Reproduce | Severity | Status / Workaround |
| :---: | :--- | :--- | :---: | :--- |
| *None* | **No known issues.** All 36 automated integration tests (19 Increment 2 + 17 Increment 3) and the Vite production build passed with 100% success. | N/A | None | **Resolved & Fully Functional** |

---

## 7. Test Accounts

| Role | Username / Email | Password |
| :--- | :--- | :--- |
| **Event Organizer** | `mark.organizer@eventsync.ph` | `Password123!` |
| **Student Attendee** | `cit.student@citu.edu.ph` | `Password123!` |
| **Test Student** | `test.student@citu.edu.ph` | `Password123!` |

---

## 8. Declaration

I declare that the work described in this report is my own, that it is accurately reflected in my GitHub repository, and that all remaining tasks and known issues are disclosed above.

**Name:** Mark Evon S. Verano  
**Date:** 12/03/2026
