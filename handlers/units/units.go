package units

import (
	"net/http"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/numeric"
	"go.laravel.com/storage"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
)

type UnitForm struct {
	Name         string              `json:"name"`
	Category     models.UnitCategory `json:"category"`
	PlateNumber  string              `json:"plate_number" transform:"uppercase"`
	Transmission models.Transmission `json:"transmission"`
	Seats        int                 `json:"seats"`
	Year         int                 `json:"year"`
	Description  string              `json:"description"`
	DailyPrice   numeric.Decimal     `json:"daily_price"`
	IsActive     bool                `json:"is_active"`
	Photo        *web.Upload         `json:"photo"`
}

func (f *UnitForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(100)),
		rule.Field(&f.Category, rule.Required, rule.In(models.Car, models.Motorbike)),
		rule.Field(&f.PlateNumber, rule.Required, rule.Max(20)),
		rule.Field(&f.Transmission, rule.Required, rule.In(models.Manual, models.Automatic)),
		rule.Field(&f.Seats, rule.Required, rule.Min(1), rule.Max(60)),
		rule.Field(&f.Year, rule.Required, rule.Min(1990), rule.Max(2100)),
		rule.Field(&f.Description, rule.Max(1000)),
		rule.Field(&f.DailyPrice, rule.Required, rule.Min(1000)),
		rule.Field(&f.Photo, rule.Image, rule.Max(5120)),
	)
}

func Index(r *web.Request) *web.Response {
	units, err := model.Query[models.Unit]().OrderByDesc("is_active").OrderBy("category").OrderBy("name").Get(r)
	if err != nil {
		return web.Fail(err)
	}
	if err := models.LoadPhotoURLs(r, units); err != nil {
		return web.Fail(err)
	}

	type unitCount struct {
		UnitID int64
		Total  int64
	}
	counts, err := db.Table("bookings").Select("unit_id").SelectRaw("count(*) as total").GroupBy("unit_id").Get[unitCount](r)
	if err != nil {
		return web.Fail(err)
	}
	byUnit := make(map[int64]int64, len(counts))
	for _, c := range counts {
		byUnit[c.UnitID] = c.Total
	}
	for i := range units {
		total := byUnit[units[i].ID]
		units[i].BookingsCount = &total
	}

	return web.JSON(map[string]any{"units": units})
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[UnitForm]()
	if err != nil {
		return web.Fail(err)
	}

	unit := models.Unit{}
	fill(&unit, form)
	if err := storePhoto(r, &unit, form.Photo); err != nil {
		return web.Fail(err)
	}
	if err := model.Create(r, &unit); err != nil {
		return web.Fail(err)
	}

	return respond(r, unit).WithStatus(http.StatusCreated)
}

func Update(r *web.Request) *web.Response {
	unit, err := model.FromRoute[models.Unit](r, "unit")
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[UnitForm]()
	if err != nil {
		return web.Fail(err)
	}

	oldPhoto := unit.PhotoPath
	fill(&unit, form)
	if err := storePhoto(r, &unit, form.Photo); err != nil {
		return web.Fail(err)
	}
	if err := model.Save(r, &unit); err != nil {
		return web.Fail(err)
	}
	if form.Photo != nil && oldPhoto != nil {
		_ = storage.Use("public").Delete(r, *oldPhoto)
	}

	return respond(r, unit)
}

func Destroy(r *web.Request) *web.Response {
	unit, err := model.FromRoute[models.Unit](r, "unit")
	if err != nil {
		return web.Fail(err)
	}

	used, err := model.Query[models.Booking]().WhereEq("unit_id", unit.ID).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	if used {
		return web.Abortf(http.StatusConflict, "Unit ini sudah punya riwayat booking, jadi tidak bisa dihapus. Nonaktifkan saja supaya tidak tampil di website.")
	}

	if err := model.Delete(r, &unit); err != nil {
		return web.Fail(err)
	}
	if unit.PhotoPath != nil {
		_ = storage.Use("public").Delete(r, *unit.PhotoPath)
	}

	return web.NoContent()
}

func fill(unit *models.Unit, form UnitForm) {
	unit.Name = form.Name
	unit.Category = form.Category
	unit.PlateNumber = form.PlateNumber
	unit.Transmission = form.Transmission
	unit.Seats = form.Seats
	unit.Year = form.Year
	unit.Description = form.Description
	unit.DailyPrice = form.DailyPrice
	unit.IsActive = form.IsActive
}

func storePhoto(r *web.Request, unit *models.Unit, photo *web.Upload) error {
	if photo == nil {
		return nil
	}

	path, err := photo.Store(r, storage.Use("public"), "units")
	if err != nil {
		return err
	}
	unit.PhotoPath = &path

	return nil
}

func respond(r *web.Request, unit models.Unit) *web.Response {
	if err := unit.LoadPhotoURL(r); err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"unit": unit})
}
