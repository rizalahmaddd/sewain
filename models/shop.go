package models

import (
	"context"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/storage"
)

var WIB = time.FixedZone("WIB", 7*60*60)

type BankAccount struct {
	Bank          string `json:"bank"`
	AccountNumber string `json:"account_number"`
	AccountName   string `json:"account_name"`
}

type Shop struct {
	ID                   int64                  `json:"-"`
	Name                 string                 `json:"name"`
	Tagline              string                 `json:"tagline"`
	Description          string                 `json:"description"`
	Whatsapp             string                 `json:"whatsapp"`
	Email                string                 `json:"email"`
	Address              string                 `json:"address"`
	MapsURL              string                 `json:"maps_url" db:"maps_url"`
	OpenTime             string                 `json:"open_time"`
	CloseTime            string                 `json:"close_time"`
	PaymentWindowMinutes int                    `json:"payment_window_minutes"`
	BankAccounts         db.JSON[[]BankAccount] `json:"bank_accounts"`
	Terms                string                 `json:"terms"`
	PickupInstructions   string                 `json:"pickup_instructions"`
	LogoPath             *string                `json:"-"`
	LogoURL              *string                `json:"logo_url" db:"-"`
	CreatedAt            time.Time              `json:"-"`
	UpdatedAt            time.Time              `json:"-"`
}

func CurrentShop(ctx context.Context) (Shop, error) {
	shop, err := model.Query[Shop]().OrderBy("id").First(ctx)
	if err != nil {
		return shop, err
	}

	if shop.LogoPath != nil {
		url, err := storage.Use("public").URL(ctx, *shop.LogoPath)
		if err != nil {
			return shop, err
		}
		shop.LogoURL = &url
	}

	return shop, nil
}

func (s Shop) PaymentWindow() time.Duration {
	return time.Duration(s.PaymentWindowMinutes) * time.Minute
}

func (s Shop) IsOpenAt(clock string) bool {
	return clock >= s.OpenTime && clock <= s.CloseTime
}
