package dashboard

import (
	"time"

	"go.laravel.com/date"
	"go.laravel.com/model"
	"go.laravel.com/numeric"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type DayRevenue struct {
	Date    date.Date       `json:"date"`
	Revenue numeric.Decimal `json:"revenue"`
}

type Stats struct {
	RevenueMonth        numeric.Decimal `json:"revenue_month"`
	BookingsMonth       int             `json:"bookings_month"`
	WaitingVerification int             `json:"waiting_verification"`
	PendingPayment      int             `json:"pending_payment"`
	Ongoing             int             `json:"ongoing"`
	UnitsTotal          int             `json:"units_total"`
	UnitsRentedToday    int             `json:"units_rented_today"`
}

var earning = []models.BookingStatus{models.Confirmed, models.Ongoing, models.Completed}

func Show(r *web.Request) *web.Response {
	today := actions.Today(r)
	now := date.Now(r)
	monthStart := startOfDay(time.Date(now.In(models.WIB).Year(), now.In(models.WIB).Month(), 1, 0, 0, 0, 0, models.WIB))
	chartStart := startOfDay(now.In(models.WIB).AddDate(0, 0, -29))

	paid, err := model.Query[models.Booking]().
		WhereIn("status", earning).
		WhereGe("paid_at", earliest(monthStart, chartStart)).
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	stats := Stats{RevenueMonth: numeric.FromInt(0)}
	chart := make([]DayRevenue, 30)
	for i := range chart {
		chart[i] = DayRevenue{Date: date.Of(chartStart.AddDate(0, 0, i)), Revenue: numeric.FromInt(0)}
	}
	for _, b := range paid {
		paidAt := b.PaidAt.In(models.WIB)
		if !paidAt.Before(monthStart) {
			stats.RevenueMonth = stats.RevenueMonth.Add(b.TotalPrice)
		}
		if day := int(startOfDay(paidAt).Sub(chartStart).Hours() / 24); day >= 0 && day < len(chart) {
			chart[day].Revenue = chart[day].Revenue.Add(b.TotalPrice)
		}
	}

	counts := []struct {
		target *int
		query  *model.Builder[models.Booking]
	}{
		{&stats.BookingsMonth, model.Query[models.Booking]().WhereGe("created_at", monthStart)},
		{&stats.WaitingVerification, model.Query[models.Booking]().WhereEq("status", models.WaitingVerification)},
		{&stats.PendingPayment, model.Query[models.Booking]().WhereEq("status", models.PendingPayment).WhereGt("expires_at", now)},
		{&stats.Ongoing, model.Query[models.Booking]().WhereEq("status", models.Ongoing)},
	}
	for _, c := range counts {
		if *c.target, err = c.query.Count(r); err != nil {
			return web.Fail(err)
		}
	}
	if stats.UnitsTotal, err = model.Query[models.Unit]().WhereEq("is_active", true).Count(r); err != nil {
		return web.Fail(err)
	}
	rented, err := model.Query[models.Booking]().
		WhereIn("status", []models.BookingStatus{models.Confirmed, models.Ongoing}).
		WhereLe("start_on", today).
		WhereGe("end_on", today).
		Pluck[int64](r, "unit_id")
	if err != nil {
		return web.Fail(err)
	}
	stats.UnitsRentedToday = len(distinct(rented))

	lists := map[string]*model.Builder[models.Booking]{
		"needs_verification": model.Query[models.Booking]().WhereEq("status", models.WaitingVerification).OrderBy("payment_proof_uploaded_at"),
		"pickups_today":      model.Query[models.Booking]().WhereEq("status", models.Confirmed).WhereEq("start_on", today).OrderBy("pickup_time"),
		"returns_today":      model.Query[models.Booking]().WhereEq("status", models.Ongoing).WhereLe("end_on", today).OrderBy("end_on").OrderBy("return_time"),
		"upcoming": model.Query[models.Booking]().WhereEq("status", models.Confirmed).
			WhereGt("start_on", today).WhereLe("start_on", today.AddDays(7)).OrderBy("start_on").OrderBy("pickup_time"),
	}
	body := map[string]any{"today": today, "stats": stats, "revenue_chart": chart}
	for key, query := range lists {
		rows, err := query.With("unit").Limit(20).Get(r)
		if err != nil {
			return web.Fail(err)
		}
		body[key] = rows
	}

	return web.JSON(body)
}

func startOfDay(t time.Time) time.Time {
	t = t.In(models.WIB)

	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, models.WIB)
}

func earliest(a, b time.Time) time.Time {
	if a.Before(b) {
		return a
	}

	return b
}

func distinct(ids []int64) map[int64]bool {
	set := make(map[int64]bool, len(ids))
	for _, id := range ids {
		set[id] = true
	}

	return set
}
