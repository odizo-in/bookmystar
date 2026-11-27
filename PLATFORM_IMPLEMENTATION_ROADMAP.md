# BookMyStar — Module-by-Module Implementation & Remediation Roadmap

> **Purpose:** Complete step-by-step engineering plan to transition **BookMyStar** from its current hybrid mock/`localStorage` state to a production-ready, end-to-end backend-wired platform. Each module includes exact file targets, technical requirements, and a ready-to-use **execution prompt** you can confirm or run one module at a time.

---

## Execution Order Overview

| Order | Module | Primary Goal |
|---|---|---|
| **1** | **Security, Auth & Database Integrity** | Remove auth backdoor, fix `BookingStatus` & wallet bugs, enforce JWT/ownership, fix Influencer signup password input, wire `me`/`logout`/password reset. |
| **2** | **Marketplace, Discovery & Landing Page** | Wire real creator detail/categories APIs, enforce real slot/blackout availability, fix landing page dead directory & legal links. |
| **3** | **Booking Lifecycle & Razorpay Payments** | Server-side pricing, Redis/DB slot locking, real Razorpay checkout + signature/webhook verification, backend invoices & cancellations. |
| **4** | **Real-Time Calling, WebRTC & Settlement** | Authenticate Socket.IO `/calls`, scope room broadcasts, wire `callApi.getToken` (STUN/TURN) & `endSession` escrow release, fix chat echo & post-call reviews. |
| **5** | **Creator Studio (Profile, Pricing, Schedule, KYC, Payouts)** | Build missing Call Pricing UI, wire `/api/creator/*` & `/api/payouts/*`, real media upload, live dashboard charts, remove empty stubs. |
| **6** | **Fan Portal, Grievances, Notifications & Emails** | Wire Fan profile/password endpoints, `/api/grievances`, `/notifications` socket, `nodemailer` emails, and remove 0-byte stubs. |
| **7** | **Admin Console & RBAC** | Replace mock `loginAdmin` with real JWT login, wire all 11 Admin screens to `/api/admin/*`, add missing refund/grievance/media/RBAC endpoints. |

---

## Module 1: Security, Auth & Database Integrity (Foundation)

### Scope & Technical Tasks
1. **Remove Auth Backdoor (`backend/src/services/auth.service.ts`):**
   - Remove the hardcoded demo password bypass (`'Password@123'`, `'password123'`, `'creator123'`, `'Admin@2026'`) in `AuthService.login`.
   - Ensure `AuthService.register` for `CREATOR` also initializes `CreatorWallet`, `CreatorSocialLinks`, and `CreatorAvailability` and checks `handle` uniqueness.
2. **Fix Database & Error Handling Bugs:**
   - Fix `CreatorService.getStudioStats` (`backend/src/services/creator.service.ts`) from `where: { id: creatorId }` to `where: { creatorId }`.
   - Align `BookingStatus` across `backend/prisma/schema.prisma`, `backend/src/services/booking.service.ts`, and `backend/src/services/call.service.ts` (use consistent enum values—e.g., add `PENDING`, `ACCEPTED`, `REJECTED` to `BookingStatus` in `schema.prisma` or standardize on `CONFIRMED`/`CANCELLED` and regenerate Prisma client).
   - Fix `backend/src/config/mongoDirect.ts` to derive the database name from `DATABASE_URL` instead of hardcoding `'bookmystar'`, and audit `prisma.$transaction` calls if running on standalone MongoDB.
   - Introduce an `AppError(message, statusCode)` class so `backend/src/middleware/error.middleware.ts` returns proper `400`/`401`/`403`/`404`/`409` codes instead of `500`.
3. **Fix Frontend Auth & Influencer Registration:**
   - Add the missing password `<input>` bound to `infPassword` in Influencer Sign-Up in `src/components/auth/AuthPage.tsx` and `src/components/landing/CommercialLandingPage.tsx`.
   - Update `src/context/AppContext.tsx` to validate `bms_access_token` via `authApi.me()` on app load, call `authApi.logout()` in `logout()`, and block `ADMIN` from `loginUser`/`loginInfluencer`.
   - Implement `POST /api/auth/forgot-password` and `POST /api/auth/reset-password` (schemas already exist in `backend/src/validators/auth.validator.ts`) and wire them to the Forgot Password UI.

