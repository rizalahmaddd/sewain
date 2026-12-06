package store

import (
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/models"
)

func Show(r *web.Request) *web.Response {
	shop, err := models.CurrentShop(r)
	if err != nil {
		return web.Fail(err)
	}

	units, err := model.Query[models.Unit]().WhereEq("is_active", true).OrderBy("daily_price").OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}
	if err := models.LoadPhotoURLs(r, units); err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"shop": shop, "units": units})
}
