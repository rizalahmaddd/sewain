package reports

import (
	"cmp"
	"context"
	"math"
	"slices"
	"strings"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/numeric"
	"go.laravel.com/validation"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

var earning = []models.BookingStatus{models.Confirmed, models.Ongoing, models.Completed}

type Range struct {
	From *date.Date `json:"from"`
	To   *date.Date `json:"to"`
}

type Summary struct {
	Revenue           numeric.Decimal `json:"revenue"`
	PreviousRevenue   numeric.Decimal `json:"previous_revenue"`
	PaidBookings      int             `json:"paid_bookings"`
	AverageOrderValue numeric.Decimal `json:"average_order_value"`
	BookingsCreated   int             `json:"bookings_created"`
	ConversionRate    float64         `json:"conversion_rate"`
	Cancelled         int             `json:"cancelled"`
	Expired           int             `json:"expired"`
	RentalDays        int             `json:"rental_days"`
	UtilizationRate   float64         `json:"utilization_rate"`
	ActiveUnits       int             `json:"active_units"`
	AverageDays       float64         `json:"average_days"`
	NewCustomers      int             `json:"new_customers"`
	RepeatCustomers   int             `json:"repeat_customers"`
}

type Point struct {
	Period   date.Date       `json:"period"`
	Revenue  numeric.Decimal `json:"revenue"`
	Bookings int             `json:"bookings"`
}

type UnitRow struct {
	UnitID          int64               `json:"unit_id"`
	Name            string              `json:"name"`
	Category        models.UnitCategory `json:"category"`
	PlateNumber     string              `json:"plate_number"`
	Bookings        int                 `json:"bookings"`
	RentalDays      int                 `json:"rental_days"`
	Revenue         numeric.Decimal     `json:"revenue"`
	UtilizationRate float64             `json:"utilization_rate"`

	active bool
}

type Slice struct {
	Key      string          `json:"-"`
	Bookings int             `json:"bookings"`
	Revenue  numeric.Decimal `json:"revenue"`
}

type StatusCount struct {
	Status models.BookingStatus `json:"status"`
	Count  int                  `json:"count"`
}

type TopCustomer struct {
	Phone    string          `json:"phone"`
	Name     string          `json:"name"`
	Bookings int             `json:"bookings"`
	Revenue  numeric.Decimal `json:"revenue"`
}

func Show(r *web.Request) *web.Response {
	from, to, fail := Period(r)
	if fail != nil {
		return fail
	}

	paid, err := PaidBetween(r, from, to)
	if err != nil {
		return web.Fail(err)
	}
	units, err := model.Query[models.Unit]().OrderBy("name").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	days := from.DaysUntil(to) + 1
	group := "day"
	if days > 62 {
		group = "month"
	}

	summary := Summary{Revenue: zero(), PreviousRevenue: zero(), AverageOrderValue: zero(), PaidBookings: len(paid)}
	series := newSeries(from, to, group)
	byUnit := map[int64]*UnitRow{}
	for _, u := range units {
		byUnit[u.ID] = &UnitRow{UnitID: u.ID, Name: u.Name, Category: u.Category, PlateNumber: u.PlateNumber, Revenue: zero(), active: u.IsActive}
		if u.IsActive {
			summary.ActiveUnits++
		}
	}
	byCategory, bySource, byMethod := map[string]*Slice{}, map[string]*Slice{}, map[string]*Slice{}
	customers := map[string]*TopCustomer{}
	totalDays := 0

	for _, b := range paid {
		summary.Revenue = summary.Revenue.Add(b.TotalPrice)
		totalDays += b.Days

		key := date.Of(b.PaidAt.In(models.WIB))
		if group == "month" {
			key = monthStart(key)
		}
		if i := slices.IndexFunc(series, func(p Point) bool { return p.Period == key }); i >= 0 {
			series[i].Revenue = series[i].Revenue.Add(b.TotalPrice)
			series[i].Bookings++
		}

		if row := byUnit[b.UnitID]; row != nil {
			row.Bookings++
			row.Revenue = row.Revenue.Add(b.TotalPrice)
			tally(byCategory, string(row.Category), b.TotalPrice)
		}
		tally(bySource, string(b.Source), b.TotalPrice)
		method := "other"
		if b.PaymentMethod != nil && (*b.PaymentMethod == "transfer" || *b.PaymentMethod == "cash") {
			method = *b.PaymentMethod
		}
		tally(byMethod, method, b.TotalPrice)

		phone := models.NormalizePhone(b.CustomerPhone)
		c := customers[phone]
		if c == nil {
			c = &TopCustomer{Phone: phone, Name: b.CustomerName, Revenue: zero()}
			customers[phone] = c
		}
		c.Bookings++
		c.Revenue = c.Revenue.Add(b.TotalPrice)
	}
	if len(paid) > 0 {
		summary.AverageOrderValue = summary.Revenue.Div(numeric.FromInt(int64(len(paid))), 2)
		summary.AverageDays = round(float64(totalDays) / float64(len(paid)))
	}

	if summary.PreviousRevenue, err = revenueBetween(r, from.AddDays(-days), from.AddDays(-1)); err != nil {
		return web.Fail(err)
	}
	statuses, err := createdStatuses(r, from, to)
	if err != nil {
		return web.Fail(err)
	}
	converted := 0
	for _, s := range statuses {
		summary.BookingsCreated += s.Count
		switch {
		case slices.Contains(earning, s.Status):
			converted += s.Count
		case s.Status == models.Cancelled:
			summary.Cancelled = s.Count
		case s.Status == models.Expired:
			summary.Expired = s.Count
		}
	}
	summary.ConversionRate = percent(converted, summary.BookingsCreated)

	if err := occupancy(r, from, to, byUnit); err != nil {
		return web.Fail(err)
	}
	unitRows := make([]UnitRow, 0, len(byUnit))
	for _, row := range byUnit {
		row.UtilizationRate = percent(row.RentalDays, days)
		summary.RentalDays += row.RentalDays
		if row.active || row.Bookings > 0 || row.RentalDays > 0 {
			unitRows = append(unitRows, *row)
		}
	}
	slices.SortFunc(unitRows, func(a, b UnitRow) int {
		return cmp.Or(b.Revenue.Cmp(a.Revenue), cmp.Compare(b.RentalDays, a.RentalDays), strings.Compare(a.Name, b.Name))
	})
	summary.UtilizationRate = percent(summary.RentalDays, summary.ActiveUnits*days)

	if summary.NewCustomers, summary.RepeatCustomers, err = newAndRepeat(r, from, to, customers); err != nil {
		return web.Fail(err)
	}

	top := make([]TopCustomer, 0, len(customers))
	for _, c := range customers {
		top = append(top, *c)
	}
	slices.SortFunc(top, func(a, b TopCustomer) int {
		return cmp.Or(b.Revenue.Cmp(a.Revenue), cmp.Compare(b.Bookings, a.Bookings), strings.Compare(a.Name, b.Name))
	})

	return web.JSON(map[string]any{
		"from":              from,
		"to":                to,
		"group":             group,
		"summary":           summary,
		"revenue_series":    series,
		"by_unit":           unitRows,
		"by_category":       slices2(byCategory, "category", []string{"mobil", "motor"}),
		"by_source":         slices2(bySource, "source", []string{"online", "manual"}),
		"by_payment_method": slices2(byMethod, "method", []string{"transfer", "cash", "other"}),
		"status_breakdown":  statuses,
		"top_customers":     top[:min(len(top), 10)],
	})
}

// Period reads the report range, defaulting to the current month so far.
func Period(r *web.Request) (date.Date, date.Date, *web.Response) {
	var in Range
	if err := r.QueryInto(&in); err != nil {
		return date.Date{}, date.Date{}, web.Fail(err)
	}
	today := actions.Today(r)
	from, to := monthStart(today), today
	if in.From != nil {
		from = *in.From
	}
	if in.To != nil {
		to = *in.To
	}

	var invalid validation.Errors
	if to.Before(from) {
		invalid.Add("to", "Tanggal akhir tidak boleh sebelum tanggal awal.")
	} else if from.DaysUntil(to) > 365 {
		invalid.Add("to", "Rentang laporan maksimal 366 hari.")
	}
	if len(invalid) > 0 {
		return from, to, web.InvalidErrors(invalid)
	}

	return from, to, nil
}

func PaidBetween(ctx context.Context, from, to date.Date) ([]models.Booking, error) {
	return model.Query[models.Booking]().With("unit").
		WhereIn("status", earning).
		WhereGe("paid_at", from.In(models.WIB)).
		WhereLt("paid_at", to.AddDays(1).In(models.WIB)).
		OrderBy("paid_at").
		Get(ctx)
}

func revenueBetween(ctx context.Context, from, to date.Date) (numeric.Decimal, error) {
	return db.SelectOne[numeric.Decimal](ctx,
		"select coalesce(sum(total_price), 0) from bookings where status in (?) and paid_at >= ? and paid_at < ?",
		db.In(earning), from.In(models.WIB), to.AddDays(1).In(models.WIB))
}

func createdStatuses(ctx context.Context, from, to date.Date) ([]StatusCount, error) {
	return db.Select[StatusCount](ctx,
		"select status, count(*) as count from bookings where created_at >= ? and created_at < ? group by status order by count desc",
		from.In(models.WIB), to.AddDays(1).In(models.WIB))
}

// occupancy counts only the rented days that fall inside the range, so a
// week-long rental straddling month end splits across both months' reports.
func occupancy(ctx context.Context, from, to date.Date, byUnit map[int64]*UnitRow) error {
	type span struct {
		UnitID  int64
		StartOn date.Date
		EndOn   date.Date
	}
	spans, err := db.Select[span](ctx,
		"select unit_id, start_on, end_on from bookings where status in (?) and start_on <= ? and end_on >= ?",
		db.In(earning), to, from)
	if err != nil {
		return err
	}
	for _, s := range spans {
		start, end := s.StartOn, s.EndOn
		if start.Before(from) {
			start = from
		}
		if end.After(to) {
			end = to
		}
		if row := byUnit[s.UnitID]; row != nil {
			row.RentalDays += start.DaysUntil(end) + 1
		}
	}

	return nil
}

func newAndRepeat(ctx context.Context, from, to date.Date, customers map[string]*TopCustomer) (int, int, error) {
	if len(customers) == 0 {
		return 0, 0, nil
	}
	phones := make([]string, 0, len(customers))
	for phone := range customers {
		phones = append(phones, phone)
	}
	returning, err := db.SelectOne[int](ctx,
		"select count(distinct "+models.PhoneKey+") from bookings where status in (?) and paid_at < ? and "+models.PhoneKey+" in (?)",
		db.In(earning), from.In(models.WIB), db.In(phones))
	if err != nil {
		return 0, 0, err
	}

	return len(customers) - returning, returning, nil
}

func newSeries(from, to date.Date, group string) []Point {
	var series []Point
	if group == "month" {
		for d := monthStart(from); !d.After(to); d = d.AddMonths(1) {
			series = append(series, Point{Period: d, Revenue: zero()})
		}

		return series
	}
	for d := from; !d.After(to); d = d.AddDays(1) {
		series = append(series, Point{Period: d, Revenue: zero()})
	}

	return series
}

func tally(into map[string]*Slice, key string, amount numeric.Decimal) {
	s := into[key]
	if s == nil {
		s = &Slice{Key: key, Revenue: zero()}
		into[key] = s
	}
	s.Bookings++
	s.Revenue = s.Revenue.Add(amount)
}

func slices2(from map[string]*Slice, name string, keys []string) []map[string]any {
	out := make([]map[string]any, 0, len(keys))
	for _, key := range keys {
		s := from[key]
		if s == nil {
			s = &Slice{Key: key, Revenue: zero()}
		}
		out = append(out, map[string]any{name: key, "bookings": s.Bookings, "revenue": s.Revenue})
	}

	return out
}

func monthStart(d date.Date) date.Date {
	return date.Of(time.Date(d.Year, d.Month, 1, 0, 0, 0, 0, models.WIB))
}

func percent(part, whole int) float64 {
	if whole == 0 {
		return 0
	}

	return round(float64(part) / float64(whole) * 100)
}

func round(v float64) float64 {
	return math.Round(v*10) / 10
}

func zero() numeric.Decimal {
	return numeric.FromInt(0)
}
