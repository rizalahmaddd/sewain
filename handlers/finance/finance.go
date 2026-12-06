package finance

import (
	"cmp"
	"context"
	"math"
	"slices"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/model"
	"go.laravel.com/numeric"
	"go.laravel.com/web"

	"app/handlers/reports"
	"app/models"
)

type Kind string

const (
	Income  Kind = "income"
	Refund  Kind = "refund"
	Expense Kind = "expense"
)

// Entry is one line of the cash book. Amount is always positive; Kind says
// which way the money moved.
type Entry struct {
	On          date.Date
	Kind        Kind
	Reference   string
	Description string
	UnitID      *int64
	UnitName    string
	Method      string
	Category    models.ExpenseCategory
	Amount      numeric.Decimal
}

// Ledger lists the money that moved in the range: payments by the day they
// were verified, refunds by the day the booking was cancelled, and expenses.
func Ledger(ctx context.Context, from, to date.Date) ([]Entry, error) {
	start, end := from.In(models.WIB), to.AddDays(1).In(models.WIB)

	paid, err := model.Query[models.Booking]().With("unit").
		WhereNotNull("paid_at").
		WhereGe("paid_at", start).WhereLt("paid_at", end).
		Get(ctx)
	if err != nil {
		return nil, err
	}
	refunded, err := model.Query[models.Booking]().With("unit").
		WhereNotNull("refund_amount").
		WhereGe("cancelled_at", start).WhereLt("cancelled_at", end).
		Get(ctx)
	if err != nil {
		return nil, err
	}
	spent, err := model.Query[models.Expense]().With("unit").
		WhereGe("spent_on", from).WhereLe("spent_on", to).
		Get(ctx)
	if err != nil {
		return nil, err
	}

	var entries []Entry
	for _, b := range paid {
		method := "other"
		if b.PaymentMethod != nil {
			method = *b.PaymentMethod
		}
		entries = append(entries, bookingEntry(b, Income, date.Of(b.PaidAt.In(models.WIB)), method, b.TotalPrice))
	}
	for _, b := range refunded {
		if b.RefundAmount.IsZero() {
			continue
		}
		entries = append(entries, bookingEntry(b, Refund, date.Of(b.CancelledAt.In(models.WIB)), "", *b.RefundAmount))
	}
	for _, e := range spent {
		entry := Entry{On: e.SpentOn, Kind: Expense, Reference: string(e.Category), Description: e.Description, UnitID: e.UnitID, Category: e.Category, Amount: e.Amount}
		if e.Unit != nil {
			entry.UnitName = e.Unit.Name
		}
		entries = append(entries, entry)
	}
	slices.SortStableFunc(entries, func(a, b Entry) int {
		return cmp.Or(cmp.Compare(a.On.String(), b.On.String()), cmp.Compare(a.Kind, b.Kind))
	})

	return entries, nil
}

func bookingEntry(b models.Booking, kind Kind, on date.Date, method string, amount numeric.Decimal) Entry {
	entry := Entry{On: on, Kind: kind, Reference: b.Code, Description: b.CustomerName, UnitID: &b.UnitID, Method: method, Amount: amount}
	if b.Unit != nil {
		entry.UnitName = b.Unit.Name
	}

	return entry
}

type Summary struct {
	GrossIncome       numeric.Decimal `json:"gross_income"`
	Refunds           numeric.Decimal `json:"refunds"`
	NetIncome         numeric.Decimal `json:"net_income"`
	Expenses          numeric.Decimal `json:"expenses"`
	NetProfit         numeric.Decimal `json:"net_profit"`
	ProfitMargin      float64         `json:"profit_margin"`
	PreviousNetProfit numeric.Decimal `json:"previous_net_profit"`
	PaidBookings      int             `json:"paid_bookings"`
	ExpenseCount      int             `json:"expense_count"`
}

type Flow struct {
	Period   date.Date       `json:"period"`
	Income   numeric.Decimal `json:"income"`
	Refunds  numeric.Decimal `json:"refunds"`
	Expenses numeric.Decimal `json:"expenses"`
	Net      numeric.Decimal `json:"net"`
}

type CategoryTotal struct {
	Category models.ExpenseCategory `json:"category"`
	Total    numeric.Decimal        `json:"total"`
	Count    int                    `json:"count"`
}

type UnitProfit struct {
	UnitID      int64           `json:"unit_id"`
	Name        string          `json:"name"`
	PlateNumber string          `json:"plate_number"`
	Income      numeric.Decimal `json:"income"`
	Expenses    numeric.Decimal `json:"expenses"`
	Profit      numeric.Decimal `json:"profit"`
}

type MethodTotal struct {
	Method   string          `json:"method"`
	Total    numeric.Decimal `json:"total"`
	Bookings int             `json:"bookings"`
}

