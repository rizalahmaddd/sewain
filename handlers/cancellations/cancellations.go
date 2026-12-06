package cancellations

import (
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/handlers/bookings"
	"app/models"
)

type Cancellation struct {
	Reason *string `json:"reason"`
}

func (f *Cancellation) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Reason, rule.Max(500)))
}

func Store(r *web.Request) *web.Response {
	booking, err := bookings.Find(r)
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[Cancellation]()
	if err != nil {
		return web.Fail(err)
	}

	shop, err := models.CurrentShop(r)
	if err != nil {
		return web.Fail(err)
	}

	if err := actions.Cancel(r, shop, &booking, form.Reason, nil, nil); err != nil {
		return web.Fail(err)
	}

	return bookings.Respond(r, booking)
}
