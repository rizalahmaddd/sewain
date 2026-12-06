# Getting started

How to run sewain on your own machine.

## Requirements

- Go 1.27+
- Node.js 22.18+ and npm
- PostgreSQL, or MariaDB / MySQL

## Setup

```sh
cp .env.example .env
go run . key:generate

npm install
go run . migrate --force   # also creates the database if it is missing
go run . db:seed
npm run dev
```

`npm run dev` starts three processes together: the Go server (reloaded by Air on every change), a queue worker for email notifications, and the Vite dev server. Open the store at http://localhost:8000 and the admin panel at http://localhost:8000/admin.

If you have the `laravel` CLI installed, `laravel migrate` and the like work in place of `go run . migrate`.

## Demo data

`go run . db:seed` fills the database with a demo shop called "Jogja Trans Rental": eleven units, eighteen customers, expenses, and months of bookings in every status. It also creates three admin accounts, all with the password `password`:

| Email | Role |
|---|---|
| `owner@sewain.solusikoding.com` | owner |
| `rina@sewain.solusikoding.com` | staff |
| `dimas@sewain.solusikoding.com` | staff |

To start over, run `go run . migrate:fresh` and seed again.

## Configuration

The app reads `.env`. Most variables come from the Laravel for Go starter kit; these are the ones that matter for sewain:

| Variable | Default | Purpose |
|---|---|---|
| `APP_NAME` | `Laravel` | Sender name of emails and the fallback app name |
| `APP_KEY` | empty | Encrypts sessions and cookies; set with `key:generate` |
| `APP_ENV` / `APP_DEBUG` | `local` / `true` | Use `production` / `false` on a live server |
| `APP_URL` | `http://localhost:8000` | Base of links in emails, such as the booking status page |
| `DATABASE_URL` | `postgres://postgres@127.0.0.1/laravel` | Database connection string. The scheme picks the driver: `postgres://`, `mariadb://` (MariaDB), or `mysql://` (MySQL) |
| `SESSION_DRIVER`, `CACHE_STORE`, `QUEUE_CONNECTION` | `database` | Everything runs on the main database by default, no Redis needed |
| `MAIL_MAILER` | `log` | `log` writes emails to the log; use `resend` or `ses` to send them |
| `MAIL_FROM_ADDRESS` / `MAIL_FROM_NAME` | `hello@example.com` / `APP_NAME` | Sender of notifications |
| `RESEND_API_KEY` | empty | Needed when `MAIL_MAILER=resend` |
| `SERVER_HOST` / `SERVER_PORT` | `127.0.0.1` / `8000` | Listen address |

Shop details (name, WhatsApp number, address, opening hours, payment window, bank accounts, terms) are not in `.env`. They live in the database and are edited from **Admin → Pengaturan**.

## Uploads

Files are stored under `storage/app`:

- `storage/app/private`: ID card photos, payment proofs, and expense receipts. Only admins can view them through the app.
- `storage/app/public`: unit photos and the shop logo, served from `/storage`.

## Tests

Feature tests run against a real database and refresh it for every test. Point `DATABASE_URL` at a database you can wipe, then:

```sh
go test ./...
DATABASE_URL=mariadb://user:password@127.0.0.1/sewain go test ./...   # same suite on MariaDB
go vet ./...
npm run types:check
npm run check
```
