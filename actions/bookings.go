package actions

import (
	"context"
	"crypto/rand"
	"fmt"
	"math/big"
	"net/http"
	"slices"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/numeric"
	"go.laravel.com/web"

	"app/models"
)

var ErrUnitTaken = web.Errorf(http.StatusConflict, "Unit sudah dibooking orang lain di tanggal itu. Silakan pilih tanggal atau unit lain.")

type Reservation struct {
	UnitID            int64
	StartOn           date.Date
	EndOn             date.Date
	PickupTime        string
	ReturnTime        string
	CustomerName      string
	CustomerPhone     string
	CustomerEmail     *string
	IDNumber          *string
	IdentityPhotoPath *string
	Notes             *string
	AdminNote         *string
	Source            models.BookingSource
	Paid              bool
	PaymentMethod     *string
	By                *models.User
}

func Today(ctx context.Context) date.Date {
	return date.TodayIn(ctx, models.WIB)
}

func RentalDays(start, end date.Date) int {
	return start.DaysUntil(end) + 1
}

// Reserve creates a booking. Locking the unit row serializes concurrent
// reservations of the same unit, so two customers racing for the same dates
// can never both get it.
func Reserve(ctx context.Context, shop models.Shop, input Reservation) (models.Booking, error) {
	return db.TransactionValue(ctx, func(ctx context.Context) (models.Booking, error) {
		unit, err := model.Query[models.Unit]().
			WhereEq("id", input.UnitID).
			WhereEq("is_active", true).
			LockForUpdate().
			First(ctx)
		if err != nil {
			return models.Booking{}, err
		}

		taken, err := IsTaken(ctx, unit.ID, input.StartOn, input.EndOn)
		if err != nil {
			return models.Booking{}, err
		}
		if taken {
			return models.Booking{}, ErrUnitTaken
		}

		now := date.Now(ctx)
		days := RentalDays(input.StartOn, input.EndOn)
		booking := models.Booking{
			Code:              newBookingCode(),
			UnitID:            unit.ID,
			Status:            models.PendingPayment,
			Source:            input.Source,
			StartOn:           input.StartOn,
			EndOn:             input.EndOn,
			Days:              days,
			PickupTime:        input.PickupTime,
			ReturnTime:        input.ReturnTime,
			DailyPrice:        unit.DailyPrice,
			TotalPrice:        unit.DailyPrice.Mul(numeric.FromInt(int64(days))),
			CustomerName:      input.CustomerName,
			CustomerPhone:     input.CustomerPhone,
			CustomerEmail:     input.CustomerEmail,
			IDNumber:          input.IDNumber,
			IdentityPhotoPath: input.IdentityPhotoPath,
			Notes:             input.Notes,
			AdminNote:         input.AdminNote,
		}
		if input.Paid {
			booking.Status = models.Confirmed
			booking.PaidAt = &now
			booking.PaymentMethod = input.PaymentMethod
		} else {
			expiresAt := now.Add(shop.PaymentWindow())
			booking.ExpiresAt = &expiresAt
		}

		if err := model.Create(ctx, &booking); err != nil {
			return models.Booking{}, fmt.Errorf("create booking: %w", err)
		}
		if err := recordEvent(ctx, &booking, models.EventCreated, nil, input.By); err != nil {
			return models.Booking{}, err
		}
		if input.Paid {
			if err := recordEvent(ctx, &booking, models.EventConfirmed, nil, input.By); err != nil {
				return models.Booking{}, err
			}
		}

		booking.Unit = &unit
		if err := notifyBookingCreated(ctx, shop, booking); err != nil {
			return models.Booking{}, err
		}

		return booking, nil
	})
}

type Proof struct {
	Path       string
	SenderName string
	SenderBank string
}

