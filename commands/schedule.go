package commands

import (
	"context"

	"go.laravel.com/schedule"

	"app/actions"
	"app/handlers/admintokens"
)

func Schedule(ctx context.Context, s *schedule.Schedule) {
	s.Command("inspire").Hourly()

	s.Call("expire-booking-holds", func(ctx context.Context) error {
		_, err := actions.ExpireStaleHolds(ctx)

		return err
	}).EveryMinute()

	s.Call("prune-idle-admin-tokens", admintokens.PruneIdle).Daily()

	s.Command("demo:reset").Hourly().When(DemoEnabled)
}