### Module 1 Prompt
> **Prompt:**  
> Implement **Module 1 (Security, Auth & Database Integrity)** from `PLATFORM_IMPLEMENTATION_ROADMAP.md`:  
> 1. In `backend/src/services/auth.service.ts`, remove the demo password backdoor in `login()`, check `handle` uniqueness on creator registration, and create `CreatorWallet`, `CreatorSocialLinks`, and `CreatorAvailability` on creator signup.  
> 2. Fix `CreatorService.getStudioStats` (`where: { creatorId }`), align `BookingStatus` between `backend/prisma/schema.prisma`, `booking.service.ts`, and `call.service.ts`, fix `mongoDirect.ts` DB name resolution, and add an `AppError` class for `error.middleware.ts`.  
> 3. Implement `/api/auth/forgot-password` and `/api/auth/reset-password` in `auth.routes.ts`/`auth.controller.ts`/`auth.service.ts`.  
> 4. In `src/components/auth/AuthPage.tsx` and `src/components/landing/CommercialLandingPage.tsx`, add the missing password input for Influencer registration and wire Forgot Password to the backend.  
> 5. In `src/context/AppContext.tsx`, validate restored sessions via `authApi.me()` and call `authApi.logout()` on sign-out.  
> Run `npx tsc --noEmit` in both root and `backend/` to verify.

---

## Module 2: Marketplace, Discovery & Landing Page

### Scope & Technical Tasks
1. **Wire Real Marketplace Endpoints (`src/context/AppContext.tsx`, `src/services/api.ts`):**
   - Stop silently masking API errors with `INITIAL_INFLUENCERS` in production; surface a clear loading/error/empty state (keep mock seeding strictly behind an explicit dev flag if needed).
   - Wire `marketplaceApi.getCreator(idOrHandle)` in `src/components/user/InfluencerDetailView.tsx` and `marketplaceApi.getCategories()` in `src/components/user/UserHome.tsx`.
   - Reset `selectedCallType` and `selectedSlot` when switching influencers in `InfluencerDetailView.tsx`.
2. **Real Slot Availability Validation (`UserHome.tsx`, `InfluencerDetailView.tsx`, `backend/src/services/marketplace.service.ts`):**
   - Filter available time slots against creator `isTakingBookings`, `availability.days` / `weeklySchedule`, `availability.blockedDates`, and existing non-cancelled bookings for the selected date.
3. **Fix Landing Page (`src/components/landing/CommercialLandingPage.tsx`):**
   - Either render the creator discovery/search/filter grid (which already has `searchQuery`, `selectedCategory`, `maxPrice`, `filteredInfluencers`, and `handleBookStar` defined) or remove the dead filter code.
   - Replace dead `<span>` footer items (`Privacy Policy`, `Terms of Service`, `Refund Policy`, etc.) and `AuthPage.tsx` footer links with working modal/route views.

### Module 2 Prompt
> **Prompt:**  
> Implement **Module 2 (Marketplace, Discovery & Landing Page)** from `PLATFORM_IMPLEMENTATION_ROADMAP.md`:  
> 1. Wire `marketplaceApi.getCreator()` in `InfluencerDetailView.tsx` and `marketplaceApi.getCategories()` in `UserHome.tsx`, removing silent `INITIAL_INFLUENCERS` fallback masking and fixing state reset on influencer change.  
> 2. Enforce real slot availability checks (`isTakingBookings`, `weeklySchedule`/`days`, `blockedDates`, and already-booked slots for the chosen date) in both backend marketplace/booking validation and `UserHome.tsx` / `InfluencerDetailView.tsx`.  
> 3. In `CommercialLandingPage.tsx`, render the creator search/discovery section using the existing filter state (or clean up dead code) and make all legal/policy footer links in `CommercialLandingPage.tsx` and `AuthPage.tsx` interactive.  
> Verify with `npx tsc --noEmit`.

---

## Module 3: Booking Lifecycle & Razorpay Payments

