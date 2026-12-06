package calendar

import (
	"time"

	"go.laravel.com/date"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type Month struct {
	Month string `json:"month"`
}

var shownStatuses = []models.BookingStatus{models.WaitingVerification, models.Confirmed, models.Ongoing, models.Completed}

func Show(r *web.Request) *web.Response {
	var query Month
	if err := r.QueryInto(&query); err != nil {
		return web.Fail(err)
	}

	month, err := time.Parse("2006-01", query.Month)
	if err != nil {
		month, _ = time.Parse("2006-01", actions.Today(r).Format("2006-01"))
	}
	start := date.Of(month)
	end := start.AddMonths(1).AddDays(-1)

	units, err := model.Query[models.Unit]().OrderByDesc("is_active").OrderBy("category").OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}
	if err := models.LoadPhotoURLs(r, units); err != nil {
		return web.Fail(err)
	}

	now := date.Now(r)
	bookings, err := model.Query[models.Booking]().
		WhereGroup(func(q *model.Builder[models.Booking]) *model.Builder[models.Booking] {
			return q.WhereIn("status", shownStatuses).OrWhereGroup(func(q *model.Builder[models.Booking]) *model.Builder[models.Booking] {
				return q.WhereEq("status", models.PendingPayment).WhereGt("expires_at", now)
			})
		}).
		WhereLe("start_on", end).
		WhereGe("end_on", start).
		OrderBy("start_on").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	blocks, err := model.Query[models.Block]().WhereLe("start_on", end).WhereGe("end_on", start).OrderBy("start_on").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{
		"month":    start.Format("2006-01"),
		"units":    units,
		"bookings": bookings,
		"blocks":   blocks,
	})
}
