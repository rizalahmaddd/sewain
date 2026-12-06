# Deployment

How to run sewain on a server.

## Build

The app compiles to one binary with its migrations, seeders, and views built in. Build the frontend first, then the binary:

```sh
npm ci && npm run build
GOOS=linux GOARCH=amd64 go build -o sewain .
```

Copy these to the server, side by side:

```
sewain     # the binary
public/          # includes public/build from npm run build
storage/         # uploads and logs; must be writable
.env
```

Start the binary from that directory, or set `APP_BASE_PATH` to it.

## Environment

Start from `.env.example` and set at least:

```ini
APP_ENV=production
APP_DEBUG=false
APP_URL=https://rental.example.com
APP_KEY=           # ./sewain key:generate --show
DATABASE_URL=postgres://user:password@127.0.0.1/sewain
# or MariaDB: mariadb://user:password@127.0.0.1/sewain
# or MySQL:   mysql://user:password@127.0.0.1/sewain

MAIL_MAILER=resend
RESEND_API_KEY=re_...
MAIL_FROM_ADDRESS=booking@example.com
MAIL_FROM_NAME="Your Rental"
```

Never run with `APP_DEBUG=true` in production: error pages would show stack traces to visitors.

## Migrate

Run migrations on every deploy, before the new binary starts serving:

```sh
./sewain migrate --force
```

For the first deploy, read [Customizing](./customizing.md#going-live) to create your shop and owner account.

## Processes

Three things must keep running:

1. **The server**: `./sewain` (listens on `SERVER_HOST:SERVER_PORT`, default `127.0.0.1:8000`).
2. **A queue worker**: `./sewain queue:work`, which sends the email notifications.
3. **The scheduler**: one cron entry. It expires unpaid booking holds every minute, so dates free up on time.

```cron
* * * * * cd /srv/sewain && ./sewain schedule:run >> /dev/null 2>&1
```

Example systemd unit for the server (copy it for the worker with `ExecStart=/srv/sewain/sewain queue:work`):

```ini
[Unit]
Description=sewain
After=network.target

[Service]
WorkingDirectory=/srv/sewain
ExecStart=/srv/sewain/sewain
Restart=always
User=sewa

[Install]
WantedBy=multi-user.target
```

To deploy a new version: replace the binary and `public/build`, run `migrate --force`, restart the server, and run `./sewain queue:restart` so workers pick up the new code.

## Public demo

To run a public demo, set `DEMO_RESET=true`. The scheduler then runs `./sewain demo:reset` every hour, which deletes all uploads, rebuilds the database with `migrate:fresh --seed`, and restores the demo shop. The store shows a banner telling visitors not to upload real documents, and the login page shows the demo credentials. Never set it on a real shop: the command refuses to run without it for that reason.

## Reverse proxy

Put the app behind something that terminates HTTPS, such as Caddy, nginx, or a Cloudflare Tunnel. The app trusts `X-Forwarded-*` headers only from loopback (`127.0.0.1` and `::1`). If your proxy runs on another host, add its address to `m.Proxies` in `bootstrap/app.go`, otherwise rate limits see the proxy's IP for every visitor and generated URLs start with `http://`.

Caddy example:

```
rental.example.com {
    reverse_proxy 127.0.0.1:8000
}
```

Uploads go up to 7 MB (payment proofs), so allow at least that request size on the proxy.

## Backups

Back up both:

- the database (`pg_dump` for PostgreSQL, `mariadb-dump` / `mysqldump` for MariaDB and MySQL), and
- `storage/app`, which holds ID card photos, payment proofs, receipts, unit photos, and the logo.

Both contain personal data. Encrypt backups and keep them off the server.
