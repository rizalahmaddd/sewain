package feature_test

import (
	"net/http"
	"net/url"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/notification"
	"go.laravel.com/notificationtest"
	"go.laravel.com/webtest"

	"app/actions"
	"app/database/factories"
	"app/models"
	"app/notifications"
)

func TestTheStorefrontListsOnlyActiveUnits(t *testing.T) {
	r := newRental(t)
	hidden := r.client.Create(factories.Unit, func(u *models.Unit) { u.IsActive = false })

	r.client.GetJSON("/api/shop").
		AssertOK().
		AssertJSONPath("shop.name", r.shop.Name).
		AssertJSONPath("shop.bank_accounts.0.bank", "BCA").
		AssertJSONFragment(map[string]any{"id": r.unit.ID, "plate_number": "AB 1234 XY"}).
		AssertJSONMissing(map[string]any{"id": hidden.ID})
}

func TestAvailabilityAccountsForBookingsBlocksAndExpiredHolds(t *testing.T) {
	r := newRental(t)
	blocked := r.client.Create(factories.Unit)
	free := r.client.Create(factories.Unit)
	r.reserve(r.unit, 3, 5)
	block := models.Block{UnitID: blocked.ID, StartOn: r.day(4), EndOn: r.day(4), Reason: "Servis berkala"}
	if err := actions.AddBlock(r.client.Context(), &block); err != nil {
		t.Fatal(err)
	}

	r.availability(4, 6).
		AssertOK().
		AssertJSONPath("days", 3).
		AssertJSONFragment(map[string]any{"id": r.unit.ID, "available": false}).
		AssertJSONFragment(map[string]any{"id": blocked.ID, "available": false}).
		AssertJSONFragment(map[string]any{"id": free.ID, "available": true, "total_price": "1050000.00"})

	r.client.Travel(r.shop.PaymentWindow() + time.Minute)

	r.availability(4, 6).AssertJSONFragment(map[string]any{"id": r.unit.ID, "available": true})
}

func TestAvailabilityRejectsPastDates(t *testing.T) {
	r := newRental(t)

	r.availability(-1, 2).AssertStatus(http.StatusUnprocessableEntity).AssertInvalid("start_on")
	r.availability(3, 2).AssertStatus(http.StatusUnprocessableEntity).AssertInvalid("end_on")
}

func TestTheUnitCalendarListsTakenRanges(t *testing.T) {
	r := newRental(t)
	r.reserve(r.unit, 2, 3)

	r.client.GetJSON("/api/units/"+itoa(r.unit.ID)+"/calendar").
		AssertOK().
		AssertJSONPath("unavailable.0.start_on", r.day(2).String()).
		AssertJSONPath("unavailable.0.end_on", r.day(3).String())
}

func TestCustomersBookAUnitAndEveryoneIsNotified(t *testing.T) {
	r := newRental(t)
	sent := notificationtest.New(r.client)
	r.owner()

	res := r.book(r.bookingForm(r.unit, 3, 4)).
		AssertStatus(http.StatusCreated).
		AssertJSONPath("booking.status", "pending_payment").
		AssertJSONPath("booking.days", 2).
		AssertJSONPath("booking.total_price", "700000.00").
		AssertJSONPath("booking.pickup_time", "09:00").
		AssertJSONPath("booking.events.0.label", "Booking dibuat").
		AssertJSONMissingPath("booking.id_number")

	booking := r.refresh(models.Booking{Code: codeOf(res)})
	if booking.IDNumber == nil || *booking.IDNumber != "3404012345670002" {
		t.Errorf("id number = %v", booking.IDNumber)
	}
	r.client.Disk("local").AssertExists(*booking.IdentityPhotoPath)

	sent.AssertSent(func(s notificationtest.Sent[notifications.AdminUpdate]) bool {
		return s.Notification.Mail.Booking.Code == booking.Code && s.Notification.Mail.Event == models.EventCreated
	})
	sent.AssertSent(func(s notificationtest.Sent[notifications.CustomerUpdate]) bool {
		_, onDemand := s.Notifiable.(notification.Routes)

		return onDemand && s.Mail != nil && s.Notification.Mail.Booking.Code == booking.Code
	})
}

func TestASecondCustomerCannotTakeTheSameDates(t *testing.T) {
	r := newRental(t)
	r.reserve(r.unit, 3, 5)

	r.book(r.bookingForm(r.unit, 5, 6)).AssertStatus(conflict)

	r.client.AssertDatabaseCount("bookings", 1)
}

func TestBookingInputIsValidated(t *testing.T) {
	r := newRental(t)
	form := r.bookingForm(r.unit, 3, 4)
	form.Set("id_number", "12345")
	form.Set("pickup_time", "23:30")
	form.Del("agree_terms")

	r.book(form, webtest.FakeFile("identity_photo", "ktp.pdf", 10)).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertInvalid("id_number", "identity_photo", "agree_terms")

	r.book(url.Values(r.bookingForm(r.unit, 3, 4)), ktp()).AssertStatus(http.StatusCreated)

	late := r.bookingForm(r.unit, 8, 9)
	late.Set("pickup_time", "23:30")
	r.book(late).AssertStatus(http.StatusUnprocessableEntity).AssertInvalid("pickup_time")
}

