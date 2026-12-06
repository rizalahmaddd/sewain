package adminbookings

import (
	"net/http"
	"strings"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/model"
	"go.laravel.com/storage"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/handlers/bookings"
	"app/models"
)

type Filters struct {
	Status string     `json:"status"`
	Q      string     `json:"q"`
	From   *date.Date `json:"from"`
	To     *date.Date `json:"to"`
}

func Index(r *web.Request) *web.Response {
	var filters Filters
	if err := r.QueryInto(&filters); err != nil {
		return web.Fail(err)
	}

	query := model.Query[models.Booking]().With("unit")
	if filters.Status != "" {
		query = query.WhereEq("status", models.BookingStatus(filters.Status))
	}
	if q := strings.TrimSpace(filters.Q); q != "" {
		query = query.WhereGroup(func(g *model.Builder[models.Booking]) *model.Builder[models.Booking] {
			return g.WhereLike("code", "%"+q+"%", false).
				OrWhereLike("customer_name", "%"+q+"%", false).
				OrWhereLike("customer_phone", "%"+q+"%", false)
		})
	}
	if filters.From != nil {
		query = query.WhereGe("start_on", *filters.From)
	}
	if filters.To != nil {
		query = query.WhereLe("start_on", *filters.To)
	}

	page, err := query.OrderByDesc("created_at").OrderByDesc("id").Paginate(r, r.Page(20))
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(page)
}

type ManualBooking struct {
	actions.Period
	UnitID        int64       `json:"unit_id"`
	PickupTime    string      `json:"pickup_time"`
	ReturnTime    string      `json:"return_time"`
	CustomerName  string      `json:"customer_name"`
	CustomerPhone string      `json:"customer_phone"`
	CustomerEmail *string     `json:"customer_email"`
	IDNumber      *string     `json:"id_number"`
	IdentityPhoto *web.Upload `json:"identity_photo"`
	Notes         *string     `json:"notes"`
	AdminNote     *string     `json:"admin_note"`
	Payment       string      `json:"payment"`
	PaymentMethod *string     `json:"payment_method"`
}

func (f *ManualBooking) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.UnitID, rule.Required),
		rule.Field(&f.StartOn, rule.Required),
		rule.Field(&f.EndOn, rule.Required),
		rule.Field(&f.PickupTime, rule.Required, rule.Regex(bookings.TimePattern)),
		rule.Field(&f.ReturnTime, rule.Required, rule.Regex(bookings.TimePattern)),
		rule.Field(&f.CustomerName, rule.Required, rule.Max(100)),
		rule.Field(&f.CustomerPhone, rule.Required, rule.Regex(bookings.PhonePattern)),
		rule.Field(&f.CustomerEmail, rule.Email, rule.Max(255)),
		rule.Field(&f.IDNumber, rule.Digits(16)),
		rule.Field(&f.IdentityPhoto, rule.Image, rule.Max(4096)),
		rule.Field(&f.Notes, rule.Max(500)),
		rule.Field(&f.AdminNote, rule.Max(1000)),
		rule.Field(&f.Payment, rule.Required, rule.In("unpaid", "paid")),
		rule.Field(&f.PaymentMethod, rule.In("cash", "transfer")),
	)
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[ManualBooking]()
	if err != nil {
		return web.Fail(err)
	}

	shop, err := models.CurrentShop(r)
	if err != nil {
		return web.Fail(err)
	}
	if invalid := actions.CheckPeriod(r, form.StartOn, form.EndOn); len(invalid) > 0 {
		return web.InvalidErrors(invalid)
	}
	if exists, err := model.Query[models.Unit]().WhereEq("id", form.UnitID).WhereEq("is_active", true).Exists(r); err != nil {
		return web.Fail(err)
	} else if !exists {
		return web.Invalid("unit_id", "Unit tidak ditemukan atau sedang nonaktif.")
	}

	var photoPath *string
	if form.IdentityPhoto != nil {
		path, err := form.IdentityPhoto.Store(r, storage.Use("local"), "identities")
		if err != nil {
			return web.Fail(err)
		}
		photoPath = &path
	}

	paid := form.Payment == "paid"
	method := form.PaymentMethod
	if paid && method == nil {
		cash := "cash"
		method = &cash
	}

	booking, err := actions.Reserve(r, shop, actions.Reservation{
		UnitID:            form.UnitID,
		StartOn:           form.StartOn,
		EndOn:             form.EndOn,
		PickupTime:        form.PickupTime,
		ReturnTime:        form.ReturnTime,
		CustomerName:      form.CustomerName,
		CustomerPhone:     form.CustomerPhone,
		CustomerEmail:     form.CustomerEmail,
		IDNumber:          form.IDNumber,
		IdentityPhotoPath: photoPath,
		Notes:             form.Notes,
		AdminNote:         form.AdminNote,
		Source:            models.Walkin,
		Paid:              paid,
		PaymentMethod:     method,
		By:                r.User[models.User](),
	})
	if err != nil {
		if photoPath != nil {
			_ = storage.Use("local").Delete(r, *photoPath)
		}

		return web.Fail(err)
	}

	return Respond(r, booking).WithStatus(http.StatusCreated)
}

