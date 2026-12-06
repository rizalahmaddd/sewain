package middleware

import (
	"net/http"

	"go.laravel.com/web"

	"app/models"
)

type OwnerOnly struct{}

func (OwnerOnly) Handle(r *web.Request, next web.Next) *web.Response {
	user := r.User[models.User]()
	if user == nil || !user.IsOwner() {
		return web.Abortf(http.StatusForbidden, "Hanya owner yang bisa melakukan ini.")
	}

	return next(r)
}
