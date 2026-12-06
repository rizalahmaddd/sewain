package settings

import (
	"encoding/json"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/storage"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/handlers/bookings"
	"app/models"
)

type ShopForm struct {
	Name                 string      `json:"name"`
	Tagline              string      `json:"tagline"`
	Description          string      `json:"description"`
	Whatsapp             string      `json:"whatsapp"`
	Email                string      `json:"email"`
	Address              string      `json:"address"`
	MapsURL              string      `json:"maps_url"`
	OpenTime             string      `json:"open_time"`
	CloseTime            string      `json:"close_time"`
	PaymentWindowMinutes int         `json:"payment_window_minutes"`
	Terms                string      `json:"terms"`
	PickupInstructions   string      `json:"pickup_instructions"`
	BankAccounts         string      `json:"bank_accounts"`
	Logo                 *web.Upload `json:"logo"`
}

func (f *ShopForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(100)),
		rule.Field(&f.Tagline, rule.Max(150)),
		rule.Field(&f.Description, rule.Max(2000)),
		rule.Field(&f.Whatsapp, rule.Required, rule.Regex(`^62[0-9]{8,13}$`)),
		rule.Field(&f.Email, rule.Required, rule.Email),
		rule.Field(&f.Address, rule.Required, rule.Max(255)),
		rule.Field(&f.MapsURL, rule.URL, rule.Max(500)),
		rule.Field(&f.OpenTime, rule.Required, rule.Regex(bookings.TimePattern)),
		rule.Field(&f.CloseTime, rule.Required, rule.Regex(bookings.TimePattern)),
		rule.Field(&f.PaymentWindowMinutes, rule.Required, rule.Min(15), rule.Max(1440)),
		rule.Field(&f.Terms, rule.Max(5000)),
		rule.Field(&f.PickupInstructions, rule.Max(2000)),
		rule.Field(&f.BankAccounts, rule.Required),
		rule.Field(&f.Logo, rule.Image, rule.Max(2048)),
	)
}

func Show(r *web.Request) *web.Response {
	shop, err := models.CurrentShop(r)
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"shop": shop})
}

func Update(r *web.Request) *web.Response {
	form, err := r.Validate[ShopForm]()
	if err != nil {
		return web.Fail(err)
	}
	if form.CloseTime <= form.OpenTime {
		return web.Invalid("close_time", "Jam tutup harus setelah jam buka.")
	}

	var accounts []models.BankAccount
	if err := json.Unmarshal([]byte(form.BankAccounts), &accounts); err != nil || len(accounts) == 0 {
		return web.Invalid("bank_accounts", "Isi minimal satu rekening bank.")
	}
	for _, a := range accounts {
		if a.Bank == "" || a.AccountNumber == "" || a.AccountName == "" {
			return web.Invalid("bank_accounts", "Lengkapi nama bank, nomor rekening, dan nama pemilik untuk setiap rekening.")
		}
	}

	shop, err := models.CurrentShop(r)
	if err != nil {
		return web.Fail(err)
	}

	values := db.Values{
		"name": form.Name, "tagline": form.Tagline, "description": form.Description,
		"whatsapp": form.Whatsapp, "email": form.Email, "address": form.Address, "maps_url": form.MapsURL,
		"open_time": form.OpenTime, "close_time": form.CloseTime, "payment_window_minutes": form.PaymentWindowMinutes,
		"terms": form.Terms, "pickup_instructions": form.PickupInstructions,
		"bank_accounts": db.JSON[[]models.BankAccount]{V: accounts},
	}
	oldLogo := shop.LogoPath
	if form.Logo != nil {
		path, err := form.Logo.Store(r, storage.Use("public"), "logos")
		if err != nil {
			return web.Fail(err)
		}
		values["logo_path"] = path
	}

	if err := model.Update(r, &shop, values); err != nil {
		return web.Fail(err)
	}
	if form.Logo != nil && oldLogo != nil {
		_ = storage.Use("public").Delete(r, *oldLogo)
	}

	return Show(r)
}
