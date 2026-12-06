package pages

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/handlers/bookings"
)

func Page(component string, params ...string) web.Handler {
	return func(r *web.Request) *web.Response {
		props := inertia.Props{}
		for _, name := range params {
			props[name] = r.PathValue(name)
		}

		return inertia.Render(component, props)
	}
}

func Booking(component string) web.Handler {
	return func(r *web.Request) *web.Response {
		booking, err := bookings.Find(r)
		if err != nil {
			return web.Fail(err)
		}

		return inertia.Render(component, inertia.Props{"code": booking.Code})
	}
}

func ResetPassword(r *web.Request) *web.Response {
	return inertia.Render("Admin/ResetPassword", inertia.Props{
		"token": r.PathValue("token"),
		"email": r.URL.Query().Get("email"),
	})
}
