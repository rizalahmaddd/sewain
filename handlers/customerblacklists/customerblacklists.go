package customerblacklists

import (
	"net/http"
	"strings"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/handlers/customers"
	"app/models"
)

type Barring struct {
	Reason string `json:"reason"`
}

func (f *Barring) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Reason, rule.Required, rule.Max(500)))
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[Barring]()
	if err != nil {
		return web.Fail(err)
	}
	profile, err := customers.Find(r, r.PathValue("phone"))
	if err != nil {
		return web.Fail(err)
	}

	idNumber, err := customers.LatestIDNumber(r, profile.Phone)
	if err != nil {
		return web.Fail(err)
	}
	var by *int64
	if user := models.CurrentUser(r); user != nil {
		by = &user.ID
	}
	now := date.Now(r)
	_, err = db.Table("customer_blacklists").Upsert(r,
		[]db.Values{{
			"phone": profile.Phone, "id_number": idNumber, "reason": strings.TrimSpace(form.Reason),
			"user_id": by, "created_at": now, "updated_at": now,
		}},
		[]string{"phone"},
		[]string{"id_number", "reason", "user_id", "updated_at"},
	)
	if err != nil {
		return web.Fail(err)
	}

	return respond(r, profile.Phone)
}

func Destroy(r *web.Request) *web.Response {
	if user := models.CurrentUser(r); user == nil || !user.IsOwner() {
		return web.Abortf(http.StatusForbidden, "Hanya owner yang bisa mencabut daftar hitam.")
	}
	profile, err := customers.Find(r, r.PathValue("phone"))
	if err != nil {
		return web.Fail(err)
	}
	if _, err := db.Exec(r, "delete from customer_blacklists where phone = ?", profile.Phone); err != nil {
		return web.Fail(err)
	}

	return respond(r, profile.Phone)
}

func respond(r *web.Request, phone string) *web.Response {
	profile, err := customers.Find(r, phone)
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"customer": profile})
}