func TestInactiveUnitsCannotBeBooked(t *testing.T) {
	r := newRental(t)
	inactive := r.client.Create(factories.Unit, func(u *models.Unit) { u.IsActive = false })

	r.book(r.bookingForm(inactive, 3, 4)).AssertStatus(http.StatusUnprocessableEntity).AssertInvalid("unit_id")
}

func TestUploadingAProofHoldsTheDatesForVerification(t *testing.T) {
	r := newRental(t)
	sent := notificationtest.New(r.client)
	r.owner()
	booking := r.reserve(r.unit, 3, 4)

	r.client.WithHeader("Accept", "application/json").
		Upload("/api/bookings/"+booking.Code+"/payment-proof",
			url.Values{"sender_name": {"Budi Santoso"}, "sender_bank": {"BCA"}},
			webtest.FakeImage("proof", "transfer.png", 600, 900)).
		AssertOK().
		AssertJSONPath("booking.status", "waiting_verification").
		AssertJSONPath("booking.expires_at", nil)

	r.client.Travel(r.shop.PaymentWindow() * 3)
	r.availability(3, 4).AssertJSONFragment(map[string]any{"id": r.unit.ID, "available": false})

	sent.AssertSent(func(s notificationtest.Sent[notifications.AdminUpdate]) bool {
		return s.Notification.Mail.Event == models.EventProofUploaded
	})
}

func TestAnExpiredHoldCannotReceiveAProof(t *testing.T) {
	r := newRental(t)
	booking := r.reserve(r.unit, 3, 4)
	r.client.Travel(r.shop.PaymentWindow() + time.Minute)

	r.client.WithHeader("Accept", "application/json").
		Upload("/api/bookings/"+booking.Code+"/payment-proof",
			url.Values{"sender_name": {"Budi"}, "sender_bank": {"BCA"}},
			webtest.FakeImage("proof", "transfer.png", 600, 900)).
		AssertStatus(conflict)

	r.client.AssertDatabaseHas("bookings", db.Values{"code": booking.Code, "status": "expired"})
	r.client.AssertDatabaseHas("booking_events", db.Values{"booking_id": booking.ID, "type": "expired"})
}

func TestCustomersCanCancelOnlyBeforeConfirmation(t *testing.T) {
	r := newRental(t)
	pending := r.reserve(r.unit, 3, 4)
	paid := r.reserve(r.unit, 6, 7, func(in *actions.Reservation) { in.Paid = true })

	r.client.PostJSON("/api/bookings/"+pending.Code+"/cancellation", map[string]string{"reason": "Batal liburan"}).
		AssertOK().
		AssertJSONPath("booking.status", "cancelled").
		AssertJSONPath("booking.cancel_reason", "Batal liburan")

	r.client.PostJSON("/api/bookings/"+paid.Code+"/cancellation", map[string]string{}).AssertStatus(conflict)
}

func TestCustomersFindTheirBookingWithCodeAndPhone(t *testing.T) {
	r := newRental(t)
	booking := r.reserve(r.unit, 3, 4)

	r.client.PostJSON("/api/booking-lookups", map[string]string{"code": booking.Code[3:], "phone": "+62 812-3456-7890"}).
		AssertOK().
		AssertJSONPath("booking.code", booking.Code)

	r.client.PostJSON("/api/booking-lookups", map[string]string{"code": booking.Code, "phone": "0899999999"}).
		AssertNotFound()
}

func TestTheSweepExpiresStaleHolds(t *testing.T) {
	r := newRental(t)
	booking := r.reserve(r.unit, 3, 4)
	r.client.Travel(r.shop.PaymentWindow() + time.Minute)

	expired, err := actions.ExpireStaleHolds(r.client.Context())
	if err != nil {
		t.Fatal(err)
	}
	if expired != 1 {
		t.Fatalf("expired %d, want 1", expired)
	}

	fresh, err := model.Find[models.Booking](r.client.Context(), booking.ID)
	if err != nil {
		t.Fatal(err)
	}
	if fresh.Status != models.Expired {
		t.Fatalf("status = %s", fresh.Status)
	}
}

func TestBookingPagesRender(t *testing.T) {
	r := newRental(t)
	booking := r.reserve(r.unit, 3, 4)

	r.client.Get("/").AssertOK().AssertInertia("Store/Home")
	r.client.Get("/booking/"+booking.Code).AssertOK().AssertInertia("Booking/Show").AssertProp("code", booking.Code)
	r.client.Get("/booking/BK-NOPE").AssertNotFound()
	r.client.Get("/admin/reset-password/abc?email=a%40b.c").AssertOK().AssertProp("token", "abc")
}