func UploadProof(ctx context.Context, shop models.Shop, booking *models.Booking, proof Proof) error {
	return transition(ctx, booking, []models.BookingStatus{models.PendingPayment}, func(ctx context.Context, locked *models.Booking) error {
		err := model.Update(ctx, locked, db.Values{
			"status":                    models.WaitingVerification,
			"payment_proof_path":        proof.Path,
			"payment_sender_name":       proof.SenderName,
			"payment_sender_bank":       proof.SenderBank,
			"payment_proof_uploaded_at": date.Now(ctx),
			"expires_at":                nil,
		})
		if err != nil {
			return err
		}
		if err := recordEvent(ctx, locked, models.EventProofUploaded, nil, nil); err != nil {
			return err
		}

		return notifyProofUploaded(ctx, shop, *locked)
	})
}

func Verify(ctx context.Context, shop models.Shop, booking *models.Booking, method string, by *models.User) error {
	allowed := []models.BookingStatus{models.PendingPayment, models.WaitingVerification}

	return transition(ctx, booking, allowed, func(ctx context.Context, locked *models.Booking) error {
		err := model.Update(ctx, locked, db.Values{
			"status":           models.Confirmed,
			"paid_at":          date.Now(ctx),
			"payment_method":   method,
			"expires_at":       nil,
			"rejection_reason": nil,
		})
		if err != nil {
			return err
		}
		if err := recordEvent(ctx, locked, models.EventConfirmed, nil, by); err != nil {
			return err
		}

		return notifyCustomer(ctx, shop, *locked, models.EventConfirmed)
	})
}

func RejectProof(ctx context.Context, shop models.Shop, booking *models.Booking, reason string, by *models.User) error {
	return transition(ctx, booking, []models.BookingStatus{models.WaitingVerification}, func(ctx context.Context, locked *models.Booking) error {
		err := model.Update(ctx, locked, db.Values{
			"status":           models.PendingPayment,
			"rejection_reason": reason,
			"expires_at":       date.Now(ctx).Add(shop.PaymentWindow()),
		})
		if err != nil {
			return err
		}
		if err := recordEvent(ctx, locked, models.EventProofRejected, &reason, by); err != nil {
			return err
		}

		return notifyCustomer(ctx, shop, *locked, models.EventProofRejected)
	})
}

func PickUp(ctx context.Context, booking *models.Booking, by *models.User) error {
	return transition(ctx, booking, []models.BookingStatus{models.Confirmed}, func(ctx context.Context, locked *models.Booking) error {
		if err := model.Update(ctx, locked, db.Values{"status": models.Ongoing, "picked_up_at": date.Now(ctx)}); err != nil {
			return err
		}

		return recordEvent(ctx, locked, models.EventPickedUp, nil, by)
	})
}

func Return(ctx context.Context, booking *models.Booking, by *models.User) error {
	return transition(ctx, booking, []models.BookingStatus{models.Ongoing}, func(ctx context.Context, locked *models.Booking) error {
		if err := model.Update(ctx, locked, db.Values{"status": models.Completed, "returned_at": date.Now(ctx)}); err != nil {
			return err
		}

		return recordEvent(ctx, locked, models.EventReturned, nil, by)
	})
}

// Cancel cancels as the customer when by is nil, which only works before payment is verified.
// A refund only applies to a paid booking; whatever is not refunded stays as income.
func Cancel(ctx context.Context, shop models.Shop, booking *models.Booking, reason *string, refund *numeric.Decimal, by *models.User) error {
	allowed := []models.BookingStatus{models.PendingPayment, models.WaitingVerification}
	if by != nil {
		allowed = append(allowed, models.Confirmed, models.Ongoing)
	}

	return transition(ctx, booking, allowed, func(ctx context.Context, locked *models.Booking) error {
		err := model.Update(ctx, locked, db.Values{
			"status":        models.Cancelled,
			"cancelled_at":  date.Now(ctx),
			"cancel_reason": reason,
			"expires_at":    nil,
			"refund_amount": refundFor(locked, refund),
		})
		if err != nil {
			return err
		}
		if err := recordEvent(ctx, locked, models.EventCancelled, reason, by); err != nil {
			return err
		}
		if by == nil {
			return notifyAdmins(ctx, shop, *locked, models.EventCancelled)
		}

		return notifyCustomer(ctx, shop, *locked, models.EventCancelled)
	})
}

