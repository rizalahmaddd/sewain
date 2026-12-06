package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createCustomerBlacklistsTable(ctx context.Context) error {
	return schema.Create(ctx, "customer_blacklists", func(table *schema.Blueprint) {
		table.ID()
		table.String("phone").Length(20).Unique()
		table.String("id_number").Length(16).Nullable().Index()
		table.String("reason").Length(500)
		table.ForeignID("user_id").Nullable().Constrained().NullOnDelete()
		table.Timestamps()
	})
}
