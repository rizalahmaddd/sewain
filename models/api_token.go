package models

import "time"

type APIToken struct {
	ID         int64      `json:"-"`
	UserID     int64      `json:"-"`
	TokenHash  string     `json:"-"`
	LastUsedAt *time.Time `json:"-"`
	CreatedAt  time.Time  `json:"-"`
	UpdatedAt  time.Time  `json:"-"`
}

func (APIToken) TableName() string { return "api_tokens" }
