# Customizing

sewain ships with the branding of its demo shop, "Jogja Trans Rental". This page lists what to change to run it under your own name.

## Shop details (no code)

Sign in as the owner and open **Admin → Pengaturan** to set the shop name, tagline, description, logo, WhatsApp number, email, address, Google Maps link, opening hours, payment window, bank accounts, rental terms, and pickup instructions. The store reads these from the database, so changes show up right away.

## Branding in code

A few things are compiled into the app or served as static files:

| What | Where |
|---|---|
| Page title suffix, meta description, Open Graph site name and image, theme color | `head.Config` in `bootstrap/app.go` |
| Home page title | `route.Get("/", ...)` in `routes/web.go` |
| Favicon, Apple touch icon, PWA icons, social preview image, email logo | `public/favicon.*`, `public/apple-touch-icon.png`, `public/brand/` |
| Web app manifest (name, colors) | `public/site.webmanifest` |
| Store and admin copy (Bahasa Indonesia) | `resources/js/pages/` |
| Email templates | `resources/views/` |
| Validation messages | `lang/validation.go` |

Rebuild the frontend and the binary after changing any of these.

## Going live

There is no setup wizard yet. The shop row and the first owner account come from the demo seeder, so a fresh install goes like this:

1. Run `migrate` and `db:seed` once.
2. Remove the demo activity, keeping the shop, units, and users:

   ```sql
   TRUNCATE booking_events, bookings, blocks, expenses, customer_blacklists RESTART IDENTITY;
   ```

3. Sign in as `owner@sewain.solusikoding.com` / `password`, then in **Akun** change the owner's name, email, and password.
4. In **Pengguna**, delete or edit the two demo staff accounts.
5. In **Unit**, replace the demo fleet with your own.
6. In **Pengaturan**, fill in your shop details and bank accounts.

Do step 3 before the site is reachable from the internet, since the demo password is public.
