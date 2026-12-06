package models

import (
	"context"
	"regexp"
	"strings"
	"time"

	"go.laravel.com/model"
)

const phoneDigits = `replace(replace(replace(replace(replace(replace(customer_phone, ' ', ''), '-', ''), '+', ''), '.', ''), '(', ''), ')', '')`

// PhoneKey is the SQL twin of NormalizePhone, so customers typed as
// "+62 812-…" and "0812…" group into one person. Plain replace() instead of
// regexp_replace, whose signature differs between PostgreSQL and MariaDB.
const PhoneKey = `case when ` + phoneDigits + ` like '62%' then concat('0', substr(` + phoneDigits + `, 3)) else ` + phoneDigits + ` end`

var nonDigits = regexp.MustCompile(`\D`)

func NormalizePhone(phone string) string {
	digits := nonDigits.ReplaceAllString(phone, "")
	if strings.HasPrefix(digits, "62") {
		return "0" + digits[2:]
	}

	return digits
}

type CustomerBlacklist struct {
	ID        int64     `json:"-"`
	Phone     string    `json:"phone"`
	IDNumber  *string   `json:"-" db:"id_number"`
	Reason    string    `json:"reason"`
	UserID    *int64    `json:"-"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"-"`

	User *User `json:"-" model:"belongs_to"`
}

// FindBlacklist returns the entry that bars this phone or NIK, if any.
func FindBlacklist(ctx context.Context, phone string, idNumber *string) (*CustomerBlacklist, error) {
	query := model.Query[CustomerBlacklist]().WhereGroup(func(q *model.Builder[CustomerBlacklist]) *model.Builder[CustomerBlacklist] {
		q = q.WhereEq("phone", NormalizePhone(phone))
		if idNumber != nil && *idNumber != "" {
			q = q.OrWhereEq("id_number", *idNumber)
		}

		return q
	})
	entries, err := query.Limit(1).Get(ctx)
	if err != nil || len(entries) == 0 {
		return nil, err
	}

	return &entries[0], nil
}
