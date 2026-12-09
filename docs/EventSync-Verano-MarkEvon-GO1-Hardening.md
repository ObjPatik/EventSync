# IT342 – Systems Integration and Architecture 1
## Project Hardening Report
### Core Feature and External Integrations

---

## Project Information

| Field | Value |
| :--- | :--- |
| **System Name** | EventSync: Localized Event Management and Ticketing Platform |
| **Student Name** | Verano, Mark Evon S. |
| **Section** | GO1 |
| **Core Feature Hardened** | Event Management (CRUD & Multi-Tier Pricing), Real-Time Ticket Purchasing & Gate Check-In, and User Account/Profile Security |
| **External System 1** | SendGrid Email REST API – Automated ticket receipts (FR-012) & 24-hour event reminders (FR-013) |
| **External System 2** | Supabase Cloud REST API – Backend-only event sync & integration health diagnostics |
| **GitHub Repository** | https://github.com/ObjPatik/EventSync |
| **Date Submitted** | 12/09/2026 |

---

## 1. Previous Issues Resolved

The Increment 3 Completion Report had no open functional bugs (`No known issues`). During the hardening audit of the Spring Boot backend (`backend-springboot/`) and React frontend (`frontend/`), three security/resilience gaps were identified and resolved:

| Issue ID | Description | Fix Applied | Status (Fixed / Open) | PR / Branch |
| :---: | :--- | :--- | :---: | :--- |
| **ISS-01** | Spring Boot controllers lacked Spring Security, used MD5 hashes instead of BCrypt, used wildcard `@CrossOrigin(origins = "*")`, returned raw JPA entities, and lacked `@RestControllerAdvice` and Bean Validation. | Implemented stateless Spring Security + HS256 JWT filter, `BCryptPasswordEncoder(10)`, strict `cors.allowed-origins`, Jakarta Bean Validation DTOs, `GlobalExceptionHandler`, and safe response DTOs across all controllers. | **Fixed** | `hardening/security-and-validation` → `develop` |
| **ISS-02** | Outbound SendGrid and Supabase calls lacked explicit connect/read timeouts and graceful fallback handling; React previously held client-side Supabase keys and lacked a 404 Not Found page and 401 session-expiry login redirect. | Added `ExternalHttpConfig` (`3000ms` connect / `5000ms` read timeouts), backend-only `EmailService` and `SupabaseSyncService` with SLF4J error logging and graceful fallback (`fallback_queued` / `fallback_local`), removed client-side Supabase keys from React, and added `NotFoundPage`, 401 expiry redirect, loading states, and confirm-delete modal. | **Fixed** | `hardening/integration-resilience` → `develop` |
| **ISS-03** | Spring Boot backend had no automated JUnit 5 + Spring Boot Test + MockMvc test suite or Maven Wrapper (`./mvnw`). | Added Maven Wrapper (`mvnw` / `mvnw.cmd`) and 12 automated JUnit 5 + MockMvc tests (`CoreFeatureHardeningTest.java`) covering valid requests, 400 validation, 401 unauthenticated, 403 RBAC/IDOR, 409 conflicts, pagination, and SendGrid/Supabase failures. | **Fixed** | `test/core-feature-tests` → `develop` |

---

## 2. Hardening Checklist

### 2.1 Validation and Error Handling

| Item | Status | Evidence |
| :--- | :---: | :--- |
| Bean Validation on request DTOs (`@Valid`, `@NotBlank`, `@Size`, `@Email`, etc.) | **Done** | `backend-springboot/src/main/java/com/citu/eventsync/dto/AuthDtos.java`, `EventDtos.java`, `OrderDtos.java`, `ProfileDtos.java`; Tests #3, #4 |
| Business rules enforced in the service layer (e.g., no double booking, no negative stock) | **Done** | `OrderService.java` (overselling guard `409`, duplicate gate check-in `409`, qty 1–10), `EventService.java` (tier sold-count guard, safe cancellation); Tests #9, #12 |
| Global exception handler (`@RestControllerAdvice`) returns consistent JSON errors | **Done** | `backend-springboot/src/main/java/com/citu/eventsync/exception/GlobalExceptionHandler.java`, `ApiErrorResponse.java` |
| Correct HTTP status codes (`400`, `401`, `403`, `404`, `409`, `500`) | **Done** | `GlobalExceptionHandler.java`, `JwtAuthenticationEntryPoint.java`, `CustomAccessDeniedHandler.java`; Tests #3–#9, #12 |
| No stack traces or internal error details in API responses | **Done** | `application.properties` (`server.error.include-stacktrace=never`), `GlobalExceptionHandler.java` catch-all returns generic 500 message; verified in Test #3 |
| React shows clear error and success messages, and loading states | **Done** | `frontend/src/App.jsx` (`globalError`, `notification` toast, `isLoadingEvents`, `isLoadingOrders`) |
| React has a Not Found page for unknown routes | **Done** | `frontend/src/components/NotFoundPage.jsx` wired to unknown paths in `frontend/src/App.jsx` |

