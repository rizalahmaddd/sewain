package actions

import (
	"context"
	"fmt"
	"net/http"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/numeric"
	"go.laravel.com/validation"
	"go.laravel.com/web"

	"app/models"
)

const MaxRentalDays = 60

type UnitAvailability struct {
	models.Unit
	Available  bool            `json:"available"`
	TotalPrice numeric.Decimal `json:"total_price"`
}

type Period struct {
	StartOn date.Date `json:"start_on"`
	EndOn   date.Date `json:"end_on"`
}

// CheckPeriod applies the date rules in WIB, which validation's TodayOrAfter
// can't do because it compares against today in UTC...
func CheckPeriod(ctx context.Context, start, end date.Date) validation.Errors {
	var invalid validation.Errors
	if start.Before(Today(ctx)) {
		invalid.Add("start_on", "Tanggal mulai tidak boleh sebelum hari ini.")
	}
	if end.Before(start) {
		invalid.Add("end_on", "Tanggal selesai harus sama atau setelah tanggal mulai.")
	} else if RentalDays(start, end) > MaxRentalDays {
		invalid.Add("end_on", fmt.Sprintf("Maksimal sewa %d hari per booking.", MaxRentalDays))
	}

	return invalid
}

func CheckHours(shop models.Shop, pickup, ret string) validation.Errors {
	var invalid validation.Errors
	message := fmt.Sprintf("Pilih jam antara %s dan %s.", shop.OpenTime, shop.CloseTime)
	if !shop.IsOpenAt(pickup) {
		invalid.Add("pickup_time", message)
	}
	if !shop.IsOpenAt(ret) {
		invalid.Add("return_time", message)
	}

	return invalid
}

func Availability(ctx context.Context, start, end date.Date) ([]UnitAvailability, error) {
	units, err := model.Query[models.Unit]().WhereEq("is_active", true).OrderBy("daily_price").OrderBy("id").Get(ctx)
	if err != nil {
		return nil, fmt.Errorf("load units: %w", err)
	}
	if err := models.LoadPhotoURLs(ctx, units); err != nil {
		return nil, err
	}

	taken, err := takenUnitIDs(ctx, start, end)
	if err != nil {
		return nil, err
	}

	days := numeric.FromInt(int64(RentalDays(start, end)))
	result := make([]UnitAvailability, 0, len(units))
	for _, unit := range units {
		result = append(result, UnitAvailability{
			Unit:       unit,
			Available:  !taken[unit.ID],
			TotalPrice: unit.DailyPrice.Mul(days),
		})
	}

	return result, nil
}

func IsTaken(ctx context.Context, unitID int64, start, end date.Date) (bool, error) {
	booked, err := overlappingBookings(ctx, start, end).WhereEq("unit_id", unitID).Exists(ctx)
	if err != nil || booked {
		return booked, err
	}

	return overlappingBlocks(start, end).WhereEq("unit_id", unitID).Exists(ctx)
}

func UnitCalendar(ctx context.Context, unitID int64, from, to date.Date) ([]Period, error) {
	bookings, err := overlappingBookings(ctx, from, to).WhereEq("unit_id", unitID).OrderBy("start_on").Get(ctx)
	if err != nil {
		return nil, err
	}
	blocks, err := overlappingBlocks(from, to).WhereEq("unit_id", unitID).OrderBy("start_on").Get(ctx)
	if err != nil {
		return nil, err
	}

	periods := make([]Period, 0, len(bookings)+len(blocks))
	for _, b := range bookings {
		periods = append(periods, Period{StartOn: b.StartOn, EndOn: b.EndOn})
	}
	for _, b := range blocks {
		periods = append(periods, Period{StartOn: b.StartOn, EndOn: b.EndOn})
	}

	return periods, nil
}

func AddBlock(ctx context.Context, block *models.Block) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		if _, err := model.Query[models.Unit]().WhereEq("id", block.UnitID).LockForUpdate().First(ctx); err != nil {
			return err
		}

		booked, err := overlappingBookings(ctx, block.StartOn, block.EndOn).WhereEq("unit_id", block.UnitID).Exists(ctx)
		if err != nil {
			return err
		}
		if booked {
			return web.Errorf(http.StatusConflict, "Sudah ada booking aktif di tanggal itu. Batalkan atau pindahkan booking dulu.")
		}

		return model.Create(ctx, block)
	})
}

func takenUnitIDs(ctx context.Context, start, end date.Date) (map[int64]bool, error) {
	booked, err := overlappingBookings(ctx, start, end).Pluck[int64](ctx, "unit_id")
	if err != nil {
		return nil, fmt.Errorf("load booked units: %w", err)
	}
	blocked, err := overlappingBlocks(start, end).Pluck[int64](ctx, "unit_id")
	if err != nil {
		return nil, fmt.Errorf("load blocked units: %w", err)
	}

	taken := make(map[int64]bool, len(booked)+len(blocked))
	for _, id := range append(booked, blocked...) {
		taken[id] = true
	}

	return taken, nil
}

func overlappingBookings(ctx context.Context, start, end date.Date) *model.Builder[models.Booking] {
	return models.BlockingBookings(ctx).WhereLe("start_on", end).WhereGe("end_on", start)
}

func overlappingBlocks(start, end date.Date) *model.Builder[models.Block] {
	return model.Query[models.Block]().WhereLe("start_on", end).WhereGe("end_on", start)
}
