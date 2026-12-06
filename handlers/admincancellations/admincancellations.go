package admincancellations

import (
	"go.laravel.com/numeric"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/handlers/adminbookings"
	"app/handlers/bookings"
	"app/models"
)

type Cancellation struct {
	Reason       string           `json:"reason"`
	RefundAmount *numeric.Decimal `json:"refund_amount"`
}

func (f *Cancellation) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Reason, rule.Required, rule.Max(500)),
		rule.Field(&f.RefundAmount, rule.Min(0)),
	)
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

	if form.RefundAmount != nil && form.RefundAmount.Cmp(booking.TotalPrice) > 0 {
		return web.Invalid("refund_amount", "Refund tidak boleh melebihi total booking.")
	}

	shop, err := models.CurrentShop(r)
	if err != nil {
		return web.Fail(err)
	}

	if err := actions.Cancel(r, shop, &booking, &form.Reason, form.RefundAmount, r.User[models.User]()); err != nil {
		return web.Fail(err)
	}

	return adminbookings.Respond(r, booking)
}
