package models

import (
	"context"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/numeric"
	"go.laravel.com/storage"
)

type ExpenseCategory string

const (
	Maintenance ExpenseCategory = "servis"
	Fuel        ExpenseCategory = "bbm"
	Washing     ExpenseCategory = "cuci"
	Tax         ExpenseCategory = "pajak"
	Insurance   ExpenseCategory = "asuransi"
	Salary      ExpenseCategory = "gaji"
	Rent        ExpenseCategory = "sewa_tempat"
	Marketing   ExpenseCategory = "marketing"
	Installment ExpenseCategory = "cicilan"
	Other       ExpenseCategory = "lainnya"
)

var ExpenseCategories = []ExpenseCategory{Maintenance, Fuel, Washing, Tax, Insurance, Salary, Rent, Marketing, Installment, Other}

type Expense struct {
	ID          int64           `json:"id"`
	SpentOn     date.Date       `json:"spent_on"`
	Category    ExpenseCategory `json:"category"`
	UnitID      *int64          `json:"unit_id"`
	Amount      numeric.Decimal `json:"amount"`
	Description string          `json:"description"`
	ReceiptPath *string         `json:"-"`
	ReceiptURL  *string         `json:"receipt_url" db:"-"`
	UserID      *int64          `json:"-"`
	CreatedAt   time.Time       `json:"created_at"`
	UpdatedAt   time.Time       `json:"-"`

	Unit *Unit `json:"unit,omitzero" model:"belongs_to"`
	User *User `json:"-" model:"belongs_to"`
}

// LoadReceiptURL signs the private receipt for a short while, the same way
// KTP photos are shown, since receipts can carry account numbers.
func (e *Expense) LoadReceiptURL(ctx context.Context) error {
	if e.ReceiptPath == nil {
		return nil
	}
	url, err := storage.TemporaryURL(ctx, *e.ReceiptPath, 30*time.Minute)
	if err != nil {
		return err
	}
	e.ReceiptURL = &url

	return nil
}