func Show(r *web.Request) *web.Response {
	booking, err := bookings.Find(r)
	if err != nil {
		return web.Fail(err)
	}

	return Respond(r, booking)
}

type Note struct {
	AdminNote *string `json:"admin_note"`
}

func (f *Note) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.AdminNote, rule.Max(1000)))
}

func Update(r *web.Request) *web.Response {
	booking, err := bookings.Find(r)
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[Note]()
	if err != nil {
		return web.Fail(err)
	}

	if err := actions.SetAdminNote(r, &booking, form.AdminNote); err != nil {
		return web.Fail(err)
	}

	return Respond(r, booking)
}

type Event struct {
	models.BookingEvent
	User *string `json:"user"`
}

type Detail struct {
	models.Booking
	IDNumber          *string `json:"id_number"`
	IdentityPhotoURL  *string `json:"identity_photo_url"`
	PaymentProofURL   *string `json:"payment_proof_url"`
	PaymentSenderName *string `json:"payment_sender_name"`
	PaymentSenderBank *string `json:"payment_sender_bank"`
	AdminNote         *string `json:"admin_note"`
	Events            []Event `json:"events"`

	CustomerBlacklisted     bool    `json:"customer_blacklisted"`
	CustomerBlacklistReason *string `json:"customer_blacklist_reason"`
}

func Respond(r *web.Request, booking models.Booking) *web.Response {
	if err := actions.LoadDetails(r, &booking); err != nil {
		return web.Fail(err)
	}

	identityURL, err := temporaryURL(r, booking.IdentityPhotoPath)
	if err != nil {
		return web.Fail(err)
	}
	proofURL, err := temporaryURL(r, booking.PaymentProofPath)
	if err != nil {
		return web.Fail(err)
	}

	events := make([]Event, 0, len(booking.Events))
	for _, e := range booking.Events {
		event := Event{BookingEvent: e}
		if e.User != nil {
			event.User = &e.User.Name
		}
		events = append(events, event)
	}

	barred, err := models.FindBlacklist(r, booking.CustomerPhone, booking.IDNumber)
	if err != nil {
		return web.Fail(err)
	}
	var barredReason *string
	if barred != nil {
		barredReason = &barred.Reason
	}

	return web.JSON(map[string]any{"booking": Detail{
		CustomerBlacklisted:     barred != nil,
		CustomerBlacklistReason: barredReason,
		Booking:                 booking,
		IDNumber:                booking.IDNumber,
		IdentityPhotoURL:        identityURL,
		PaymentProofURL:         proofURL,
		PaymentSenderName:       booking.PaymentSenderName,
		PaymentSenderBank:       booking.PaymentSenderBank,
		AdminNote:               booking.AdminNote,
		Events:                  events,
	}})
}

func temporaryURL(r *web.Request, path *string) (*string, error) {
	if path == nil {
		return nil, nil
	}

	url, err := storage.TemporaryURL(r, *path, 30*time.Minute)
	if err != nil {
		return nil, err
	}

	return &url, nil
}
