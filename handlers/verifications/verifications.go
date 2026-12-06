package verifications

import (
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/handlers/adminbookings"
	"app/handlers/bookings"
	"app/models"
)

type Approval struct {
	PaymentMethod string `json:"payment_method"`
}

func (f *Approval) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.PaymentMethod, rule.In("transfer", "cash")))
}

type Rejection struct {
	Reason string `json:"reason"`
}

func (f *Rejection) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Reason, rule.Required, rule.Max(500)))
}

func Store(r *web.Request) *web.Response {
	booking, err := bookings.Find(r)
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[Approval]()
	if err != nil {
		return web.Fail(err)
	}
	method := form.PaymentMethod
	if method == "" {
		method = "transfer"
	}

	shop, err := models.CurrentShop(r)
	if err != nil {
		return web.Fail(err)
	}

	if err := actions.Verify(r, shop, &booking, method, r.User[models.User]()); err != nil {
		return web.Fail(err)
	}

	return adminbookings.Respond(r, booking)
}

func Destroy(r *web.Request) *web.Response {
	booking, err := bookings.Find(r)
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[Rejection]()
	if err != nil {
		return web.Fail(err)
	}

	shop, err := models.CurrentShop(r)
	if err != nil {
		return web.Fail(err)
	}

	if err := actions.RejectProof(r, shop, &booking, form.Reason, r.User[models.User]()); err != nil {
		return web.Fail(err)
	}

	return adminbookings.Respond(r, booking)
}
