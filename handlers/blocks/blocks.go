package blocks

import (
	"net/http"

	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type NewBlock struct {
	actions.Period
	UnitID int64  `json:"unit_id"`
	Reason string `json:"reason"`
}

func (f *NewBlock) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.UnitID, rule.Required, model.Exists[models.Unit]()),
		rule.Field(&f.StartOn, rule.Required),
		rule.Field(&f.EndOn, rule.Required, rule.AfterOrEqual(&f.StartOn)),
		rule.Field(&f.Reason, rule.Required, rule.Max(255)),
	)
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[NewBlock]()
	if err != nil {
		return web.Fail(err)
	}

	user := r.User[models.User]()
	block := models.Block{UnitID: form.UnitID, StartOn: form.StartOn, EndOn: form.EndOn, Reason: form.Reason, UserID: &user.ID}
	if err := actions.AddBlock(r, &block); err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"block": block}).WithStatus(http.StatusCreated)
}

func Destroy(r *web.Request) *web.Response {
	block, err := model.FromRoute[models.Block](r, "block")
	if err != nil {
		return web.Fail(err)
	}

	if err := model.Delete(r, &block); err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}
