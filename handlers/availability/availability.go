package availability

import (
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
)

type Query struct {
	actions.Period
}

func (f *Query) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.StartOn, rule.Required),
		rule.Field(&f.EndOn, rule.Required),
	)
}

func Index(r *web.Request) *web.Response {
	query, err := r.Query[Query]()
	if err != nil {
		return web.Fail(err)
	}
	if invalid := actions.CheckPeriod(r, query.StartOn, query.EndOn); len(invalid) > 0 {
		return web.InvalidErrors(invalid)
	}

	units, err := actions.Availability(r, query.StartOn, query.EndOn)
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{
		"start_on": query.StartOn,
		"end_on":   query.EndOn,
		"days":     actions.RentalDays(query.StartOn, query.EndOn),
		"units":    units,
	})
}