### Scope & Technical Tasks
1. **Secure Booking Routes & Server-Side Pricing (`backend/src/routes/booking.routes.ts`, `booking.controller.ts`, `booking.service.ts`):**
   - Replace `optionalAuthenticateJwt` with `authenticateJwt` (and role/ownership checks) on `lock-slot`, `release-slot`, `checkout`, `my-bookings`, `accept`, `reject`, and `PUT /:id/status`.
   - Compute `amount`, `commission`, and `gst` strictly on the server from `CallPricing` + `CommissionSettings` (never trust client-supplied `amount` or `fanId`).
   - Remove the `resolveCreatorProfile` / `resolveFanProfile` fallback that assigns bookings to random/first profiles when an ID is missing.
   - On `checkout`, create the `Booking` as `PENDING` payment (`paymentStatus: 'PENDING'`) and create a real Razorpay order—do **not** mark `PAID` or credit `CreatorWallet.escrowBalance` until payment is verified.
2. **Wire Checkout, Razorpay Verification & Webhook (`src/components/modals/CheckoutModal.tsx`, `backend/src/controllers/payment.controller.ts`):**
   - In `CheckoutModal.tsx`, call `bookingApi.lockSlot()` on open, `bookingApi.calculatePrice()` for breakdown, `bookingApi.releaseSlot()` on close/timeout, and remove the `setTimeout(1200)` fake payment + dummy card/UPI form.
   - Integrate Razorpay Checkout (`window.Razorpay`) using the order returned by `/api/bookings/checkout`, then call `POST /api/payments/verify` (`paymentController.verifyPayment`).
   - Update `verifyPayment` to verify booking ownership, mark `Payment` & `Booking` as `PAID`, and credit `CreatorWallet.escrowBalance`.
   - Fix `POST /api/payments/webhook` to verify HMAC using the raw request body and handle `payment.captured`, `payment.failed`, and `refund.processed` events.
3. **Invoices, Cancellations & UI Fixes:**
   - Remove unused `src/services/paymentService.ts` and remove silent local-only booking fallback in `AppContext.tsx` (`createBooking`, `acceptBooking`, `rejectBooking`).
   - Wire `cancelBooking` in `UserBookings.tsx` and `InfluencerBookings.tsx` to `PUT /api/bookings/:id/status` (with backend cancellation/refund logic).
   - Wire `InvoiceModal.tsx` to `GET /api/payments/invoice/:bookingRef` (with ownership check in `payment.controller.ts`).
   - Fix the `"Accept"` button label to `"Join Call"` on accepted bookings in `src/components/influencer/InfluencerBookings.tsx` (line 421).

### Module 3 Prompt
> **Prompt:**  
> Implement **Module 3 (Booking Lifecycle & Razorpay Payments)** from `PLATFORM_IMPLEMENTATION_ROADMAP.md`:  
> 1. Secure all booking endpoints in `backend/src/routes/booking.routes.ts` with `authenticateJwt` and ownership checks, compute prices/commission/GST server-side in `booking.service.ts`, remove dummy profile fallbacks, and only credit `escrowBalance` after payment verification.  
> 2. Update `payment.controller.ts` (`/verify`, `/webhook`, `/invoice/:bookingRef`) with ownership checks, raw-body webhook HMAC verification, and real DB updates.  
> 3. Wire `CheckoutModal.tsx` to `lockSlot`, `releaseSlot`, `calculatePrice`, and Razorpay Checkout (removing the `setTimeout` mock), wire `cancelBooking` to `bookingApi.updateStatus`, wire `InvoiceModal.tsx` to `/api/payments/invoice/:bookingRef`, delete unused `src/services/paymentService.ts`, and fix the `"Accept"` -> `"Join Call"` label in `InfluencerBookings.tsx`.  
> Verify with `npx tsc --noEmit` in both root and `backend/`.

---

## Module 4: Real-Time Calling, WebRTC & Post-Call Settlement

### Scope & Technical Tasks
1. **Secure Socket.IO `/calls` (`backend/src/sockets/call.socket.ts`):**
   - Require valid JWT verification in `callNamespace.use` and do not let `handshake.auth` overwrite verified JWT user claims.
   - Replace global `socket.broadcast.emit` / `callNamespace.emit` for `call:incoming`, `call:accept`, `call:decline`, `call:cancel`, and `booking:created` with targeted room emissions (`user:${fanId}`, `creator:${creatorId}`, or `room:${roomName}`).
