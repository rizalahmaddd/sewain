package bookings

import (
	"net/http"

	"go.laravel.com/model"
	"go.laravel.com/storage"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type NewBooking struct {
	actions.Period
	UnitID        int64       `json:"unit_id"`
	PickupTime    string      `json:"pickup_time"`
	ReturnTime    string      `json:"return_time"`
	CustomerName  string      `json:"customer_name"`
	CustomerPhone string      `json:"customer_phone"`
	CustomerEmail *string     `json:"customer_email"`
	IDNumber      string      `json:"id_number"`
	IdentityPhoto *web.Upload `json:"identity_photo"`
	Notes         *string     `json:"notes"`
	AgreeTerms    bool        `json:"agree_terms"`
}

const (
	TimePattern  = `^([01][0-9]|2[0-3]):[0-5][0-9]$`
	PhonePattern = `^(\+62|62|0)8[0-9]{7,12}$`
)

func (f *NewBooking) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.UnitID, rule.Required),
		rule.Field(&f.StartOn, rule.Required),
		rule.Field(&f.EndOn, rule.Required),
		rule.Field(&f.PickupTime, rule.Required, rule.Regex(TimePattern)),
		rule.Field(&f.ReturnTime, rule.Required, rule.Regex(TimePattern)),
		rule.Field(&f.CustomerName, rule.Required, rule.Max(100)),
		rule.Field(&f.CustomerPhone, rule.Required, rule.Regex(PhonePattern)),
		rule.Field(&f.CustomerEmail, rule.Email, rule.Max(255)),
		rule.Field(&f.IDNumber, rule.Required, rule.Digits(16)),
		rule.Field(&f.IdentityPhoto, rule.Required, rule.Image, rule.Max(4096)),
		rule.Field(&f.Notes, rule.Max(500)),
		rule.Field(&f.AgreeTerms, rule.Accepted),
	)
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[NewBooking]()
	if err != nil {
		return web.Fail(err)
	}

	shop, err := models.CurrentShop(r)
	if err != nil {
		return web.Fail(err)
	}
	invalid := append(actions.CheckPeriod(r, form.StartOn, form.EndOn), actions.CheckHours(shop, form.PickupTime, form.ReturnTime)...)
	if len(invalid) > 0 {
		return web.InvalidErrors(invalid)
	}
	if barred, err := models.FindBlacklist(r, form.CustomerPhone, &form.IDNumber); err != nil {
		return web.Fail(err)
	} else if barred != nil {
		return web.Invalid("customer_phone", "Data ini tidak bisa dipakai untuk booking online. Silakan hubungi kami lewat WhatsApp.")
	}
	if exists, err := model.Query[models.Unit]().WhereEq("id", form.UnitID).WhereEq("is_active", true).Exists(r); err != nil {
		return web.Fail(err)
	} else if !exists {
		return web.Invalid("unit_id", "Unit tidak tersedia.")
	}

	photoPath, err := form.IdentityPhoto.Store(r, storage.Use("local"), "identities")
	if err != nil {
		return web.Fail(err)
	}

	booking, err := actions.Reserve(r, shop, actions.Reservation{
		UnitID:            form.UnitID,
		StartOn:           form.StartOn,
		EndOn:             form.EndOn,
		PickupTime:        form.PickupTime,
		ReturnTime:        form.ReturnTime,
		CustomerName:      form.CustomerName,
		CustomerPhone:     form.CustomerPhone,
		CustomerEmail:     form.CustomerEmail,
		IDNumber:          &form.IDNumber,
		IdentityPhotoPath: &photoPath,
		Notes:             form.Notes,
		Source:            models.Online,
	})
	if err != nil {
		_ = storage.Use("local").Delete(r, photoPath)

		return web.Fail(err)
	}

	return Respond(r, booking).WithStatus(http.StatusCreated)
}

func Show(r *web.Request) *web.Response {
	booking, err := Find(r)
	if err != nil {
		return web.Fail(err)
	}

	return Respond(r, booking)
}

func Find(r *web.Request) (models.Booking, error) {
	booking, err := model.FromRoute[models.Booking](r, "booking")
	if err != nil {
		return booking, err
	}

	return booking, actions.ExpireStaleHold(r, &booking)
}

func Respond(r *web.Request, booking models.Booking) *web.Response {
	if err := actions.LoadDetails(r, &booking); err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"booking": booking})
}
