package feature_test

import (
	"net/http"
	"net/url"
	"strconv"
	"testing"

	"go.laravel.com/date"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/webtest"

	"app/actions"
	"app/database/factories"
	"app/handlers/admintokens"
	"app/models"
	"app/tests"
)

type rental struct {
	t      *testing.T
	client *laraveltest.Client
	shop   models.Shop
	unit   models.Unit
}

func newRental(t *testing.T, with ...laraveltest.Option) rental {
	t.Helper()

	client := tests.New(t, append([]laraveltest.Option{laraveltest.FakeDisk("local", "public")}, with...)...)
	shop := client.Create(factories.Shop)
	unit := client.Create(factories.Unit)

	return rental{t: t, client: client, shop: shop, unit: unit}
}

func (r rental) day(offset int) date.Date {
	return actions.Today(r.client.Context()).AddDays(offset)
}

func (r rental) reserve(unit models.Unit, from, to int, edit ...func(*actions.Reservation)) models.Booking {
	r.t.Helper()

	email := "budi@example.com"
	input := actions.Reservation{
		UnitID:        unit.ID,
		StartOn:       r.day(from),
		EndOn:         r.day(to),
		PickupTime:    "09:00",
		ReturnTime:    "17:00",
		CustomerName:  "Budi Santoso",
		CustomerPhone: "081234567890",
		CustomerEmail: &email,
		Source:        models.Online,
	}
	for _, fn := range edit {
		fn(&input)
	}

	booking, err := actions.Reserve(r.client.Context(), r.shop, input)
	if err != nil {
		r.t.Fatal(err)
	}

	return booking
}

func (r rental) refresh(booking models.Booking) models.Booking {
	r.t.Helper()

	fresh, err := model.Query[models.Booking]().WhereEq("code", booking.Code).First(r.client.Context())
	if err != nil {
		r.t.Fatal(err)
	}

	return fresh
}

func (r rental) admin(role models.Role) (*laraveltest.Client, models.User) {
	r.t.Helper()

	user := r.client.Create(factories.User, func(u *models.User) { u.Role = role })
	plain := "token-" + strconv.FormatInt(user.ID, 10) + "-" + string(role)
	token := models.APIToken{UserID: user.ID, TokenHash: admintokens.Digest(plain)}
	if err := model.Create(r.client.Context(), &token); err != nil {
		r.t.Fatal(err)
	}

	return r.client.WithToken(plain), user
}

func (r rental) owner() *laraveltest.Client {
	c, _ := r.admin(models.Owner)

	return c
}

func (r rental) staff() *laraveltest.Client {
	c, _ := r.admin(models.Staff)

	return c
}

func (r rental) bookingForm(unit models.Unit, from, to int) url.Values {
	return url.Values{
		"unit_id":        {strconv.FormatInt(unit.ID, 10)},
		"start_on":       {r.day(from).String()},
		"end_on":         {r.day(to).String()},
		"pickup_time":    {"09:00"},
		"return_time":    {"18:00"},
		"customer_name":  {"Siti Rahma"},
		"customer_phone": {"081298765432"},
		"customer_email": {"siti@example.com"},
		"id_number":      {"3404012345670002"},
		"notes":          {"Antar ke Hotel Tentrem"},
		"agree_terms":    {"1"},
	}
}

func (r rental) book(form url.Values, files ...webtest.File) *webtest.Response {
	if len(files) == 0 {
		files = []webtest.File{ktp()}
	}

	return r.client.WithHeader("Accept", "application/json").Upload("/api/bookings", form, files...)
}

func (r rental) availability(from, to int) *webtest.Response {
	return r.client.GetJSON("/api/availability?" + url.Values{
		"start_on": {r.day(from).String()},
		"end_on":   {r.day(to).String()},
	}.Encode())
}

func ktp() webtest.File {
	return webtest.FakeImage("identity_photo", "ktp.png", 640, 400)
}

func codeOf(res *webtest.Response) string {
	return res.JSON[struct {
		Booking struct {
			Code string `json:"code"`
		} `json:"booking"`
	}]().Booking.Code
}

const conflict = http.StatusConflict
