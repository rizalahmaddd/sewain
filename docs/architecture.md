# Architecture

## Stack

- **Backend:** Go on [Laravel for Go](https://laravel.com/go/docs), one binary serving the store, the admin panel, and a JSON API.
- **Database:** PostgreSQL or MariaDB/MySQL, also used for sessions, cache, and the job queue. App queries stick to SQL both understand; the test suite runs on either.
- **Frontend:** Inertia 3 + React 19 + TypeScript + Tailwind CSS 4, built with Vite+.

Pages are rendered through Inertia, then each page loads its data from the JSON API under `/api`. The admin panel authenticates API calls with a bearer token issued at login (`POST /api/admin/tokens`).

## Booking lifecycle

```
                 upload proof            admin verifies          pickup          return
pending_payment ──────────────▶ waiting_verification ──────▶ confirmed ──────▶ ongoing ──────▶ completed
      │                                │   ▲   │
      │ payment window passes          │   └───┘ admin rejects proof (back to pending_payment)
      ▼                                │
   expired                             └──────▶ cancelled  (customer before verification, admin any time before completion)
```

- A new online booking starts as `pending_payment` with `expires_at` set to now plus the shop's payment window. Until then it blocks the unit's dates.
- An expired hold stops blocking right away, even before the scheduler marks it `expired` (`models.BlockingBookings`). The scheduled task `expire-booking-holds` runs every minute to update the status.
- Walk-in bookings created from the admin calendar use source `manual`. Marked as paid, they start as `confirmed`; otherwise they get the same payment hold.
- Admins can also block dates for a unit (`blocks`), for example during service.
- Every status change writes a `booking_events` row, shown as the booking's timeline and in the activity log.
- Customers and admins receive queued email notifications on the main transitions (`actions/notify.go`).

Availability checks and status changes run inside database transactions with row locks, so two customers cannot book the same dates.

## Roles

- **staff:** dashboard, calendar, bookings, customers, expenses (create only).
- **owner:** everything staff can do, plus units, settings, reports, finance, activity log, editing expenses, and users (`middleware.OwnerOnly`).

## Project layout

| Path | Contents |
|---|---|
| `bootstrap/app.go` | App options: routes, middleware, SEO defaults, drivers, migrations, seeders, schedule |
| `routes/web.go` | Inertia page routes |
| `routes/api.go` | JSON API routes, rate limits, upload limits, owner-only group |
| `handlers/` | One package per resource or sub-resource (`bookings`, `paymentproofs`, `verifications`, `pickups`, `returns`, ...) |
| `actions/` | Booking rules: availability, holds, expiry, notifications |
| `models/` | Shop, Unit, Booking, Block, Customer, Expense, User, API token |
| `notifications/` | Email notifications for admins and customers |
| `commands/` | Console commands and the schedule |
| `database/` | Migrations, factories, and the demo seeder |
| `resources/js/pages/` | Store, booking, and admin pages |
| `resources/views/` | Root HTML and email templates |
| `tests/feature/` | Feature tests |

## Public API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/shop` | Shop profile and fleet |
| `GET` | `/api/availability` | Free units for a date range |
| `GET` | `/api/units/{unit}/calendar` | 90-day calendar of one unit |
| `POST` | `/api/bookings` | Create a booking (multipart, with ID photo), 20 per hour per IP |
| `GET` | `/api/bookings/{code}` | Booking status |
| `POST` | `/api/bookings/{code}/payment-proof` | Upload payment proof, 20 per hour per IP |
| `POST` | `/api/bookings/{code}/cancellation` | Cancel by the customer |
| `POST` | `/api/booking-lookups` | Find a booking by code and phone, 10 per minute per IP |

Admin endpoints live under `/api/admin`; see `routes/api.go`.
