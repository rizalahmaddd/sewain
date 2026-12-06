package users

import (
	"net/http"

	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/handlers/account"
	"app/models"
)

type NewUser struct {
	Name     string      `json:"name"`
	Email    string      `json:"email" transform:"lowercase"`
	Role     models.Role `json:"role"`
	Password string      `json:"password"`
}

func (f *NewUser) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(100)),
		rule.Field(&f.Email, rule.Required, rule.Email, rule.Max(255), model.Unique[models.User]()),
		rule.Field(&f.Role, rule.Required, rule.In(models.Owner, models.Staff)),
		rule.Field(&f.Password, rule.Required, rule.Min(8), hash.Password),
	)
}

type UserUpdate struct {
	Name  string      `json:"name"`
	Email string      `json:"email" transform:"lowercase"`
	Role  models.Role `json:"role"`
}

func (f *UserUpdate) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(100)),
		rule.Field(&f.Email, rule.Required, rule.Email, rule.Max(255)),
		rule.Field(&f.Role, rule.Required, rule.In(models.Owner, models.Staff)),
	)
}

func Index(r *web.Request) *web.Response {
	users, err := model.Query[models.User]().OrderBy("role").OrderBy("name").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"users": users})
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[NewUser]()
	if err != nil {
		return web.Fail(err)
	}

	hashed, err := hash.Make(r, form.Password)
	if err != nil {
		return web.Fail(err)
	}

	user := models.User{Name: form.Name, Email: form.Email, Role: form.Role, Password: hashed}
	if err := model.Create(r, &user); err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"user": user}).WithStatus(http.StatusCreated)
}

func Update(r *web.Request) *web.Response {
	user, err := model.FromRoute[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[UserUpdate]()
	if err != nil {
		return web.Fail(err)
	}
	if err := account.EnsureEmailFree(r, form.Email, user.ID); err != nil {
		return web.Fail(err)
	}
	if user.IsOwner() && form.Role != models.Owner {
		if err := ensureAnotherOwner(r, user); err != nil {
			return web.Fail(err)
		}
	}

	if err := model.Update(r, &user, db.Values{"name": form.Name, "email": form.Email, "role": form.Role}); err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"user": user})
}

func Destroy(r *web.Request) *web.Response {
	user, err := model.FromRoute[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}

	if user.ID == r.User[models.User]().ID {
		return web.Abortf(http.StatusConflict, "Kamu tidak bisa menghapus akunmu sendiri.")
	}
	if user.IsOwner() {
		if err := ensureAnotherOwner(r, user); err != nil {
			return web.Fail(err)
		}
	}

	if err := model.Delete(r, &user); err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}

func ensureAnotherOwner(r *web.Request, user models.User) error {
	others, err := model.Query[models.User]().WhereEq("role", models.Owner).WhereNe("id", user.ID).Exists(r)
	if err != nil {
		return err
	}
	if !others {
		return web.Errorf(http.StatusConflict, "Harus ada minimal satu owner.")
	}

	return nil
}
