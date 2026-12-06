package unitcalendars

import (
	"go.laravel.com/date"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type Range struct {
	From date.Date `json:"from"`
	To   date.Date `json:"to"`
}

func Show(r *web.Request) *web.Response {
	unit, err := model.FromRoute[models.Unit](r, "unit")
	if err != nil {
		return web.Fail(err)
	}

	today := actions.Today(r)
	window := Range{From: today, To: today.AddDays(62)}
	if err := r.QueryInto(&window); err != nil {
		return web.Fail(err)
	}
	if window.To.Before(window.From) || window.From.DaysUntil(window.To) > 92 {
		return web.Invalid("to", "Rentang tanggal maksimal 92 hari.")
	}

	periods, err := actions.UnitCalendar(r, unit.ID, window.From, window.To)
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"unavailable": periods})
}