2. **Wire Call Tokens, TURN & Session End (`src/services/webrtc.ts`, `src/components/call/LiveCallRoom.tsx`, `backend/src/controllers/call.controller.ts`):**
   - Call `callApi.getToken(bookingRef)` before joining `LiveCallRoom` so `WebRTCService` receives server-issued `callToken` and STUN/TURN `iceServers` (`ENV.WEBRTC`).
   - Consolidate Socket.IO connections (or pass the verified JWT token in `callSignal.ts` and `webrtc.ts`).
   - In `LiveCallRoom.tsx` `handleEndCallClicked`, call `callApi.endSession(roomName)` so `callService.endCallSession()` marks the call `COMPLETED` and moves funds from `escrowBalance` to `pendingBalance`/`availableBalance`.
   - Enforce participant ownership check in `POST /api/calls/end/:roomName` (`call.controller.ts` / `call.service.ts`).
3. **Fix Call Chat & Post-Call Reviews:**
   - Fix duplicate chat message rendering in `LiveCallRoom.tsx` (`handleSendChat` vs incoming `call:chat-message`).
   - Add backend `POST /api/reviews` and `GET /api/reviews/creator/:creatorId` endpoints (using Prisma `Review` model) and wire `LiveCallRoom.tsx` post-call rating and `InfluencerDetailView.tsx` reviews to them.
   - Wire `LiveCallRoom.tsx` post-call incident report to `POST /api/grievances`.

### Module 4 Prompt
> **Prompt:**  
> Implement **Module 4 (Real-Time Calling, WebRTC & Post-Call Settlement)** from `PLATFORM_IMPLEMENTATION_ROADMAP.md`:  
> 1. Enforce JWT authentication in `backend/src/sockets/call.socket.ts` and scope `call:incoming`, `call:accept`, `call:decline`, `call:cancel`, and `booking:created` emissions to targeted user/creator/call rooms instead of global broadcasts.  
> 2. Enforce participant authorization in `POST /api/calls/end/:roomName` (`call.controller.ts`/`call.service.ts`).  
> 3. Wire `callApi.getToken()` (passing dynamic STUN/TURN `iceServers` to `WebRTCService`) and `callApi.endSession()` in `LiveCallRoom.tsx` `handleEndCallClicked`, and fix duplicate chat message echoes in `handleSendChat`.  
> 4. Add backend `/api/reviews` endpoints (`POST /`, `GET /creator/:creatorId`) and wire `LiveCallRoom.tsx` post-call reviews and incident reports to the backend.  
> Verify with `npx tsc --noEmit` in both root and `backend/`.

---

## Module 5: Creator Studio (Profile, Pricing, Schedule, Gallery/KYC, Payouts)

### Scope & Technical Tasks
1. **Creator Pricing & Availability (`src/components/influencer/InfluencerCallPricing.tsx`, `InfluencerPricingSchedule.tsx`, `src/services/api.ts`):**
   - Implement `InfluencerCallPricing.tsx` (currently 0 bytes) or integrate call rate & voice/video toggle controls into `InfluencerPricingSchedule.tsx`, wired to `PUT /api/creator/pricing`.
   - Add `creatorApi` methods to `src/services/api.ts` (`getStudioStats`, `updateProfile`, `updatePricing`, `updateAvailability`, `submitKyc`, `uploadMedia`) and `payoutApi` (`requestPayout`, `getMyPayouts`).
   - Wire `InfluencerPricingSchedule.tsx` to `PUT /api/creator/availability` and fix the broken `"Fan Preview"` button (`navigate` / preview modal).
   - Remove the 0-byte stub `src/components/influencer/WeeklyCalendarSchedule.tsx` and unused `src/components/influencer/ClockTimeSelector.tsx`.
2. **Creator Profile, Media Upload & KYC (`CoreCreatorDetails.tsx`, `InfluencerContentProfile.tsx`, `backend/src/integrations/storage/cloudinary.ts`):**
   - Wire `CoreCreatorDetails.tsx` `handleSave()` and `syncSocialToBackend()` to `PUT /api/creator/profile`.
   - Replace the `cloudinary.ts` stub with real Cloudinary/object-storage upload (or signed upload / local disk fallback for dev) and add `POST /api/creator/media` + `DELETE /api/creator/media/:id` endpoints wired to `InfluencerContentProfile.tsx`.
   - Make the KYC tab in `InfluencerContentProfile.tsx` interactive, submitting documents/PAN/bank details to `POST /api/creator/kyc`.