### 2.2 Security and Access Control

| Item | Status | Evidence |
| :--- | :---: | :--- |
| Spring Security protects every core feature endpoint | **Done** | `backend-springboot/src/main/java/com/citu/eventsync/security/SecurityConfig.java`, `JwtAuthenticationFilter.java`; Test #5 |
| Role checks enforced in the backend (not only hidden buttons in React) | **Done** | `SecurityConfig.java` (`hasRole("ORGANIZER")`) & `@PreAuthorize("hasRole('ORGANIZER')")` on `EventController`, `OrganizerController`, `OrderController`, `IntegrationController`; Test #6 |
| Users cannot access another user's record by changing the ID in the URL or request | **Done** | Ownership/IDOR checks in `OrderService.getOrderById`, `cancelOrder`, `processPurchase`, `EventService.updateEvent`, `deleteOrCancelEvent`, `AuthService.updateProfile`, `OrganizerController`; Tests #7, #8 |
| Passwords hashed with BCrypt | **Done** | `SecurityConfig.java` (`BCryptPasswordEncoder(10)`), `AuthService.java` (register, login, changePassword, resetPassword) |
| Tokens/sessions expire, and React handles expired login (redirect to login) | **Done** | `JwtUtil.java` (`jwt.expiration-ms`), `JwtAuthenticationFilter.java`, `frontend/src/App.jsx` (`handleSessionExpired()` clears storage & opens login modal on `401`) |
| CORS limited to the frontend origin (no `"*"`) | **Done** | `SecurityConfig.java` (`cors.allowed-origins=http://localhost:5173,http://localhost:3000`, explicitly filters out `"*"`), `backend/server.js` |
| Secrets and API keys in environment variables, not in the repository or React code | **Done** | `backend-springboot/src/main/resources/application.properties`, `backend-springboot/.env.example`, `.gitignore`, client keys removed from `frontend/src/lib/supabaseClient.js` |
| API responses use DTOs (no password hashes or internal fields exposed) | **Done** | `AuthDtos.UserResponse`, `EventDtos.EventResponse`, `OrderDtos.OrderResponse`, `OrderDtos.PurchaseResponse`; verified in Test #2 |

### 2.3 Data Integrity and Database

| Item | Status | Evidence |
| :--- | :---: | :--- |
| Entity and database constraints set (`nullable`, `unique`, `length`) | **Done** | `User.java`, `Event.java`, `TicketType.java`, `Order.java`, `OrderItem.java`, `PasswordReset.java`, `EmailNotification.java` |
| Multi-step operations use `@Transactional` | **Done** | `OrderService.processPurchase` (`@Transactional(isolation = Isolation.REPEATABLE_READ)` + `PESSIMISTIC_WRITE`), `cancelOrder`, `verifyAndCheckInTicket`, `EventService.createEvent`, `updateEvent`, `deleteOrCancelEvent`, `AuthService` |
| Correct cascade and delete behavior on relationships | **Done** | `Event.java` & `Order.java` (`CascadeType.ALL`, `orphanRemoval = true`); `EventService.deleteOrCancelEvent` safely cancels events with active orders |
| List endpoints paginated where data can grow | **Done** | `PagedResponse.java`; paginated `GET /api/events`, `GET /api/orders/me`, `GET /api/orders/organizer`, `GET /api/notifications/me`; Test #12 |
| Duplicate submissions prevented (button disabled while saving, or backend check) | **Done** | `App.jsx` (`isProcessingPurchase`, `isCancellingOrder`), `CreateEventModal.jsx` (`isSubmitting`), `OrganizerDashboard.jsx` (`isDeletingEvent`, `remindingEventId`, `isVerifying`) |
| Delete actions ask for confirmation in React | **Done** | Styled Confirm Delete / Safe-Cancel Modal in `frontend/src/components/OrganizerDashboard.jsx` |

### 2.4 External Integration Resilience

#### External System 1: SendGrid Email REST API (`POST /v3/mail/send`)