func refundFor(booking *models.Booking, refund *numeric.Decimal) *numeric.Decimal {
	if booking.PaidAt == nil || refund == nil {
		return nil
	}
	if refund.Cmp(booking.TotalPrice) > 0 {
		return &booking.TotalPrice
	}

	return refund
}

func SetAdminNote(ctx context.Context, booking *models.Booking, note *string) error {
	return model.Update(ctx, booking, db.Values{"admin_note": note})
}

func ExpireStaleHold(ctx context.Context, booking *models.Booking) error {
	if !booking.IsStaleHold(date.Now(ctx)) {
		return nil
	}

	return db.Transaction(ctx, func(ctx context.Context) error {
		if err := model.Update(ctx, booking, db.Values{"status": models.Expired}); err != nil {
			return err
		}

		return recordEvent(ctx, booking, models.EventExpired, nil, nil)
	})
}

func ExpireStaleHolds(ctx context.Context) (int, error) {
	stale, err := model.Query[models.Booking]().
		WhereEq("status", models.PendingPayment).
		WhereLe("expires_at", date.Now(ctx)).
		Get(ctx)
	if err != nil {
		return 0, err
	}

	for i := range stale {
		if err := ExpireStaleHold(ctx, &stale[i]); err != nil {
			return i, err
		}
	}

	return len(stale), nil
}

func LoadDetails(ctx context.Context, booking *models.Booking) error {
	unit, err := model.Find[models.Unit](ctx, booking.UnitID)
	if err != nil {
		return err
	}
	if err := unit.LoadPhotoURL(ctx); err != nil {
		return err
	}
	booking.Unit = &unit

	events, err := model.Query[models.BookingEvent]().
		With("user").
		WhereEq("booking_id", booking.ID).
		OrderBy("id").
		Get(ctx)
	if err != nil {
		return err
	}
	for i := range events {
		events[i].Fill()
	}
	booking.Events = events

	return nil
}

func transition(ctx context.Context, booking *models.Booking, allowed []models.BookingStatus, apply func(context.Context, *models.Booking) error) error {
	if err := ExpireStaleHold(ctx, booking); err != nil {
		return err
	}

	return db.Transaction(ctx, func(ctx context.Context) error {
		locked, err := model.Query[models.Booking]().WhereEq("id", booking.ID).LockForUpdate().First(ctx)
		if err != nil {
			return err
		}
		if !slices.Contains(allowed, locked.Status) || locked.IsStaleHold(date.Now(ctx)) {
			*booking = locked

			return web.Errorf(http.StatusConflict, "Aksi ini tidak bisa dilakukan saat status booking %s.", StatusLabel(locked.Status))
		}

		if err := apply(ctx, &locked); err != nil {
			return err
		}
		*booking = locked

		return nil
	})
}

func recordEvent(ctx context.Context, booking *models.Booking, kind models.EventType, note *string, by *models.User) error {
	event := models.BookingEvent{BookingID: booking.ID, Type: kind, Note: note}
	if by != nil {
		event.UserID = &by.ID
	}

	return model.Create(ctx, &event)
}

var statusLabels = map[models.BookingStatus]string{
	models.PendingPayment:      "Menunggu Pembayaran",
	models.WaitingVerification: "Menunggu Verifikasi",
	models.Confirmed:           "Terkonfirmasi",
	models.Ongoing:             "Sedang Disewa",
	models.Completed:           "Selesai",
	models.Cancelled:           "Dibatalkan",
	models.Expired:             "Kedaluwarsa",
}

func StatusLabel(status models.BookingStatus) string {
	return statusLabels[status]
}

const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

func newBookingCode() string {
	code := make([]byte, 8)
	for i := range code {
		n, err := rand.Int(rand.Reader, big.NewInt(int64(len(codeAlphabet))))
		if err != nil {
			panic(err)
		}
		code[i] = codeAlphabet[n.Int64()]
	}

	return "BK-" + string(code)
}
