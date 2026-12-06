package feature_test

import (
	"net/http"
	"net/url"
	"strconv"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/notificationtest"
	"go.laravel.com/webtest"

	"app/actions"
	"app/database/factories"
	"app/handlers/admintokens"
	"app/models"
	"app/notifications"
)

func itoa(id int64) string { return strconv.FormatInt(id, 10) }

func TestAdminsLogInAndOut(t *testing.T) {
	r := newRental(t)
	user := r.client.Create(factories.User)

	r.client.PostJSON("/api/admin/tokens", map[string]string{"email": user.Email, "password": "wrong"}).
		AssertStatus(http.StatusUnprocessableEntity).AssertInvalid("email")

	token := r.client.PostJSON("/api/admin/tokens", map[string]string{"email": user.Email, "password": "password"}).
		AssertStatus(http.StatusCreated).
		AssertJSONPath("user.role", "owner").
		JSON[struct {
		Token string `json:"token"`
	}]().Token

	admin := r.client.WithToken(token)
	admin.GetJSON("/api/admin/me").AssertOK().AssertJSONPath("user.email", user.Email)
	admin.DeleteJSON("/api/admin/tokens").AssertNoContent()
	admin.GetJSON("/api/admin/me").AssertUnauthorized()
	r.client.GetJSON("/api/admin/dashboard").AssertUnauthorized()
}

func TestIdleAdminTokensExpire(t *testing.T) {
	r := newRental(t)
	admin := r.owner()
	admin.GetJSON("/api/admin/me").AssertOK()

	r.client.Travel(admintokens.IdleLimit - time.Hour)
	admin.GetJSON("/api/admin/me").AssertOK()

	r.client.Travel(admintokens.IdleLimit + time.Hour)
	admin.GetJSON("/api/admin/me").AssertUnauthorized()
	r.client.AssertDatabaseCount("api_tokens", 0)
}

func TestDemoResetRefusesOutsideTheDemo(t *testing.T) {
	r := newRental(t)

	r.client.Command("demo:reset").AssertFailed()
	r.client.AssertDatabaseHas("units", db.Values{"id": r.unit.ID})
}

func TestVerifyingAPaymentLocksTheSchedule(t *testing.T) {
	r := newRental(t)
	sent := notificationtest.New(r.client)
	booking := r.reserve(r.unit, 3, 4)
	staff, user := r.admin(models.Staff)

	staff.PostJSON("/api/admin/bookings/"+booking.Code+"/verification", map[string]string{"payment_method": "transfer"}).
		AssertOK().
		AssertJSONPath("booking.status", "confirmed").
		AssertJSONPath("booking.events.1.type", "confirmed").
		AssertJSONPath("booking.events.1.user", user.Name)

	r.client.Travel(r.shop.PaymentWindow() * 5)
	r.availability(3, 4).AssertJSONFragment(map[string]any{"id": r.unit.ID, "available": false})

	sent.AssertSent(func(s notificationtest.Sent[notifications.CustomerUpdate]) bool {
		return s.Notification.Mail.Event == models.EventConfirmed
	})
}

func TestRejectingAProofReopensPayment(t *testing.T) {
	r := newRental(t)
	booking := r.reserve(r.unit, 3, 4)
	proof := actions.Proof{Path: "payment-proofs/x.jpg", SenderName: "Budi", SenderBank: "BCA"}
	if err := actions.UploadProof(r.client.Context(), r.shop, &booking, proof); err != nil {
		t.Fatal(err)
	}

	r.staff().DeleteJSON("/api/admin/bookings/"+booking.Code+"/verification", map[string]string{"reason": "Nominal kurang Rp 50.000"}).
		AssertOK().
		AssertJSONPath("booking.status", "pending_payment").
		AssertJSONPath("booking.rejection_reason", "Nominal kurang Rp 50.000").
		AssertJSONPathWhere("booking.expires_at", func(v *string) bool { return v != nil })
}

