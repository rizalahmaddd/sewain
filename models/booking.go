package models

import (
	"context"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/model"
	"go.laravel.com/numeric"
)

type BookingStatus string

const (
	PendingPayment      BookingStatus = "pending_payment"
	WaitingVerification BookingStatus = "waiting_verification"
	Confirmed           BookingStatus = "confirmed"
	Ongoing             BookingStatus = "ongoing"
	Completed           BookingStatus = "completed"
	Cancelled           BookingStatus = "cancelled"
	Expired             BookingStatus = "expired"
)

type BookingSource string

const (
	Online BookingSource = "online"
	Walkin BookingSource = "manual"
)

type Booking struct {
	ID                     int64            `json:"-"`
	Code                   string           `json:"code"`
	UnitID                 int64            `json:"unit_id"`
	Status                 BookingStatus    `json:"status"`
	Source                 BookingSource    `json:"source"`
	StartOn                date.Date        `json:"start_on"`
	EndOn                  date.Date        `json:"end_on"`
	Days                   int              `json:"days"`
	PickupTime             string           `json:"pickup_time"`
	ReturnTime             string           `json:"return_time"`
	DailyPrice             numeric.Decimal  `json:"daily_price"`
	TotalPrice             numeric.Decimal  `json:"total_price"`
	CustomerName           string           `json:"customer_name"`
	CustomerPhone          string           `json:"customer_phone"`
	CustomerEmail          *string          `json:"customer_email"`
	IDNumber               *string          `json:"-" db:"id_number"`
	IdentityPhotoPath      *string          `json:"-"`
	Notes                  *string          `json:"notes"`
	AdminNote              *string          `json:"-"`
	ExpiresAt              *time.Time       `json:"expires_at"`
	PaymentProofPath       *string          `json:"-"`
	PaymentSenderName      *string          `json:"-"`
	PaymentSenderBank      *string          `json:"-"`
	PaymentProofUploadedAt *time.Time       `json:"payment_proof_uploaded_at"`
	PaymentMethod          *string          `json:"payment_method"`
	PaidAt                 *time.Time       `json:"paid_at"`
	PickedUpAt             *time.Time       `json:"picked_up_at"`
	ReturnedAt             *time.Time       `json:"returned_at"`
	CancelledAt            *time.Time       `json:"cancelled_at"`
	CancelReason           *string          `json:"cancel_reason"`
	RejectionReason        *string          `json:"rejection_reason"`
	RefundAmount           *numeric.Decimal `json:"refund_amount"`
	CreatedAt              time.Time        `json:"created_at"`
	UpdatedAt              time.Time        `json:"-"`

	Unit   *Unit          `json:"unit,omitzero" model:"belongs_to"`
	Events []BookingEvent `json:"events,omitzero" model:"has_many"`
}

func (Booking) RouteKeyName() string { return "code" }

func (b *Booking) IsStaleHold(now time.Time) bool {
	return b.Status == PendingPayment && b.ExpiresAt != nil && !b.ExpiresAt.After(now)
}

func (b *Booking) IsCancellableByCustomer() bool {
	return b.Status == PendingPayment || b.Status == WaitingVerification
}

func (b *Booking) IsCancellableByAdmin() bool {
	return b.Status != Completed && b.Status != Cancelled && b.Status != Expired
}

// BlockingBookings matches the bookings that occupy a unit's dates. An unpaid
// hold stops blocking once it expires, even before the sweep marks it expired.
func BlockingBookings(ctx context.Context) *model.Builder[Booking] {
	now := date.Now(ctx)

	return model.Query[Booking]().WhereGroup(func(q *model.Builder[Booking]) *model.Builder[Booking] {
		return q.WhereIn("status", []BookingStatus{WaitingVerification, Confirmed, Ongoing}).
			OrWhereGroup(func(q *model.Builder[Booking]) *model.Builder[Booking] {
				return q.WhereEq("status", PendingPayment).WhereGt("expires_at", now)
			})
	})
}

type EventType string

const (
	EventCreated       EventType = "created"
	EventProofUploaded EventType = "proof_uploaded"
	EventProofRejected EventType = "proof_rejected"
	EventConfirmed     EventType = "confirmed"
	EventPickedUp      EventType = "picked_up"
	EventReturned      EventType = "returned"
	EventCancelled     EventType = "cancelled"
	EventExpired       EventType = "expired"
	EventNote          EventType = "note"
)

var eventLabels = map[EventType]string{
	EventCreated:       "Booking dibuat",
	EventProofUploaded: "Bukti transfer diunggah",
	EventProofRejected: "Bukti transfer ditolak",
	EventConfirmed:     "Pembayaran terverifikasi, jadwal terkunci",
	EventPickedUp:      "Unit diambil",
	EventReturned:      "Unit dikembalikan",
	EventCancelled:     "Booking dibatalkan",
	EventExpired:       "Batas waktu pembayaran habis",
	EventNote:          "Catatan",
}

type BookingEvent struct {
	ID        int64     `json:"-"`
	BookingID int64     `json:"-"`
	Type      EventType `json:"type"`
	Label     string    `json:"label" db:"-"`
	Note      *string   `json:"note"`
	UserID    *int64    `json:"-"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"-"`

	User *User `json:"-" model:"belongs_to"`
}

func (e *BookingEvent) Fill() {
	e.Label = eventLabels[e.Type]
}
