package accountpasswords

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/handlers/admintokens"
	"app/models"
)

type NewPassword struct {
	CurrentPassword string `json:"current_password"`
	Password        string `json:"password"`
}

func (f *NewPassword) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.CurrentPassword, rule.Required),
		rule.Field(&f.Password, rule.Required, rule.Min(8), hash.Password, rule.Confirmed),
	)
}

func Update(r *web.Request) *web.Response {
	user := r.User[models.User]()

	form, err := r.Validate[NewPassword]()
	if err != nil {
		return web.Fail(err)
	}
	if !hash.Check(form.CurrentPassword, user.Password) {
		return web.Invalid("current_password", "Password saat ini salah.")
	}

	hashed, err := hash.Make(r, form.Password)
	if err != nil {
		return web.Fail(err)
	}

	err = db.Transaction(r, func(ctx context.Context) error {
		if err := model.Update(ctx, user, db.Values{"password": hashed}); err != nil {
			return err
		}

		_, err := model.Query[models.APIToken]().
			WhereEq("user_id", user.ID).
			WhereNe("token_hash", admintokens.Digest(r.BearerToken())).
			Delete(ctx)

		return err
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}