func TestTheRentalLifecycleFollowsItsStatuses(t *testing.T) {
	r := newRental(t)
	booking := r.reserve(r.unit, 0, 1, func(in *actions.Reservation) { in.Paid = true })
	staff := r.staff()
	path := "/api/admin/bookings/" + booking.Code

	staff.PostJSON(path+"/return", nil).AssertStatus(conflict)
	staff.PostJSON(path+"/pickup", nil).AssertOK().AssertJSONPath("booking.status", "ongoing")
	staff.PostJSON(path+"/pickup", nil).AssertStatus(conflict)
	staff.PostJSON(path+"/return", nil).AssertOK().AssertJSONPath("booking.status", "completed")
	staff.PostJSON(path+"/cancellation", map[string]string{"reason": "x"}).AssertStatus(conflict)
}

func TestAdminsCancelConfirmedBookingsAndFreeTheUnit(t *testing.T) {
	r := newRental(t)
	booking := r.reserve(r.unit, 3, 4, func(in *actions.Reservation) { in.Paid = true })

	r.staff().PostJSON("/api/admin/bookings/"+booking.Code+"/cancellation", map[string]string{}).
		AssertStatus(http.StatusUnprocessableEntity).AssertInvalid("reason")
	r.staff().PostJSON("/api/admin/bookings/"+booking.Code+"/cancellation", map[string]string{"reason": "Unit mogok"}).
		AssertOK().AssertJSONPath("booking.status", "cancelled")

	r.availability(3, 4).AssertJSONFragment(map[string]any{"id": r.unit.ID, "available": true})
}

func TestAdminsRecordManualBookings(t *testing.T) {
	r := newRental(t)
	staff := r.staff()
	form := url.Values{
		"unit_id": {itoa(r.unit.ID)}, "start_on": {r.day(2).String()}, "end_on": {r.day(3).String()},
		"pickup_time": {"08:00"}, "return_time": {"20:00"},
		"customer_name": {"Pak Joko"}, "customer_phone": {"081311112222"},
		"payment": {"paid"}, "payment_method": {"cash"}, "admin_note": {"Bayar tunai di kantor"},
	}

	staff.WithHeader("Accept", "application/json").Upload("/api/admin/bookings", form).
		AssertStatus(http.StatusCreated).
		AssertJSONPath("booking.status", "confirmed").
		AssertJSONPath("booking.source", "manual").
		AssertJSONPath("booking.admin_note", "Bayar tunai di kantor").
		AssertJSONPath("booking.identity_photo_url", nil)

	staff.WithHeader("Accept", "application/json").Upload("/api/admin/bookings", form).AssertStatus(conflict)
}

func TestBlocksCannotOverlapBookingsAndCanBeRemoved(t *testing.T) {
	r := newRental(t)
	r.reserve(r.unit, 3, 4)
	staff := r.staff()

	staff.PostJSON("/api/admin/blocks", map[string]any{"unit_id": r.unit.ID, "start_on": r.day(4).String(), "end_on": r.day(6).String(), "reason": "Servis"}).
		AssertStatus(conflict)

	res := staff.PostJSON("/api/admin/blocks", map[string]any{"unit_id": r.unit.ID, "start_on": r.day(5).String(), "end_on": r.day(6).String(), "reason": "Ganti oli"}).
		AssertStatus(http.StatusCreated)
	id := res.JSON[struct {
		Block struct {
			ID int64 `json:"id"`
		} `json:"block"`
	}]().Block.ID

	r.book(r.bookingForm(r.unit, 6, 7)).AssertStatus(conflict)

	staff.GetJSON("/api/admin/calendar?month=" + r.day(5).Format("2006-01")).
		AssertOK().
		AssertJSONFragment(map[string]any{"id": id, "reason": "Ganti oli"})

	staff.DeleteJSON("/api/admin/blocks/" + itoa(id)).AssertNoContent()
	r.book(r.bookingForm(r.unit, 6, 7)).AssertStatus(http.StatusCreated)
}

