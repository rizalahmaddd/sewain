package returns

import (
	"go.laravel.com/web"

	"app/actions"
	"app/handlers/adminbookings"
	"app/handlers/bookings"
	"app/models"
)

func Store(r *web.Request) *web.Response {
	booking, err := bookings.Find(r)
	if err != nil {
		return web.Fail(err)
	}

	if err := actions.Return(r, &booking, r.User[models.User]()); err != nil {
		return web.Fail(err)
	}

	return adminbookings.Respond(r, booking)
}
