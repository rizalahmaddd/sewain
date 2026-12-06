package routes

import (
	"net/http"

	"go.laravel.com/config"
	"go.laravel.com/head"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/pages"
)

func Web(route *routing.Router, cfg *config.Config) {
	private := head.Head{Robots: "noindex, nofollow"}
	titled := func(title string) head.Head { return head.Head{Title: title, Robots: "noindex, nofollow"} }

	route.Get("/", pages.Page("Store/Home")).Name("home").
		WithHead(head.Head{Title: "Sewa Mobil & Motor di Jogja, Booking Online 24 Jam", TitleTemplate: "%s | Jogja Trans Rental"})
	route.Get("/cek-booking", pages.Page("Booking/Lookup")).WithHead(head.Head{Title: "Cek Status Booking"})
	route.Get("/booking/{booking}", pages.Booking("Booking/Show")).Name("bookings.show").WithHead(titled("Detail Booking"))
	route.Get("/booking/{booking}/print", pages.Booking("Booking/Print")).WithHead(titled("Bukti Booking"))

	route.Get("/admin/login", pages.Page("Admin/Login")).Name("login").WithHead(titled("Masuk Admin"))
	route.Get("/admin/forgot-password", pages.Page("Admin/ForgotPassword")).WithHead(titled("Lupa Password"))
	route.Get("/admin/reset-password/{token}", pages.ResetPassword).Name("password.reset").WithHead(titled("Atur Ulang Password"))

	admin := route.Prefix("/admin").WithHead(private)
	admin.Get("", pages.Page("Admin/Dashboard")).Name("dashboard").WithHead(head.Head{Title: "Dashboard"})
	admin.Get("/calendar", pages.Page("Admin/Calendar")).WithHead(head.Head{Title: "Kalender"})
	admin.Get("/bookings", pages.Page("Admin/Bookings/Index")).WithHead(head.Head{Title: "Booking"})
	admin.Get("/bookings/{code}", pages.Page("Admin/Bookings/Show", "code")).WithHead(head.Head{Title: "Detail Booking"})
	admin.Get("/units", pages.Page("Admin/Units")).WithHead(head.Head{Title: "Unit"})
	admin.Get("/customers", pages.Page("Admin/Customers/Index")).WithHead(head.Head{Title: "Pelanggan"})
	admin.Get("/customers/{phone}", pages.Page("Admin/Customers/Show", "phone")).WithHead(head.Head{Title: "Detail Pelanggan"})
	admin.Get("/reports", pages.Page("Admin/Reports")).WithHead(head.Head{Title: "Laporan"})
	admin.Get("/finance", pages.Page("Admin/Finance")).WithHead(head.Head{Title: "Laporan Keuangan"})
	admin.Get("/expenses", pages.Page("Admin/Expenses")).WithHead(head.Head{Title: "Pengeluaran"})
	admin.Get("/activities", pages.Page("Admin/Activities")).WithHead(head.Head{Title: "Log Aktivitas"})
	admin.Get("/settings", pages.Page("Admin/Settings")).WithHead(head.Head{Title: "Pengaturan"})
	admin.Get("/users", pages.Page("Admin/Users")).WithHead(head.Head{Title: "Pengguna"})
	admin.Get("/account", pages.Page("Admin/Account")).WithHead(head.Head{Title: "Akun Saya"})

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}