func TestTheDashboardSummarisesTheBusiness(t *testing.T) {
	r := newRental(t)
	r.reserve(r.unit, 0, 1, func(in *actions.Reservation) { in.Paid = true })
	waiting := r.reserve(r.client.Create(factories.Unit), 2, 3)
	if err := actions.UploadProof(r.client.Context(), r.shop, &waiting, actions.Proof{Path: "p.jpg", SenderName: "A", SenderBank: "BCA"}); err != nil {
		t.Fatal(err)
	}

	r.staff().GetJSON("/api/admin/dashboard").
		AssertOK().
		AssertJSONPath("stats.revenue_month", "700000.00").
		AssertJSONPath("stats.waiting_verification", 1).
		AssertJSONPath("stats.units_rented_today", 1).
		AssertJSONPath("needs_verification.0.code", waiting.Code).
		AssertJSONCount("pickups_today", 1).
		AssertJSONCount("revenue_chart", 30)
}

func TestTheBookingListFiltersAndCounts(t *testing.T) {
	r := newRental(t)
	first := r.reserve(r.unit, 1, 1)
	r.reserve(r.unit, 3, 3, func(in *actions.Reservation) { in.CustomerName = "Dewi Lestari"; in.Paid = true })
	staff := r.staff()

	staff.GetJSON("/api/admin/bookings?q=dewi").AssertOK().AssertJSONPath("total", 1).AssertJSONPath("data.0.customer_name", "Dewi Lestari")
	staff.GetJSON("/api/admin/bookings?status=pending_payment").AssertJSONPath("data.0.code", first.Code).AssertJSONPath("data.0.unit.id", r.unit.ID)
	staff.GetJSON("/api/admin/bookings/counts").AssertOK().AssertJSONPath("all", 2).AssertJSONPath("confirmed", 1)
}

func TestOnlyOwnersManageUnits(t *testing.T) {
	r := newRental(t)
	fields := url.Values{
		"name": {"Honda Vario 160"}, "category": {"motor"}, "plate_number": {"ab 4321 kz"}, "transmission": {"matic"},
		"seats": {"2"}, "year": {"2024"}, "description": {"2 helm"}, "daily_price": {"90000"}, "is_active": {"1"},
	}
	photo := webtest.FakeImage("photo", "vario.png", 800, 600)

	r.staff().WithHeader("Accept", "application/json").Upload("/api/admin/units", fields, photo).AssertForbidden()
	r.staff().GetJSON("/api/admin/units").AssertOK()

	owner := r.owner()
	res := owner.WithHeader("Accept", "application/json").Upload("/api/admin/units", fields, photo).
		AssertStatus(http.StatusCreated).
		AssertJSONPath("unit.plate_number", "AB 4321 KZ").
		AssertJSONPathWhere("unit.photo_url", func(u string) bool { return u != "" })
	id := res.JSON[struct {
		Unit struct {
			ID int64 `json:"id"`
		} `json:"unit"`
	}]().Unit.ID

	fields.Set("daily_price", "95000")
	fields.Set("is_active", "0")
	owner.WithHeader("Accept", "application/json").Upload("/api/admin/units/"+itoa(id), fields).
		AssertOK().
		AssertJSONPath("unit.daily_price", "95000.00").
		AssertJSONPath("unit.is_active", false)

	r.reserve(r.unit, 2, 2)
	owner.DeleteJSON("/api/admin/units/" + itoa(r.unit.ID)).AssertStatus(conflict)
	owner.DeleteJSON("/api/admin/units/" + itoa(id)).AssertNoContent()
}

func TestOwnersUpdateShopSettings(t *testing.T) {
	r := newRental(t)
	fields := url.Values{
		"name": {"Jogja Trans Rental"}, "tagline": {"Sewa mobil Jogja"}, "description": {""}, "whatsapp": {"6281227001122"},
		"email": {"halo@jogjatrans.id"}, "address": {"Jl. Kaliurang Km 5"}, "maps_url": {"https://maps.app.goo.gl/abc"},
		"open_time": {"07:00"}, "close_time": {"21:00"}, "payment_window_minutes": {"90"}, "terms": {"KTP asli"},
		"pickup_instructions": {"Ambil di kantor"},
		"bank_accounts":       {`[{"bank":"BCA","account_number":"8730001111","account_name":"Jogja Trans"}]`},
	}

	r.staff().WithHeader("Accept", "application/json").Upload("/api/admin/settings", fields).AssertForbidden()

	owner := r.owner()
	owner.WithHeader("Accept", "application/json").Upload("/api/admin/settings", fields).
		AssertOK().
		AssertJSONPath("shop.name", "Jogja Trans Rental").
		AssertJSONPath("shop.payment_window_minutes", 90).
		AssertJSONPath("shop.bank_accounts.0.account_number", "8730001111")

	fields.Set("bank_accounts", `[]`)
	owner.WithHeader("Accept", "application/json").Upload("/api/admin/settings", fields).
		AssertStatus(http.StatusUnprocessableEntity).AssertInvalid("bank_accounts")
}

