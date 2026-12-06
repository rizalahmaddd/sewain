package bookinglookups

import (
	"net/http"
	"strings"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
)

type Lookup struct {
	Code  string `json:"code" transform:"uppercase"`
	Phone string `json:"phone"`
}

func (f *Lookup) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Code, rule.Required, rule.Max(16)),
		rule.Field(&f.Phone, rule.Required, rule.Max(20)),
	)
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[Lookup]()
	if err != nil {
		return web.Fail(err)
	}

	code := strings.TrimSpace(form.Code)
	if !strings.HasPrefix(code, "BK-") {
		code = "BK-" + code
	}

	booking, err := model.Query[models.Booking]().WhereEq("code", code).First(r)
	if db.IsNotFound(err) || (err == nil && models.NormalizePhone(booking.CustomerPhone) != models.NormalizePhone(form.Phone)) {
		return web.Abortf(http.StatusNotFound, "Booking tidak ditemukan. Periksa lagi kode booking dan nomor HP kamu.")
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"booking": map[string]string{"code": booking.Code}})
}
