package feature_test

import (
	"net/url"
	"strconv"
	"testing"

	"go.laravel.com/webtest"

	"app/actions"
)

func (r rental) expenseForm(day int, category, amount string, unitID *int64) url.Values {
	form := url.Values{
		"spent_on":    {r.day(day).String()},
		"category":    {category},
		"amount":      {amount},
		"description": {"Ganti oli dan filter"},
	}
	if unitID != nil {
		form.Set("unit_id", strconv.FormatInt(*unitID, 10))
	}

	return form
}

func TestStaffRecordExpensesWithReceipts(t *testing.T) {
	r := newRental(t)
	staff := r.staff().WithHeader("Accept", "application/json")

	staff.Upload("/api/admin/expenses", r.expenseForm(0, "servis", "450000", &r.unit.ID),
		webtest.FakeImage("receipt", "nota.png", 600, 800)).
		AssertCreated().
		AssertJSONPath("expense.amount", "450000.00").
		AssertJSONPath("expense.unit.id", r.unit.ID)

	staff.Upload("/api/admin/expenses", r.expenseForm(1, "servis", "1000", nil)).AssertUnprocessable().AssertInvalid("spent_on")
	staff.Upload("/api/admin/expenses", r.expenseForm(0, "jajan", "0", nil)).AssertUnprocessable().AssertInvalid("category", "amount")

	r.staff().GetJSON("/api/admin/expenses?category=servis").
		AssertOK().
		AssertJSONPath("total_amount", "450000.00").
		AssertJSONPath("expenses.total", 1)
}

func TestOnlyOwnersEditExpensesAndSeeTheFinanceReport(t *testing.T) {
	r := newRental(t)
	res := r.owner().WithHeader("Accept", "application/json").
		Upload("/api/admin/expenses", r.expenseForm(0, "bbm", "100000", nil)).AssertCreated()
	id := strconv.Itoa(res.JSON[struct {
		Expense struct {
			ID int `json:"id"`
		} `json:"expense"`
	}]().Expense.ID)

	r.staff().WithHeader("Accept", "application/json").Upload("/api/admin/expenses/"+id, r.expenseForm(0, "bbm", "1", nil)).AssertForbidden()
	r.staff().GetJSON("/api/admin/finance").AssertForbidden()
	r.owner().DeleteJSON("/api/admin/expenses/" + id).AssertNoContent()
}

func TestTheFinanceReportNetsRefundsAndExpenses(t *testing.T) {
	r := newRental(t)
	r.reserve(r.unit, 0, 1, func(in *actions.Reservation) { in.Paid = true; in.PaymentMethod = ptr("cash") })
	cancelled := r.reserve(r.unit, 4, 5, func(in *actions.Reservation) { in.Paid = true; in.PaymentMethod = ptr("transfer") })
	owner := r.owner()
	owner.PostJSON("/api/admin/bookings/"+cancelled.Code+"/cancellation", map[string]any{"reason": "Batal mendadak", "refund_amount": "999999999"}).
		AssertInvalid("refund_amount")
	owner.PostJSON("/api/admin/bookings/"+cancelled.Code+"/cancellation", map[string]any{"reason": "Batal mendadak", "refund_amount": "350000"}).
		AssertOK().
		AssertJSONPath("booking.refund_amount", "350000.00")
	owner.WithHeader("Accept", "application/json").Upload("/api/admin/expenses", r.expenseForm(0, "servis", "200000", &r.unit.ID)).AssertCreated()
	owner.WithHeader("Accept", "application/json").Upload("/api/admin/expenses", r.expenseForm(0, "gaji", "300000", nil)).AssertCreated()

	owner.GetJSON("/api/admin/finance"+r.reportRange(0, 0)).
		AssertOK().
		AssertJSONPath("summary.gross_income", "1400000.00").
		AssertJSONPath("summary.refunds", "350000.00").
		AssertJSONPath("summary.net_income", "1050000.00").
		AssertJSONPath("summary.expenses", "500000.00").
		AssertJSONPath("summary.net_profit", "550000.00").
		AssertJSONPath("general_expenses", "300000.00").
		AssertJSONPath("by_unit.0.profit", "850000.00").
		AssertJSONPath("income_by_method.0.total", "700000.00").
		AssertJSONPath("income_by_method.1.total", "700000.00").
		AssertJSONPath("expenses_by_category.0.category", "gaji")

	owner.Get("/api/admin/finance/export" + r.reportRange(0, 0)).
		AssertOK().
		AssertDownload("buku-kas-" + r.day(0).String() + "-sd-" + r.day(0).String() + ".csv").
		AssertSee("Refund").
		AssertSee(cancelled.Code)
}

func ptr[T any](v T) *T { return &v }

func TestValidationMessagesAreInIndonesian(t *testing.T) {
	r := newRental(t)

	r.staff().WithHeader("Accept", "application/json").Upload("/api/admin/expenses", url.Values{}).
		AssertUnprocessable().
		AssertInvalidMessage("spent_on", "Tanggal wajib diisi.").
		AssertJSONPath("message", "Tanggal wajib diisi. (dan 3 kesalahan lainnya)")
}