func TestOwnersManageTeamMembers(t *testing.T) {
	r := newRental(t)
	owner, me := r.admin(models.Owner)

	res := owner.PostJSON("/api/admin/users", map[string]string{"name": "Rina", "email": "rina@jogjatrans.id", "role": "staff", "password": "rahasia123"}).
		AssertStatus(http.StatusCreated)
	rina := res.JSON[struct {
		User struct {
			ID int64 `json:"id"`
		} `json:"user"`
	}]().User.ID

	r.client.PostJSON("/api/admin/tokens", map[string]string{"email": "rina@jogjatrans.id", "password": "rahasia123"}).AssertStatus(http.StatusCreated)
	owner.PutJSON("/api/admin/users/"+itoa(me.ID), map[string]string{"name": me.Name, "email": me.Email, "role": "staff"}).AssertStatus(conflict)
	owner.DeleteJSON("/api/admin/users/" + itoa(me.ID)).AssertStatus(conflict)
	owner.DeleteJSON("/api/admin/users/" + itoa(rina)).AssertNoContent()
	r.staff().GetJSON("/api/admin/users").AssertForbidden()
}

func TestChangingThePasswordSignsOutOtherDevices(t *testing.T) {
	r := newRental(t)
	user := r.client.Create(factories.User)
	login := func() string {
		return r.client.PostJSON("/api/admin/tokens", map[string]string{"email": user.Email, "password": "password"}).
			JSON[struct {
			Token string `json:"token"`
		}]().Token
	}
	phone, laptop := login(), login()

	r.client.WithToken(laptop).PutJSON("/api/admin/account/password", map[string]string{
		"current_password": "password", "password": "barubanget1", "password_confirmation": "barubanget1",
	}).AssertNoContent()

	r.client.WithToken(laptop).GetJSON("/api/admin/me").AssertOK()
	r.client.WithToken(phone).GetJSON("/api/admin/me").AssertUnauthorized()
	r.client.AssertDatabaseCount("api_tokens", 1)

	fresh, err := model.Find[models.User](r.client.Context(), user.ID)
	if err != nil {
		t.Fatal(err)
	}
	if fresh.Password == user.Password {
		t.Fatal("password unchanged")
	}
}

func TestForgotPasswordAlwaysAnswersTheSame(t *testing.T) {
	r := newRental(t)
	user := r.client.Create(factories.User)

	r.client.PostJSON("/api/admin/password/forgot", map[string]string{"email": user.Email}).AssertOK()
	r.client.PostJSON("/api/admin/password/forgot", map[string]string{"email": "nobody@example.com"}).AssertOK()
	r.client.PostJSON("/api/admin/password/reset", map[string]string{
		"token": "bad", "email": user.Email, "password": "barubanget1", "password_confirmation": "barubanget1",
	}).AssertStatus(http.StatusUnprocessableEntity).AssertInvalid("email")
}

func TestAdminDetailIncludesPrivateDocuments(t *testing.T) {
	r := newRental(t)
	path := "identities/ktp.png"
	booking := r.reserve(r.unit, 3, 4, func(in *actions.Reservation) {
		nik := "3404012345670002"
		in.IDNumber, in.IdentityPhotoPath = &nik, &path
	})

	r.staff().GetJSON("/api/admin/bookings/"+booking.Code).
		AssertOK().
		AssertJSONPath("booking.id_number", "3404012345670002").
		AssertJSONPathWhere("booking.identity_photo_url", func(u string) bool { return u != "" })

	r.client.GetJSON("/api/bookings/" + booking.Code).AssertOK().AssertJSONMissingPath("booking.id_number")
	r.client.AssertDatabaseHas("booking_events", db.Values{"booking_id": booking.ID, "type": "created"})
}
