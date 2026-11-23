# BookMyStar – Production Backend Engine (MongoDB Atlas & Compass)

A complete, production-ready backend system built with **Node.js, Express.js, TypeScript, MongoDB (Atlas & Compass), Prisma ORM, JWT (httpOnly cookies), Socket.IO WebRTC signaling, Redis slot locking, and Razorpay**.

Designed to power all four BookMyStar portals:
1. **Public Marketplace** – Creator discovery, search, filtering, and public profile views.
2. **Fan Portal** – Profile management, instant slot booking, checkout, invoices, call rooms, and grievance desk.
3. **Creator Studio** – Profile editing, KYC document submission, call pricing (10/15/30/60 min), availability calendar, earnings, and payout withdrawals.
4. **Admin Console** – Executive dashboard, KYC review, bookings master ledger, escrow transactions, payout disbursement, content moderation, broadcast notices, and immutable audit logs.

---

## 🛠️ Technology Stack

- **Runtime**: Node.js (>= 18.x)
- **Framework**: Express.js with TypeScript
- **Database**: MongoDB (Atlas Cloud Cluster & local MongoDB Compass compatible)
- **ORM**: Prisma ORM configured for MongoDB with native ObjectIds (`_id`)
- **Authentication**: JWT with HTTP-only secure cookies & bcrypt password hashing
- **Real-Time Signaling**: Socket.IO for WebRTC 1-on-1 private video/audio rooms
- **Concurrency & Locking**: Redis (with memory-store fallback) for 10-minute temporary checkout slot locks
- **Payment Processing**: Razorpay Gateway integration with cryptographic HMAC SHA-256 signature verification & webhooks
- **Validation**: Zod schema validation middleware
- **Security**: Helmet security headers, CORS origin whitelisting, rate limiting

---

## 🍃 MongoDB Setup: Atlas & Compass

### Option A: MongoDB Atlas (Cloud Cluster - Recommended)
1. Go to [cloud.mongodb.com](https://cloud.mongodb.com) and create a free M0 cluster.
2. Under **Database Access**, create a user (e.g. `admin`) and set a strong password.
3. Under **Network Access**, add IP `0.0.0.0/0` (Allow from anywhere) or your current IP.
4. Click **Connect** -> **Drivers** -> Copy your connection string:
   ```env
   DATABASE_URL="mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/bookmystar?retryWrites=true&w=majority"
   ```
5. Paste this into `backend/.env`.

### Option B: Local MongoDB Compass
1. Open **MongoDB Compass**.
2. Connect to `mongodb://localhost:27017`.
3. In `backend/.env`, set:
   ```env
   DATABASE_URL="mongodb://localhost:27017/bookmystar"
   ```

---

## 🚀 Setup & Execution Guide

### 1. Install Backend Dependencies
```bash
cd backend
npm install
```

### 2. Push Schema & Sync Indexes with MongoDB
With MongoDB, Prisma syncs collections and unique indexes directly:
```bash
npx prisma db push
```

### 3. Seed Demo Data into MongoDB
Populate the database with the initial Super Admin, verified creators (Gaming & Music), demo fans, and confirmed bookings:
```bash
npm run prisma:seed
```

You can open **MongoDB Compass**, connect to your database, and explore all collections (`User`, `CreatorProfile`, `FanProfile`, `Booking`, `Payment`, `EscrowTransaction`, `AuditLog`, etc.) in real time!

### 4. Start the Backend Development Server
```bash
npm run dev
```
- **API Server**: `http://localhost:5000/api`
- **WebRTC Signaling**: `ws://localhost:5000/calls`
- **Health Check**: `http://localhost:5000/api/health`

### 5. Start the Frontend Application
In a separate terminal at the project root:
```bash
npm run dev
```
- **Frontend URL**: `http://localhost:3000`

---

## 🔑 Default Seed Credentials

| Role | Email | Password |
|---|---|---|
| **Super Admin** | `admin@bookmystar.in` | `Password@123` |
| **Creator (Gaming)** | `vikram.vortex@esportsmail.com` | `Password@123` |
| **Creator (Music)** | `ananya.roy@acoustics.in` | `Password@123` |
| **Fan User** | `aarav.sharma@gmail.com` | `Password@123` |

---

## 📡 REST API Endpoints Overview

### Authentication (`/api/auth`)
- `POST /api/auth/register` – Register Fan or Creator
- `POST /api/auth/login` – Login & receive HTTP-only session cookies
- `POST /api/auth/logout` – Clear session cookies
- `GET  /api/auth/me` – Retrieve current authenticated user profile

### Public Marketplace (`/api/marketplace`)
- `GET /api/marketplace/creators` – List verified creators with filters (category, voice/video, search)
- `GET /api/marketplace/creators/:idOrHandle` – Public creator detailed profile & pricing
- `GET /api/marketplace/categories` – List active marketplace categories

### Creator Studio (`/api/creator`)
- `GET  /api/creator/studio/stats` – Studio overview metrics & upcoming calls
- `PUT  /api/creator/profile` – Update bio, avatar, and social handles
- `PUT  /api/creator/pricing` – Update call rates (video/voice 10/15/30/60 min)
- `PUT  /api/creator/availability` – Update weekly availability schedule
- `POST /api/creator/kyc` – Submit government ID for verification

### Booking Engine (`/api/bookings`)
- `POST /api/bookings/lock-slot` – Lock a 10-minute temporary slot
- `POST /api/bookings/release-slot` – Release held slot
- `GET  /api/bookings/calculate-price` – Breakdown base rate, GST (18%), and commission
- `POST /api/bookings/checkout` – Create booking and initiate payment order
- `GET  /api/bookings/my-bookings` – Retrieve bookings for fan or creator

### Payments & Invoices (`/api/payments`)
- `POST /api/payments/verify` – Cryptographic HMAC SHA-256 signature verification
- `GET  /api/payments/invoice/:bookingRef` – Download/retrieve GST invoice data
- `POST /api/payments/webhook` – Secure Razorpay webhook handler

### Payouts (`/api/payouts`)
- `POST /api/payouts/request` – Creator requests withdrawal to UPI or Bank Account
- `GET  /api/payouts/my-payouts` – Creator payout history

### WebRTC Private Calls (`/api/calls`)
- `GET  /api/calls/token/:bookingRef` – Authorize participant and issue WebRTC token
- `POST /api/calls/end/:roomName` – Record actual call duration and disburse escrow

### Admin Console (`/api/admin`)
- `GET  /api/admin/overview` – GMV, platform commission, escrow custody, and call metrics
- `GET  /api/admin/users` – User directory
- `PUT  /api/admin/users/:id/status` – Suspend or activate user
- `GET  /api/admin/creators` – Creator verification directory
- `POST /api/admin/creators/:id/kyc` – Approve or reject KYC documents
- `GET  /api/admin/bookings` – Bookings master ledger
- `GET  /api/admin/payments` – Payments, escrow status, and payout ledger
- `PUT  /api/admin/payouts/:id` – Approve, process, or reject payout
- `GET  /api/admin/settings` & `PUT /api/admin/settings` – Platform commission rules
- `GET  /api/admin/grievances` – Grievance dispute desk
- `GET  /api/admin/moderation` – Content moderation
- `POST /api/admin/announcements` – Broadcast announcements
- `GET  /api/admin/audit-logs` – Immutable administrative activity logs