3. **Creator Dashboard Analytics & Payouts (`InfluencerDashboard.tsx`, `InfluencerEarningsPayouts.tsx`):**
   - Wire `InfluencerDashboard.tsx` to `GET /api/creator/studio/stats` and compute the revenue chart from real `bookings` data (removing hardcoded Nov 2026 mock numbers). Fix `bookingStatus` check to include `'CONFIRMED'`/`'accepted'`.
   - Wire `InfluencerEarningsPayouts.tsx` to `GET /api/payouts/my-payouts` and `POST /api/payouts/request`.
   - Replace placeholder `[PLACEHOLDER]` clauses in `InfluencerTermsConditions.tsx` with final policy copy and wire `"File Safety Ticket"` to `/influencer/reviews` (and fix `getPathActiveView` in `AppContext.tsx` for `/influencer/terms-conditions` & `/influencer/terms-policies`).

### Module 5 Prompt
> **Prompt:**  
> Implement **Module 5 (Creator Studio)** from `PLATFORM_IMPLEMENTATION_ROADMAP.md`:  
> 1. Add `creatorApi` and `payoutApi` to `src/services/api.ts`.  
> 2. Implement call pricing controls in `InfluencerCallPricing.tsx` (or `InfluencerPricingSchedule.tsx`) wired to `PUT /api/creator/pricing`, wire `InfluencerPricingSchedule.tsx` to `PUT /api/creator/availability`, fix `"Fan Preview"`, and delete empty `WeeklyCalendarSchedule.tsx`.  
> 3. Wire `CoreCreatorDetails.tsx` to `PUT /api/creator/profile`, implement real media upload (`POST/DELETE /api/creator/media` + real `cloudinary.ts` or dev storage), and wire `InfluencerContentProfile.tsx` KYC submission to `POST /api/creator/kyc`.  
> 4. Wire `InfluencerDashboard.tsx` to `GET /api/creator/studio/stats` (replacing hardcoded chart data), wire `InfluencerEarningsPayouts.tsx` to `/api/payouts/*`, and fix `InfluencerTermsConditions.tsx` routing & placeholder text.  
> Verify with `npx tsc --noEmit` in both root and `backend/`.

---

## Module 6: Fan Portal, Grievances, Notifications & Emails

### Scope & Technical Tasks
1. **Fan Profile & Security (`UserProfileSettings.tsx`, `backend/src/routes/auth.routes.ts`):**
   - Add backend endpoints for `PUT /api/auth/profile` (or `/api/fan/profile`) and `POST /api/auth/change-password` (verifying current password via `bcrypt`), and wire `UserProfileSettings.tsx` to them.
   - Remove hardcoded fake "Active Device Sessions" or back them with real session tracking, and wire account deactivation (`UserStatus.DEACTIVATED`).
   - Remove 0-byte unused files: `UserWelcomeDashboard.tsx`, `UserTransactions.tsx`, `UserSubscriptions.tsx`.
2. **Grievances End-to-End (`UserGrievances.tsx`, `InfluencerReviewsGrievances.tsx`, `backend/src/routes/grievance.routes.ts`, `grievance.controller.ts`):**
   - Add `grievanceApi` (`create`, `getMyTickets`, `reply`) to `src/services/api.ts` and wire both `UserGrievances.tsx` and `InfluencerReviewsGrievances.tsx` (including creator replies and a booking selector).
   - Add ownership check in `POST /api/grievances/:id/reply` so only the ticket owner or an `ADMIN` can reply.
3. **Real-Time Notifications & Email Integration (`UserDashboardLayout.tsx`, `InfluencerDashboardLayout.tsx`, `notification.socket.ts`, `email.ts`):**
   - Add `/api/notifications` (`GET /`, `PUT /:id/read`) using the Prisma `Notification` model, emit events via `/notifications` Socket.IO namespace (`notification.socket.ts`), and filter/mark-read notifications in `UserDashboardLayout.tsx` and `InfluencerDashboardLayout.tsx`.
   - Wire `emailService` (`backend/src/integrations/notifications/email.ts`) into registration, password reset, and booking confirmation flows.