func Show(r *web.Request) *web.Response {
	from, to, fail := reports.Period(r)
	if fail != nil {
		return fail
	}
	entries, err := Ledger(r, from, to)
	if err != nil {
		return web.Fail(err)
	}
	units, err := model.Query[models.Unit]().OrderBy("name").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	days := from.DaysUntil(to) + 1
	monthly := days > 62
	var flows []Flow
	for d := from; !d.After(to); d = d.AddDays(1) {
		if monthly {
			d = monthStart(d)
			if len(flows) > 0 && flows[len(flows)-1].Period == d {
				continue
			}
		}
		flows = append(flows, Flow{Period: d, Income: zero(), Refunds: zero(), Expenses: zero(), Net: zero()})
	}

	summary := Summary{GrossIncome: zero(), Refunds: zero(), Expenses: zero()}
	categories := map[models.ExpenseCategory]*CategoryTotal{}
	for _, c := range models.ExpenseCategories {
		categories[c] = &CategoryTotal{Category: c, Total: zero()}
	}
	byUnit := map[int64]*UnitProfit{}
	for _, u := range units {
		byUnit[u.ID] = &UnitProfit{UnitID: u.ID, Name: u.Name, PlateNumber: u.PlateNumber, Income: zero(), Expenses: zero()}
	}
	methods := map[string]*MethodTotal{}
	for _, m := range []string{"transfer", "cash", "other"} {
		methods[m] = &MethodTotal{Method: m, Total: zero()}
	}
	general := zero()

	for _, e := range entries {
		key := e.On
		if monthly {
			key = monthStart(key)
		}
		flow := &flows[slices.IndexFunc(flows, func(f Flow) bool { return f.Period == key })]
		unit := (*UnitProfit)(nil)
		if e.UnitID != nil {
			unit = byUnit[*e.UnitID]
		}

		switch e.Kind {
		case Income:
			summary.GrossIncome = summary.GrossIncome.Add(e.Amount)
			summary.PaidBookings++
			flow.Income = flow.Income.Add(e.Amount)
			m := methods[e.Method]
			if m == nil {
				m = methods["other"]
			}
			m.Total = m.Total.Add(e.Amount)
			m.Bookings++
			if unit != nil {
				unit.Income = unit.Income.Add(e.Amount)
			}
		case Refund:
			summary.Refunds = summary.Refunds.Add(e.Amount)
			flow.Refunds = flow.Refunds.Add(e.Amount)
			if unit != nil {
				unit.Income = unit.Income.Sub(e.Amount)
			}
		case Expense:
			summary.Expenses = summary.Expenses.Add(e.Amount)
			summary.ExpenseCount++
			flow.Expenses = flow.Expenses.Add(e.Amount)
			categories[e.Category].Total = categories[e.Category].Total.Add(e.Amount)
			categories[e.Category].Count++
			if unit != nil {
				unit.Expenses = unit.Expenses.Add(e.Amount)
			} else {
				general = general.Add(e.Amount)
			}
		}
	}

	summary.NetIncome = summary.GrossIncome.Sub(summary.Refunds)
	summary.NetProfit = summary.NetIncome.Sub(summary.Expenses)
	if summary.NetIncome.Sign() > 0 {
		summary.ProfitMargin = math.Round(summary.NetProfit.Float64()/summary.NetIncome.Float64()*1000) / 10
	}
	if summary.PreviousNetProfit, err = netProfit(r, from.AddDays(-days), from.AddDays(-1)); err != nil {
		return web.Fail(err)
	}
	for i := range flows {
		flows[i].Net = flows[i].Income.Sub(flows[i].Refunds).Sub(flows[i].Expenses)
	}

	expenseTotals := make([]CategoryTotal, 0, len(categories))
	for _, c := range models.ExpenseCategories {
		if categories[c].Count > 0 {
			expenseTotals = append(expenseTotals, *categories[c])
		}
	}
	slices.SortStableFunc(expenseTotals, func(a, b CategoryTotal) int { return b.Total.Cmp(a.Total) })

	unitProfits := make([]UnitProfit, 0, len(byUnit))
	for _, u := range units {
		row := byUnit[u.ID]
		row.Profit = row.Income.Sub(row.Expenses)
		if u.IsActive || !row.Income.IsZero() || !row.Expenses.IsZero() {
			unitProfits = append(unitProfits, *row)
		}
	}
	slices.SortStableFunc(unitProfits, func(a, b UnitProfit) int { return b.Profit.Cmp(a.Profit) })

	return web.JSON(map[string]any{
		"from":                 from,
		"to":                   to,
		"group":                map[bool]string{true: "month", false: "day"}[monthly],
		"summary":              summary,
		"cashflow":             flows,
		"expenses_by_category": expenseTotals,
		"by_unit":              unitProfits,
		"general_expenses":     general,
		"income_by_method":     []MethodTotal{*methods["transfer"], *methods["cash"], *methods["other"]},
	})
}

func netProfit(ctx context.Context, from, to date.Date) (numeric.Decimal, error) {
	entries, err := Ledger(ctx, from, to)
	if err != nil {
		return zero(), err
	}
	net := zero()
	for _, e := range entries {
		if e.Kind == Income {
			net = net.Add(e.Amount)
		} else {
			net = net.Sub(e.Amount)
		}
	}

	return net, nil
}

func monthStart(d date.Date) date.Date {
	return date.Of(time.Date(d.Year, d.Month, 1, 0, 0, 0, 0, models.WIB))
}

func zero() numeric.Decimal {
	return numeric.FromInt(0)
}
