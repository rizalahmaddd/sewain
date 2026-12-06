package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createExpensesTable(ctx context.Context) error {
	err := schema.Create(ctx, "expenses", func(table *schema.Blueprint) {
		table.ID()
		table.Date("spent_on").Index()
		table.String("category").Length(30)
		table.ForeignID("unit_id").Nullable().Constrained().NullOnDelete()
		table.Decimal("amount", 14, 2)
		table.String("description").Length(500)
		table.String("receipt_path").Nullable()
		table.ForeignID("user_id").Nullable().Constrained().NullOnDelete()
		table.Timestamps()
	})
	if err != nil {
		return err
	}

	return schema.Alter(ctx, "bookings", func(table *schema.Blueprint) {
		table.Decimal("refund_amount", 14, 2).Nullable()
	})
}
