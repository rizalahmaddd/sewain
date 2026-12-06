package activities

import (
	"strings"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/pagination"
	"go.laravel.com/web"

	"app/models"
)

type Filters struct {
	Type   string     `json:"type"`
	UserID *int64     `json:"user_id"`
	From   *date.Date `json:"from"`
	To     *date.Date `json:"to"`
	Q      string     `json:"q"`
}

type row struct {
	ID            int64
	Type          models.EventType
	Note          *string
	CreatedAt     time.Time
	UserID        *int64
	UserName      *string
	BookingCode   string
	CustomerName  string
	BookingStatus models.BookingStatus
	UnitID        int64
	UnitName      string
}

type Ref struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
}

type BookingRef struct {
	Code         string               `json:"code"`
	CustomerName string               `json:"customer_name"`
	Status       models.BookingStatus `json:"status"`
}

type Activity struct {
	ID        int64            `json:"id"`
	Type      models.EventType `json:"type"`
	Label     string           `json:"label"`
	Note      *string          `json:"note"`
	CreatedAt time.Time        `json:"created_at"`
	User      *Ref             `json:"user"`
	Booking   BookingRef       `json:"booking"`
	Unit      Ref              `json:"unit"`
}

const perPage = 30

func Index(r *web.Request) *web.Response {
	var filters Filters
	if err := r.QueryInto(&filters); err != nil {
		return web.Fail(err)
	}

	where := []string{"true"}
	var args []any
	if filters.Type != "" {
		where = append(where, "e.type = ?")
		args = append(args, filters.Type)
	}
	if filters.UserID != nil {
		where = append(where, "e.user_id = ?")
		args = append(args, *filters.UserID)
	}
	if filters.From != nil {
		where = append(where, "e.created_at >= ?")
		args = append(args, filters.From.In(models.WIB))
	}
	if filters.To != nil {
		where = append(where, "e.created_at < ?")
		args = append(args, filters.To.AddDays(1).In(models.WIB))
	}
	if q := strings.TrimSpace(filters.Q); q != "" {
		where = append(where, "(lower(b.code) like lower(?) or lower(b.customer_name) like lower(?))")
		args = append(args, "%"+q+"%", "%"+q+"%")
	}

	from := ` from booking_events e
		join bookings b on b.id = e.booking_id
		join units u on u.id = b.unit_id
		left join users usr on usr.id = e.user_id
		where ` + strings.Join(where, " and ")

	total, err := db.SelectOne[int](r, "select count(*)"+from, args...)
	if err != nil {
		return web.Fail(err)
	}
	page := r.Page(perPage)
	rows, err := db.Select[row](r, `select e.id, e.type, e.note, e.created_at, e.user_id, usr.name as user_name,
		b.code as booking_code, b.customer_name, b.status as booking_status, u.id as unit_id, u.name as unit_name`+
		from+" order by e.created_at desc, e.id desc limit ? offset ?", append(args, perPage, page.Offset())...)
	if err != nil {
		return web.Fail(err)
	}

	items := make([]Activity, 0, len(rows))
	for _, row := range rows {
		event := models.BookingEvent{Type: row.Type}
		event.Fill()
		activity := Activity{
			ID: row.ID, Type: row.Type, Label: event.Label, Note: row.Note, CreatedAt: row.CreatedAt,
			Booking: BookingRef{Code: row.BookingCode, CustomerName: row.CustomerName, Status: row.BookingStatus},
			Unit:    Ref{ID: row.UnitID, Name: row.UnitName},
		}
		if row.UserID != nil && row.UserName != nil {
			activity.User = &Ref{ID: *row.UserID, Name: *row.UserName}
		}
		items = append(items, activity)
	}

	return web.JSON(pagination.New(items, total, page))
}
