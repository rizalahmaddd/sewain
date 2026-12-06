package customers

import (
	"context"
	"strings"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/numeric"
	"go.laravel.com/pagination"
	"go.laravel.com/web"

	"app/models"
)

type Customer struct {
	Phone           string          `json:"phone"`
	Name            string          `json:"name"`
	Email           *string         `json:"email"`
	Bookings        int             `json:"bookings"`
	Paid            int             `json:"paid"`
	Completed       int             `json:"completed"`
	Cancelled       int             `json:"cancelled"`
	TotalSpent      numeric.Decimal `json:"total_spent"`
	FirstBookingAt  time.Time       `json:"first_booking_at"`
	LastBookingAt   time.Time       `json:"last_booking_at"`
	Blacklisted     bool            `json:"blacklisted"`
	BlacklistReason *string         `json:"blacklist_reason"`
}

const customersSQL = `with keyed as (
	select ` + models.PhoneKey + ` as phone, status, total_price, created_at, customer_name, customer_email
	from bookings
), ranked as (
	select keyed.*,
		row_number() over (partition by phone order by created_at desc) as name_rank,
		row_number() over (partition by phone order by case when customer_email is null then 1 else 0 end, created_at desc) as email_rank
	from keyed
), agg as (
	select phone,
		count(*) as bookings,
		count(case when status in ('confirmed', 'ongoing', 'completed') then 1 end) as paid,
		count(case when status = 'completed' then 1 end) as completed,
		count(case when status in ('cancelled', 'expired') then 1 end) as cancelled,
		coalesce(sum(case when status in ('confirmed', 'ongoing', 'completed') then total_price end), 0) as total_spent,
		min(created_at) as first_booking_at,
		max(created_at) as last_booking_at,
		max(case when name_rank = 1 then customer_name end) as name,
		max(case when email_rank = 1 then customer_email end) as email
	from ranked
	group by phone
)
select agg.*, cb.id is not null as blacklisted, cb.reason as blacklist_reason
from agg left join customer_blacklists cb on cb.phone = agg.phone`

type Filters struct {
	Q      string `json:"q"`
	Filter string `json:"filter"`
	Sort   string `json:"sort"`
}

var orders = map[string]string{
	"recent":   "last_booking_at desc",
	"spent":    "total_spent desc, last_booking_at desc",
	"bookings": "bookings desc, last_booking_at desc",
}

func Index(r *web.Request) *web.Response {
	var filters Filters
	if err := r.QueryInto(&filters); err != nil {
		return web.Fail(err)
	}

	var where []string
	var args []any
	if q := strings.TrimSpace(filters.Q); q != "" {
		cond := "lower(agg.name) like lower(?)"
		args = append(args, "%"+q+"%")
		if digits := models.NormalizePhone(q); digits != "" {
			cond += " or agg.phone like ?"
			args = append(args, "%"+digits+"%")
		}
		where = append(where, "("+cond+")")
	}
	switch filters.Filter {
	case "repeat":
		where = append(where, "agg.paid >= 2")
	case "blacklisted":
		where = append(where, "cb.id is not null")
	}
	order, ok := orders[filters.Sort]
	if !ok {
		order = orders["recent"]
	}

	sql := customersSQL
	if len(where) > 0 {
		sql += " where " + strings.Join(where, " and ")
	}

	total, err := db.SelectOne[int](r, "select count(*) from ("+sql+") c", args...)
	if err != nil {
		return web.Fail(err)
	}
	page := r.Page(20)
	rows, err := db.Select[Customer](r, sql+" order by "+order+" limit ? offset ?", append(args, 20, page.Offset())...)
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(pagination.New(rows, total, page))
}

type Profile struct {
	Customer
	IDNumberMasked *string    `json:"id_number_masked"`
	BlacklistedAt  *time.Time `json:"blacklisted_at"`
	BlacklistedBy  *string    `json:"blacklisted_by"`
}

func Show(r *web.Request) *web.Response {
	profile, err := Find(r, r.PathValue("phone"))
	if err != nil {
		return web.Fail(err)
	}

	history, err := model.Query[models.Booking]().With("unit").
		WhereRaw(models.PhoneKey+" = ?", profile.Phone).
		OrderByDesc("created_at").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"customer": profile, "bookings": history})
}

func Find(ctx context.Context, phone string) (Profile, error) {
	phone = models.NormalizePhone(phone)
	customer, err := db.SelectOne[Customer](ctx, customersSQL+" where agg.phone = ?", phone)
	if err != nil {
		return Profile{}, err
	}

	profile := Profile{Customer: customer}
	idNumber, err := LatestIDNumber(ctx, phone)
	if err != nil {
		return profile, err
	}
	if idNumber != nil && len(*idNumber) == 16 {
		masked := (*idNumber)[:4] + strings.Repeat("•", 8) + (*idNumber)[12:]
		profile.IDNumberMasked = &masked
	}

	entries, err := model.Query[models.CustomerBlacklist]().With("user").WhereEq("phone", phone).Limit(1).Get(ctx)
	if err != nil {
		return profile, err
	}
	if len(entries) > 0 {
		profile.BlacklistedAt = &entries[0].CreatedAt
		if entries[0].User != nil {
			profile.BlacklistedBy = &entries[0].User.Name
		}
	}

	return profile, nil
}

func LatestIDNumber(ctx context.Context, phone string) (*string, error) {
	numbers, err := db.Select[string](ctx, "select id_number from bookings where "+models.PhoneKey+
		" = ? and id_number is not null order by created_at desc limit 1", phone)
	if err != nil || len(numbers) == 0 {
		return nil, err
	}

	return &numbers[0], nil
}
