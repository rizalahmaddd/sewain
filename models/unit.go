package models

import (
	"context"
	"time"

	"go.laravel.com/numeric"
	"go.laravel.com/storage"
)

type UnitCategory string

const (
	Car       UnitCategory = "mobil"
	Motorbike UnitCategory = "motor"
)

type Transmission string

const (
	Manual    Transmission = "manual"
	Automatic Transmission = "matic"
)

type Unit struct {
	ID            int64           `json:"id"`
	Name          string          `json:"name"`
	Category      UnitCategory    `json:"category"`
	PlateNumber   string          `json:"plate_number"`
	Transmission  Transmission    `json:"transmission"`
	Seats         int             `json:"seats"`
	Year          int             `json:"year"`
	Description   string          `json:"description"`
	DailyPrice    numeric.Decimal `json:"daily_price"`
	PhotoPath     *string         `json:"-"`
	PhotoURL      *string         `json:"photo_url" db:"-"`
	IsActive      bool            `json:"is_active"`
	BookingsCount *int64          `json:"bookings_count,omitempty" db:"-"`
	CreatedAt     time.Time       `json:"-"`
	UpdatedAt     time.Time       `json:"-"`
}

func (u *Unit) LoadPhotoURL(ctx context.Context) error {
	if u.PhotoPath == nil {
		u.PhotoURL = nil

		return nil
	}

	url, err := storage.Use("public").URL(ctx, *u.PhotoPath)
	if err != nil {
		return err
	}
	u.PhotoURL = &url

	return nil
}

func LoadPhotoURLs(ctx context.Context, units []Unit) error {
	for i := range units {
		if err := units[i].LoadPhotoURL(ctx); err != nil {
			return err
		}
	}

	return nil
}
