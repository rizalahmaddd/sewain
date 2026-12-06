package routes

import (
	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/middleware"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/account"
	"app/handlers/accountpasswords"
	"app/handlers/activities"
	"app/handlers/adminbookings"
	"app/handlers/admincancellations"
	"app/handlers/admintokens"
	"app/handlers/availability"
	"app/handlers/blocks"
	"app/handlers/bookingcounts"
	"app/handlers/bookinglookups"
	"app/handlers/bookings"
	"app/handlers/calendar"
	"app/handlers/cancellations"
	"app/handlers/customerblacklists"
	"app/handlers/customers"
	"app/handlers/dashboard"
	"app/handlers/expenses"
	"app/handlers/finance"
	"app/handlers/financeexports"
	"app/handlers/passwordlinks"
	"app/handlers/passwordresets"
	"app/handlers/paymentproofs"
	"app/handlers/pickups"
	"app/handlers/reportexports"
	"app/handlers/reports"
	"app/handlers/returns"
	"app/handlers/settings"
	"app/handlers/store"
	"app/handlers/unitcalendars"
	"app/handlers/units"
	"app/handlers/users"
	"app/handlers/verifications"
	appmiddleware "app/middleware"
)

func API(route *routing.Router, cfg *config.Config) {
	route.Get("/version", version)

	route.Get("/shop", store.Show)
	route.Get("/availability", availability.Index)
	route.Get("/units/{unit}/calendar", unitcalendars.Show)
	route.Post("/bookings", bookings.Store).
		Limits(web.Limits{Uploads: 6 << 20}).
		Middleware(middleware.ThrottlePerHour(20).WithBucket("bookings"))
	route.Get("/bookings/{booking}", bookings.Show)
	route.Post("/bookings/{booking}/payment-proof", paymentproofs.Store).
		Limits(web.Limits{Uploads: 7 << 20}).
		Middleware(middleware.ThrottlePerHour(20).WithBucket("proofs"))
	route.Post("/bookings/{booking}/cancellation", cancellations.Store)
	route.Post("/booking-lookups", bookinglookups.Store).Middleware(middleware.ThrottlePerMinute(10).WithBucket("lookups"))

	route.Post("/admin/tokens", admintokens.Store).Middleware(middleware.ThrottlePerMinute(10).WithBucket("login"))
	route.Post("/admin/password/forgot", passwordlinks.Store).Middleware(middleware.ThrottlePerMinute(5).WithBucket("password"))
	route.Post("/admin/password/reset", passwordresets.Store).Middleware(middleware.ThrottlePerMinute(5).WithBucket("password"))

	route.Prefix("/admin").Middleware(auth.Via(admintokens.User)).Group(func(admin *routing.Router) {
		admin.Delete("/tokens", admintokens.Destroy)
		admin.Get("/me", account.Show)
		admin.Put("/account", account.Update)
		admin.Put("/account/password", accountpasswords.Update)

		admin.Get("/dashboard", dashboard.Show)
		admin.Get("/calendar", calendar.Show)

		admin.Get("/bookings", adminbookings.Index)
		admin.Get("/bookings/counts", bookingcounts.Index)
		admin.Post("/bookings", adminbookings.Store).Limits(web.Limits{Uploads: 6 << 20})
		admin.Get("/bookings/{booking}", adminbookings.Show)
		admin.Patch("/bookings/{booking}", adminbookings.Update)
		admin.Post("/bookings/{booking}/verification", verifications.Store)
		admin.Delete("/bookings/{booking}/verification", verifications.Destroy)
		admin.Post("/bookings/{booking}/pickup", pickups.Store)
		admin.Post("/bookings/{booking}/return", returns.Store)
		admin.Post("/bookings/{booking}/cancellation", admincancellations.Store)

		admin.Post("/blocks", blocks.Store)
		admin.Delete("/blocks/{block}", blocks.Destroy)

		admin.Get("/units", units.Index)

		admin.Get("/expenses", expenses.Index)
		admin.Post("/expenses", expenses.Store).Limits(web.Limits{Uploads: 6 << 20})

		admin.Get("/customers", customers.Index)
		admin.Get("/customers/{phone}", customers.Show)
		admin.Post("/customers/{phone}/blacklist", customerblacklists.Store)
		admin.Delete("/customers/{phone}/blacklist", customerblacklists.Destroy)

		admin.Middleware(appmiddleware.OwnerOnly{}).Group(func(owner *routing.Router) {
			owner.Post("/units", units.Store).Limits(web.Limits{Uploads: 6 << 20})
			owner.Post("/units/{unit}", units.Update).Limits(web.Limits{Uploads: 6 << 20})
			owner.Delete("/units/{unit}", units.Destroy)

			owner.Get("/settings", settings.Show)
			owner.Post("/settings", settings.Update).Limits(web.Limits{Uploads: 3 << 20})

			owner.Get("/reports", reports.Show)
			owner.Get("/reports/export", reportexports.Show)
			owner.Get("/activities", activities.Index)
			owner.Get("/finance", finance.Show)
			owner.Get("/finance/export", financeexports.Show)
			owner.Post("/expenses/{expense}", expenses.Update).Limits(web.Limits{Uploads: 6 << 20})
			owner.Delete("/expenses/{expense}", expenses.Destroy)

			owner.Get("/users", users.Index)
			owner.Post("/users", users.Store)
			owner.Put("/users/{user}", users.Update)
			owner.Delete("/users/{user}", users.Destroy)
		})
	})
}

func version(*web.Request) *web.Response {
	return web.JSON(map[string]string{"laravel": laravel.Version})
}
