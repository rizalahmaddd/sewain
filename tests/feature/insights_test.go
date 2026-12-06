package feature_test

import (
	"testing"

	"go.laravel.com/db"

	"app/actions"
)

func (r rental) reportRange(from, to int) string {
	return "?from=" + r.day(from).String() + "&to=" + r.day(to).String()
}

func TestOwnersSeeRevenueOccupancyAndConversion(t *testing.T) {
	r := newRental(t)
	paid := r.reserve(r.unit, 0, 1, func(in *actions.Reservation) { in.Paid = true })
	r.reserve(r.unit, 5, 6)

	r.owner().GetJSON("/api/admin/reports"+r.reportRange(0, 1)).
		AssertOK().
		AssertJSONPath("group", "day").
		AssertJSONPath("summary.revenue", "700000.00").
		AssertJSONPath("summary.paid_bookings", 1).
		AssertJSONPath("summary.bookings_created", 2).
		AssertJSONPath("summary.conversion_rate", 50.0).
		AssertJSONPath("summary.rental_days", 2).
		AssertJSONPath("summary.new_customers", 1).
		AssertJSONCount("revenue_series", 2).
		AssertJSONPath("by_unit.0.unit_id", r.unit.ID).
		AssertJSONPath("by_unit.0.utilization_rate", 100.0).
		AssertJSONPath("top_customers.0.phone", "081234567890")

	r.owner().Get("/api/admin/reports/export" + r.reportRange(0, 1)).
		AssertOK().
		AssertDownload("laporan-" + r.day(0).String() + "-sd-" + r.day(1).String() + ".csv").
		AssertSee(paid.Code)
}

func TestReportExportKeepsCustomerFormulasAsText(t *testing.T) {
	r := newRental(t)
	r.reserve(r.unit, 0, 1, func(in *actions.Reservation) { in.CustomerName = "=1+1"; in.Paid = true })

	r.owner().Get("/api/admin/reports/export" + r.reportRange(0, 1)).
		AssertOK().
		AssertSee("'=1+1")
}

func TestReportsRejectInvertedRangesAndStaff(t *testing.T) {
	r := newRental(t)

	r.owner().GetJSON("/api/admin/reports" + r.reportRange(3, 1)).AssertUnprocessable().AssertInvalid("to")
	r.staff().GetJSON("/api/admin/reports").AssertForbidden()
	r.staff().GetJSON("/api/admin/activities").AssertForbidden()
}

func TestCustomersGroupBookingsByPhone(t *testing.T) {
	r := newRental(t)
	r.reserve(r.unit, 2, 3, func(in *actions.Reservation) { in.Paid = true })
	r.reserve(r.unit, 6, 7, func(in *actions.Reservation) { in.CustomerPhone = "+62 812-3456-7890"; in.Paid = true })
	r.reserve(r.unit, 9, 9, func(in *actions.Reservation) { in.CustomerPhone = "085700001111"; in.CustomerName = "Rina" })

	staff := r.staff()
	staff.GetJSON("/api/admin/customers?filter=repeat").
		AssertOK().
		AssertJSONPath("total", 1).
		AssertJSONPath("data.0.phone", "081234567890").
		AssertJSONPath("data.0.bookings", 2).
		AssertJSONPath("data.0.total_spent", "1400000.00")

	staff.GetJSON("/api/admin/customers?q=rina").AssertJSONPath("total", 1)
	staff.GetJSON("/api/admin/customers/6281234567890").
		AssertOK().
		AssertJSONCount("bookings", 2).
		AssertJSONPath("customer.blacklisted", false)
	staff.GetJSON("/api/admin/customers/0899").AssertNotFound()
}

func TestBlacklistedCustomersCannotBookOnline(t *testing.T) {
	r := newRental(t)
	booking := r.reserve(r.unit, 2, 3, func(in *actions.Reservation) { in.CustomerPhone = "081298765432" })

	staff := r.staff()
	staff.PostJSON("/api/admin/customers/081298765432/blacklist", map[string]string{}).AssertInvalid("reason")
	staff.PostJSON("/api/admin/customers/081298765432/blacklist", map[string]string{"reason": "Unit dikembalikan lecet, tidak mau ganti"}).
		AssertOK().
		AssertJSONPath("customer.blacklisted", true)

	r.book(r.bookingForm(r.unit, 8, 9)).AssertUnprocessable().AssertInvalid("customer_phone")
	staff.GetJSON("/api/admin/bookings/"+booking.Code).AssertJSONPath("booking.customer_blacklisted", true)

	staff.DeleteJSON("/api/admin/customers/081298765432/blacklist").AssertForbidden()
	r.owner().DeleteJSON("/api/admin/customers/081298765432/blacklist").AssertJSONPath("customer.blacklisted", false)
	r.client.AssertDatabaseMissing("customer_blacklists", db.Values{"phone": "081298765432"})
	r.book(r.bookingForm(r.unit, 8, 9)).AssertCreated()
}

func TestTheActivityLogNamesWhoActed(t *testing.T) {
	r := newRental(t)
	booking := r.reserve(r.unit, 2, 3)
	owner, user := r.admin("owner")
	owner.PostJSON("/api/admin/bookings/"+booking.Code+"/verification", map[string]string{"payment_method": "transfer"}).AssertOK()

	owner.GetJSON("/api/admin/activities?type=confirmed").
		AssertOK().
		AssertJSONPath("total", 1).
		AssertJSONPath("data.0.booking.code", booking.Code).
		AssertJSONPath("data.0.user.name", user.Name).
		AssertJSONPath("data.0.unit.id", r.unit.ID)

	owner.GetJSON("/api/admin/activities?q="+booking.Code).AssertJSONPath("total", 2)
}