### Module 6 Prompt
> **Prompt:**  
> Implement **Module 6 (Fan Portal, Grievances, Notifications & Emails)** from `PLATFORM_IMPLEMENTATION_ROADMAP.md`:  
> 1. Add backend profile update and password-change endpoints and wire `UserProfileSettings.tsx` to them; delete 0-byte `UserWelcomeDashboard.tsx`, `UserTransactions.tsx`, and `UserSubscriptions.tsx`.  
> 2. Add `grievanceApi` to `src/services/api.ts`, enforce sender ownership on `POST /api/grievances/:id/reply`, and wire `UserGrievances.tsx` and `InfluencerReviewsGrievances.tsx` to `/api/grievances`.  
> 3. Add `/api/notifications` endpoints, emit real-time events via `notification.socket.ts`, and wire notification filtering + mark-as-read in `UserDashboardLayout.tsx` and `InfluencerDashboardLayout.tsx`.  
> 4. Wire `emailService` (`nodemailer`) into auth and booking confirmation flows.  
> Verify with `npx tsc --noEmit` in both root and `backend/`.

---

## Module 7: Admin Console & RBAC

### Scope & Technical Tasks
1. **Real Admin Authentication (`AdminLoginPage.tsx`, `AppContext.tsx`):**
   - Replace the client-side `loginAdmin` stub in `AppContext.tsx` with `authApi.login(email, password)`, verify `user.role === 'ADMIN'`, and store `bms_access_token` so all `/api/admin/*` requests carry a valid `ADMIN` JWT.
2. **Add Missing Backend Admin Endpoints (`backend/src/routes/admin.routes.ts`, `admin.controller.ts`, `admin.service.ts`):**
   - Add `validateRequest` Zod schemas to all `PUT`/`POST` admin routes.
   - Add `POST /api/admin/bookings/:id/refund` (creating `Refund` + updating `Payment` / `Booking` / `EscrowTransaction`).
   - Add `PUT /api/admin/grievances/:id` (mounting `grievanceController.updateStatus` + internal notes).
   - Add `PUT /api/admin/media/:id` (creator gallery moderation takedown on `CreatorMedia`).
   - Add Admin Staff & RBAC endpoints (`GET /api/admin/staff`, `POST /api/admin/staff`, `PUT /api/admin/staff/:id`) using `User` (`ADMIN`), `AdminRole`, and `AdminPermission`.
3. **Wire All 11 Admin Screens to `adminApi` (`src/services/api.ts`, `src/components/admin/*`):**
   - Extend `adminApi` with `getModeration`, `moderateReview`, `moderateMedia`, `refundBooking`, `updateGrievanceStatus`, and `staff` endpoints.
   - Replace `INITIAL_*` + `localStorage` reads/writes in `AdminOverview` (fix `dateRange` filtering & real chart data), `AdminUsers`, `AdminInfluencers`, `AdminBookings`, `AdminPayments`, `AdminCommission` (align `commissionRatePercent`/`gstRatePercent` field names), `AdminGrievances`, `AdminModeration`, `AdminAnnouncements`, `AdminReports`, and `AdminAuditRoles` (persist staff list to backend).

### Module 7 Prompt
> **Prompt:**  
> Implement **Module 7 (Admin Console & RBAC)** from `PLATFORM_IMPLEMENTATION_ROADMAP.md`:  
> 1. Replace the `loginAdmin` mock in `src/context/AppContext.tsx` and `AdminLoginPage.tsx` with real `authApi.login()` verifying `ADMIN` role and storing `bms_access_token`.  
> 2. In `backend/src/routes/admin.routes.ts`, `admin.controller.ts`, and `admin.service.ts`, add Zod validation and implement missing endpoints for booking refunds, grievance status updates, creator media takedowns, and admin staff/RBAC CRUD.  
> 3. Extend `adminApi` in `src/services/api.ts` and wire all 11 components in `src/components/admin/*` (including `AdminOverview` date filters/charts, `AdminCommission` schema alignment, and `AdminAuditRoles` staff persistence) to `/api/admin/*`, removing `mockData.ts` / `localStorage` dependencies.  
> Verify with `npx tsc --noEmit` in both root and `backend/`.
