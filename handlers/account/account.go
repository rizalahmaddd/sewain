package account

import (
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
)

type Profile struct {
	Name  string `json:"name"`
	Email string `json:"email" transform:"lowercase"`
}

func Show(r *web.Request) *web.Response {
	return web.JSON(map[string]any{"user": r.User[models.User]()})
}

func Update(r *web.Request) *web.Response {
	user := r.User[models.User]()

	form, err := r.Validate[Profile]()
	if err != nil {
		return web.Fail(err)
	}
	if err := EnsureEmailFree(r, form.Email, user.ID); err != nil {
		return web.Fail(err)
	}

	if err := model.Update(r, user, db.Values{"name": form.Name, "email": form.Email}); err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"user": user})
}

func (f *Profile) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(100)),
		rule.Field(&f.Email, rule.Required, rule.Email, rule.Max(255)),
	)
}

func EnsureEmailFree(r *web.Request, email string, userID int64) error {
	taken, err := model.Query[models.User]().WhereEq("email", email).WhereNe("id", userID).Exists(r)
	if err != nil {
		return err
	}
	if taken {
		return &web.InputError{Fields: validation.Errors{{Field: "email", Messages: []string{"Email sudah dipakai akun lain."}}}}
	}

	return nil
}
