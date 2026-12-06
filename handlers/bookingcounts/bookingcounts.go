package bookingcounts

import (
	"go.laravel.com/db"
	"go.laravel.com/web"
)

type statusCount struct {
	Status string
	Total  int64
}

func Index(r *web.Request) *web.Response {
	rows, err := db.Table("bookings").Select("status").SelectRaw("count(*) as total").GroupBy("status").Get[statusCount](r)
	if err != nil {
		return web.Fail(err)
	}

	counts := map[string]int64{
		"all": 0, "pending_payment": 0, "waiting_verification": 0, "confirmed": 0,
		"ongoing": 0, "completed": 0, "cancelled": 0, "expired": 0,
	}
	for _, row := range rows {
		counts[row.Status] = row.Total
		counts["all"] += row.Total
	}

	return web.JSON(counts)
}
