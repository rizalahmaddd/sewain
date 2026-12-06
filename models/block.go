package models

import (
	"time"

	"go.laravel.com/date"
)

type Block struct {
	ID        int64     `json:"id"`
	UnitID    int64     `json:"unit_id"`
	StartOn   date.Date `json:"start_on"`
	EndOn     date.Date `json:"end_on"`
	Reason    string    `json:"reason"`
	UserID    *int64    `json:"-"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"-"`
}
