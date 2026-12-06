package paymentproofs

import (
	"go.laravel.com/storage"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/handlers/bookings"
	"app/models"
)

type NewProof struct {
	Proof      *web.Upload `json:"proof"`
	SenderName string      `json:"sender_name"`
	SenderBank string      `json:"sender_bank"`
}

func (f *NewProof) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Proof, rule.Required, rule.Mimes("jpg", "jpeg", "png", "webp", "pdf"), rule.Max(5120)),
		rule.Field(&f.SenderName, rule.Required, rule.Max(100)),
		rule.Field(&f.SenderBank, rule.Required, rule.Max(50)),
	)
}

func Store(r *web.Request) *web.Response {
	booking, err := bookings.Find(r)
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[NewProof]()
	if err != nil {
		return web.Fail(err)
	}

	shop, err := models.CurrentShop(r)
	if err != nil {
		return web.Fail(err)
	}

	path, err := form.Proof.Store(r, storage.Use("local"), "payment-proofs")
	if err != nil {
		return web.Fail(err)
	}

	proof := actions.Proof{Path: path, SenderName: form.SenderName, SenderBank: form.SenderBank}
	if err := actions.UploadProof(r, shop, &booking, proof); err != nil {
		_ = storage.Use("local").Delete(r, path)

		return web.Fail(err)
	}

	return bookings.Respond(r, booking)
}
