# Smart-Q

Smart-Q is a MERN digital queue and appointment management application. The existing React/Vite client and Express/Mongoose server remain in `client` and `server`.

## Features

- Customer registration and sign-in with hashed passwords and expiring JWT sessions.
- Four server-enforced roles: Super Admin, Organization Admin, Branch Admin, and Customer.
- Organization applications, Super Admin approval/rejection, and application resubmission.
- Branch creation, activation, and assignment of existing customer accounts as branch admins.
- Digital queues with sequential ticket numbers, duplicate-active-ticket protection, live waiting counts, call-next operations, and ticket completion/cancellation.
- Branch appointments in 15-minute slots, with database-enforced conflict detection and status updates.
- Persisted in-app notifications, refreshed automatically while the dashboard is open.
- Responsive role-aware dashboard and profile pages.

## Requirements and local setup

- Node.js 18 or newer.
- MongoDB (local or hosted).

In `server`, copy `.env.example` to `.env` and set `MONGO_URI`, a random `JWT_SECRET` of at least 32 characters, and the Super Admin name, email, and password. Keep `.env` private.

```powershell
cd server
copy .env.example .env
npm ci
npm run seed:admin
npm run dev
```

In a second terminal:

```powershell
cd client
npm ci
npm run dev
```

The client uses the Vite `/api` proxy to reach `http://localhost:5000`. To use another API host, set `VITE_API_URL` in the client environment (include the `/api` suffix).

## First-use workflow

1. Sign in with the Super Admin account configured in the server environment.
2. Register a customer account and submit an organization application.
3. Approve the application as Super Admin.
4. Sign in as the organization owner to create branches and queues, then assign branch admins using existing customer account emails.
5. Customers can find approved branches, join open queues, and book appointments. Branch admins can call the next ticket and update appointments.

Public registration always creates a Customer account. Elevated roles are granted only through the Super Admin bootstrap, organization application/review, or branch assignment workflows.

## API overview

All endpoints are under `/api`. Authentication endpoints are `/auth/register`, `/auth/login`, and `/auth/me`. Authenticated domain endpoints are under `/workspace`; `GET /workspace/overview` returns data scoped to the signed-in role. Organization, branch, queue, ticket, appointment, and notification mutations enforce ownership and role checks on the server.

Notifications are in-app and the dashboard polls for updates every 30 seconds; email/SMS delivery and external real-time push are not configured.
