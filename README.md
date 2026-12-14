# AutoSphere — Frontend-only edition

AutoSphere is a React + Vite vehicle servicing demo. This edition runs entirely in the browser:
**no Spring Boot server, no API, and no MySQL database are required.** All application records
(accounts, vehicles, service requests, pickup/drop scheduling, appointments, service records,
documents, invoices and notifications) are persisted in the browser's `localStorage`.

## Run

Requirements: Node.js 20+ and npm.

```bash
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

To create a production build:

```bash
npm run build
npm run preview
```

## Demo accounts

The app seeds ten owner accounts, one administrator and one service account on first launch.
Use these credentials on the login page:

| Role | Email | Password |
|---|---|---|
| Owner 1 | `rohit@gmail.com` | `rohit@123` |
| Owner 2 | `aarav@gmail.com` | `aarav@123` |
| Owner 3 | `priya@gmail.com` | `priya@123` |
| Owner 4 | `ananya@gmail.com` | `ananya@123` |
| Owner 5 | `arjun@gmail.com` | `arjun@123` |
| Owner 6 | `sneha@gmail.com` | `sneha@123` |
| Owner 7 | `vikram@gmail.com` | `vikram@123` |
| Owner 8 | `isha@gmail.com` | `isha@123` |
| Owner 9 | `kabir@gmail.com` | `kabir@123` |
| Owner 10 | `meera@gmail.com` | `meera@123` |
| Admin | `admin@gmail.com` | `admin@123` |
| Service staff | `service@gmail.com` | `service@123` |

The app supports up to ten owner accounts in this demo. Owner registration is available until that
limit is reached. Administrator and service accounts are seeded locally and cannot be created from
the public registration screen.

## Included features

- Owner, administrator and service-staff sign-in and role-specific dashboards.
- Vehicle registration, editing and deletion.
- Service requests with pickup address/date/time and drop address/date/time.
- Admin/service workflow for request status and pickup/drop status.
- Appointments, service history and document uploads/downloads.
- Admin billing/invoice records and in-app notifications.
- Admin dashboard analytics: bar chart (request status), line chart (monthly requests) and
  doughnut chart (vehicle fuel distribution).
- Local persistence across refreshes in the same browser profile.

## Important demo/security limitations

This is a **frontend-only demonstration**, not a secure production full-stack system. Passwords and
all records are stored in browser `localStorage` in readable form. Anyone with access to the browser
profile/devtools can inspect or modify them. There is no server-side authentication, authorization,
backup, multi-device synchronization, or real email/SMS/push delivery. Do not use real customer
information or real passwords. For production, authentication and sensitive data must be handled by
a secure backend.

To reset the demo database, open browser DevTools → Application/Storage → Local Storage and remove
`autosphere_local_db_v1`, `as_user`, and `as_token`, then refresh the page.
