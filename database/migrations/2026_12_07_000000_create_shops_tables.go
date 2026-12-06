package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createShopsTables(ctx context.Context) error {
	tables := []struct {
		name   string
		define func(*schema.Blueprint)
	}{
		{"shops", func(table *schema.Blueprint) {
			table.ID()
			table.String("name")
			table.String("tagline")
			table.Text("description")
			table.String("whatsapp").Length(20)
			table.String("email")
			table.String("address")
			table.String("maps_url").Length(500)
			table.String("open_time").Length(5)
			table.String("close_time").Length(5)
			table.Integer("payment_window_minutes")
			table.JSONB("bank_accounts")
			table.Text("terms")
			table.Text("pickup_instructions")
			table.String("logo_path").Nullable()
			table.Timestamps()
		}},
		{"api_tokens", func(table *schema.Blueprint) {
			table.ID()
			table.ForeignID("user_id").Constrained().CascadeOnDelete()
			table.String("token_hash").Length(64).Unique()
			table.Timestamp("last_used_at").Nullable()
			table.Timestamps()
		}},
		{"units", func(table *schema.Blueprint) {
			table.ID()
			table.String("name")
			table.Enum("category", "mobil", "motor")
			table.String("plate_number").Length(20)
			table.Enum("transmission", "manual", "matic")
			table.Integer("seats")
			table.Integer("year")
			table.Text("description")
			table.Decimal("daily_price", 12, 2)
			table.String("photo_path").Nullable()
			table.Boolean("is_active")
			table.Timestamps()
		}},
		{"bookings", func(table *schema.Blueprint) {
			table.ID()
			table.String("code").Length(16).Unique()
			table.ForeignID("unit_id").Constrained()
			table.Enum("status", "pending_payment", "waiting_verification", "confirmed", "ongoing", "completed", "cancelled", "expired")
			table.Enum("source", "online", "manual")
			table.Date("start_on")
			table.Date("end_on")
			table.Integer("days")
			table.String("pickup_time").Length(5)
			table.String("return_time").Length(5)
			table.Decimal("daily_price", 12, 2)
			table.Decimal("total_price", 14, 2)
			table.String("customer_name")
			table.String("customer_phone").Length(20)
			table.String("customer_email").Nullable()
			table.String("id_number").Length(16).Nullable()
			table.String("identity_photo_path").Nullable()
			table.Text("notes").Nullable()
			table.Text("admin_note").Nullable()
			table.Timestamp("expires_at").Nullable()
			table.String("payment_proof_path").Nullable()
			table.String("payment_sender_name").Nullable()
			table.String("payment_sender_bank").Nullable()
			table.Timestamp("payment_proof_uploaded_at").Nullable()
			table.String("payment_method").Length(20).Nullable()
			table.Timestamp("paid_at").Nullable()
			table.Timestamp("picked_up_at").Nullable()
			table.Timestamp("returned_at").Nullable()
			table.Timestamp("cancelled_at").Nullable()
			table.String("cancel_reason").Length(500).Nullable()
			table.String("rejection_reason").Length(500).Nullable()
			table.Timestamps()

			table.Index("unit_id", "start_on", "end_on")
			table.Index("status")
		}},
		{"booking_events", func(table *schema.Blueprint) {
			table.ID()
			table.ForeignID("booking_id").Constrained().CascadeOnDelete()
			table.String("type").Length(30)
			table.Text("note").Nullable()
			table.ForeignID("user_id").Nullable().Constrained().NullOnDelete()
			table.Timestamps()
		}},
		{"blocks", func(table *schema.Blueprint) {
			table.ID()
			table.ForeignID("unit_id").Constrained().CascadeOnDelete()
			table.Date("start_on")
			table.Date("end_on")
			table.String("reason")
			table.ForeignID("user_id").Nullable().Constrained().NullOnDelete()
			table.Timestamps()
		}},
	}

	for _, t := range tables {
		if err := schema.Create(ctx, t.name, t.define); err != nil {
			return err
		}
	}

	return nil
}