| Item | Status | Evidence |
| :--- | :---: | :--- |
| Called from the app itself (not only tested in Postman) | **Done** | Invoked by `OrderService.processPurchase` (FR-012 receipts) and `EventService.sendEventReminders` (FR-013) via `EmailService.java` |
| Connect and read timeouts set on outbound calls | **Done** | `ExternalHttpConfig.java` (`sendGridRestTemplate`: `connectTimeout=3000ms`, `readTimeout=5000ms`) |
| Failure handled: app does not crash when the external system is down or slow | **Done** | `EmailService.java` catches `RestClientException` and non-2xx responses; checkout still returns `201 Created` (Test #10) |
| User sees a clear message or fallback when the external call fails | **Done** | Returns `emailStatus: "fallback_queued"` with user-friendly `emailNotice` displayed in React toast & persists `EmailNotification` record |
| External API errors logged on the backend | **Done** | SLF4J `log.error("[SendGrid] External API call failed ...", ex)` in `EmailService.java` |
| API key stored in environment variables, called from the backend only | **Done** | `external.sendgrid.api-key=${SENDGRID_API_KEY:}` in `application.properties`; never exposed to React |

#### External System 2: Supabase Cloud REST API (`/rest/v1/events`)

| Item | Status | Evidence |
| :--- | :---: | :--- |
| Called from the app itself (not only tested in Postman) | **Done** | Invoked by `EventService` (`createEvent`, `updateEvent`, `deleteOrCancelEvent`), `OrderService.processPurchase`, and `IntegrationController` (`/api/integrations/status`) via `SupabaseSyncService.java` |
| Connect and read timeouts set on outbound calls | **Done** | `ExternalHttpConfig.java` (`supabaseRestTemplate`: `connectTimeout=3000ms`, `readTimeout=5000ms`) |
| Failure handled: app does not crash when the external system is down or slow | **Done** | `SupabaseSyncService.java` catches `RestClientException` and non-2xx HTTP statuses; event creation still returns `201 Created` (Test #11) |
| User sees a clear message or fallback when the external call fails | **Done** | Returns `cloudSyncStatus: "fallback_local"` and displays live degraded/unavailable health notice in the Backend Integrations modal |
| External API errors logged on the backend | **Done** | SLF4J `log.error("[Supabase] Cloud REST sync failed ...", ex)` in `SupabaseSyncService.java` |
| API key stored in environment variables, called from the backend only | **Done** | `external.supabase.service-key=${SUPABASE_SERVICE_ROLE_KEY:}` in `application.properties`; browser-side keys removed from `frontend/src/lib/supabaseClient.js` |

---

## 3. Automated Tests

| No. | Test Name | What it checks | Expected Result | Pass/Fail |
| :---: | :--- | :--- | :--- | :---: |
| 1 | `validTicketPurchase_succeedsAndDeductsInventory` | Valid ticket purchase by authenticated attendee | `201 Created`, inventory deducted, unique `ES-2026-*` codes, SendGrid & Supabase synced | **Pass** |
| 2 | `validEventCreation_byOrganizer_returns201AndSafeDto` | Valid event creation by organizer & DTO safety | `201 Created`, tiers saved, `passwordHash` absent from response | **Pass** |
| 3 | `invalidEventCreation_returns400WithFieldErrors` | Bean Validation on invalid event payload | `400 Bad Request` with `fieldErrors` and no Java stack trace | **Pass** |
| 4 | `invalidTicketQuantity_returns400` | Bean Validation rejects quantity > 10 | `400 Bad Request` with `fieldErrors.quantity` | **Pass** |
| 5 | `unauthenticatedPurchase_returns401` | Unauthenticated request to `/api/tickets/purchase` | `401 Unauthorized` JSON error | **Pass** |
| 6 | `attendeeCannotCreateEvent_returns403` | Backend RBAC blocks attendee from `POST /api/events` | `403 Forbidden` JSON error | **Pass** |
| 7 | `attendeeBCannotAccessAttendeeAOrder_returns403` | IDOR guard blocks viewing/cancelling another user's order | `403 Forbidden` on GET and POST cancel | **Pass** |
| 8 | `organizerBCannotModifyOrganizerAEvent_returns403` | Ownership guard blocks modifying/deleting another organizer's event | `403 Forbidden` on PUT and DELETE | **Pass** |
| 9 | `oversellingPurchase_returns409Conflict` | Service-layer stock rule prevents overselling | `409 Conflict` ("Sold Out"), inventory unchanged | **Pass** |
| 10 | `sendGridFailure_degradesGracefullyWithoutCrashingCheckout` | SendGrid timeout (`ResourceAccessException`) during checkout | `201 Created`, `emailStatus: fallback_queued`, friendly notice logged | **Pass** |
| 11 | `supabaseFailure_degradesGracefullyWithoutCrashing` | Supabase HTTP `503 Service Unavailable` during event creation | `201 Created`, `cloudSyncStatus: fallback_local`, no crash | **Pass** |
| 12 | `paginationAndDuplicateGateCheckInGuard` | Paginated `GET /api/events` and duplicate gate scan check-in | `200 OK` paged envelope; second scan returns `409 Conflict` | **Pass** |

- **Test location:** `backend-springboot/src/test/java/com/citu/eventsync/CoreFeatureHardeningTest.java`
- **Test run result:** `Tests run: 12, Failures: 0, Errors: 0, Skipped: 0 (BUILD SUCCESS in 19.434 s)`

```text
> cd backend-springboot
> .\mvnw.cmd test -o
[INFO] Running com.citu.eventsync.CoreFeatureHardeningTest
[INFO] Tests run: 12, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 16.20 s -- in com.citu.eventsync.CoreFeatureHardeningTest
[INFO]
[INFO] Results:
[INFO]
[INFO] Tests run: 12, Failures: 0, Errors: 0, Skipped: 0
[INFO]
[INFO] ------------------------------------------------------------------------
[INFO] BUILD SUCCESS
[INFO] ------------------------------------------------------------------------
```

---

## 4. Branches and Pull Requests

| Branch | Merged Into | Pull Request Link | What it contains |
| :--- | :---: | :--- | :--- |
| `hardening/security-and-validation` | `develop` | https://github.com/ObjPatik/EventSync/pulls | Spring Security, JWT, BCrypt, strict CORS, Bean Validation DTOs, `@RestControllerAdvice`, JPA constraints, pagination |
| `hardening/integration-resilience` | `develop` | https://github.com/ObjPatik/EventSync/pulls | Backend-only SendGrid & Supabase timeouts/fallback/logging, Express CORS/timeouts, React 404 page, 401 expiry redirect, loading states, confirm-delete modal |
| `test/core-feature-tests` | `develop` | https://github.com/ObjPatik/EventSync/pulls | Maven Wrapper (`./mvnw`), 12 JUnit 5 + MockMvc tests, README test instructions, Hardening Report PDF |
| `develop` | `main` | https://github.com/ObjPatik/EventSync/pulls | Hardened release |

---

## 5. Evidence Screenshots

- **Screenshot 1 (`docs/screenshots/08-validation-error-sample.png`):** React validation error banner rejecting invalid input.
- **Screenshot 2 (`docs/screenshots/07-organizer-dashboard.png`):** Organizer Dashboard with RBAC protection, Gate Check-In scanner, and event management actions.
- **Screenshot 3 (`docs/screenshots/06-attendee-dashboard.png`):** Attendee Dashboard showing role-scoped digital passes and profile security.
- **Screenshot 4 (`docs/screenshots/pd3-01-event-discovery.png`):** Public Event Discovery Feed backed by paginated `/api/events`.

---

## 6. Remaining Tasks

| No. | Task | Description | Priority | Target Date |
| :---: | :--- | :--- | :---: | :---: |
| 1 | Production Cloud Deployment | Deploy Spring Boot backend (Render/Railway) and React frontend (Vercel) with live production `JWT_SECRET`, `SENDGRID_API_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. | **High** | 12/20/2026 |
| 2 | Event Reviews & Ratings | Optional enhancement allowing checked-in attendees to rate completed events. | **Low** | 01/15/2027 |

---

## 7. Outstanding Issues

| Issue ID | Description | Steps to Reproduce | Severity | Status / Workaround |
| :---: | :--- | :--- | :---: | :--- |
| *None* | **No known issues.** All 12 Spring Boot JUnit/MockMvc tests (`./mvnw test`) and the Vite React production build (`npm run build`) pass with 0 errors. | N/A | None | Resolved |

---

## 8. Test Accounts

| Role | Username / Email | Password |
| :--- | :--- | :--- |
| **Event Organizer** | `mark.organizer@eventsync.ph` | `Password123!` |
| **Student Attendee** | `cit.student@citu.edu.ph` | `Password123!` |

---

## 9. Declaration

I declare that the work described in this report is my own, that it is accurately reflected in my GitHub repository, and that all remaining tasks and known issues are disclosed above.

**Name:** Mark Evon S. Verano  
**Date:** 12/09/2026
