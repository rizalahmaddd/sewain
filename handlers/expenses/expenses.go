package expenses

import (
	"net/http"
	"strings"

	"go.laravel.com/date"
	"go.laravel.com/model"
	"go.laravel.com/numeric"
	"go.laravel.com/storage"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type Filters struct {
	From     *date.Date `json:"from"`
	To       *date.Date `json:"to"`
	Category string     `json:"category"`
	UnitID   *int64     `json:"unit_id"`
	Q        string     `json:"q"`
}

func Index(r *web.Request) *web.Response {
	var filters Filters
	if err := r.QueryInto(&filters); err != nil {
		return web.Fail(err)
	}

	total, err := filtered(filters).Sum[*numeric.Decimal](r, "amount")
	if err != nil {
		return web.Fail(err)
	}
	if total == nil {
		zero := numeric.FromInt(0)
		total = &zero
	}
	page, err := filtered(filters).With("unit").OrderByDesc("spent_on").OrderByDesc("id").Paginate(r, r.Page(20))
	if err != nil {
		return web.Fail(err)
	}
	items := page.Items()
	for i := range items {
		if err := items[i].LoadReceiptURL(r); err != nil {
			return web.Fail(err)
		}
	}

	return web.JSON(map[string]any{"expenses": page, "total_amount": total, "categories": models.ExpenseCategories})
}

func filtered(filters Filters) *model.Builder[models.Expense] {
	query := model.Query[models.Expense]()
	if filters.From != nil {
		query = query.WhereGe("spent_on", *filters.From)
	}
	if filters.To != nil {
		query = query.WhereLe("spent_on", *filters.To)
	}
	if filters.Category != "" {
		query = query.WhereEq("category", filters.Category)
	}
	if filters.UnitID != nil {
		query = query.WhereEq("unit_id", *filters.UnitID)
	}
	if q := strings.TrimSpace(filters.Q); q != "" {
		query = query.WhereLike("description", "%"+q+"%", false)
	}

	return query
}

type ExpenseForm struct {
	SpentOn       date.Date              `json:"spent_on"`
	Category      models.ExpenseCategory `json:"category"`
	UnitID        *int64                 `json:"unit_id"`
	Amount        numeric.Decimal        `json:"amount"`
	Description   string                 `json:"description"`
	Receipt       *web.Upload            `json:"receipt"`
	RemoveReceipt bool                   `json:"remove_receipt"`
}

func (f *ExpenseForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.SpentOn, rule.Required),
		rule.Field(&f.Category, rule.Required, rule.In(models.ExpenseCategories...)),
		rule.Field(&f.UnitID, rule.Exists("units", "id")),
		rule.Field(&f.Amount, rule.Required, rule.Min(1)),
		rule.Field(&f.Description, rule.Required, rule.Max(500)),
		rule.Field(&f.Receipt, rule.Image, rule.Max(5120)),
	)
}

func (f ExpenseForm) check(r *web.Request) *web.Response {
	if f.SpentOn.After(actions.Today(r)) {
		return web.Invalid("spent_on", "Tanggal pengeluaran tidak boleh di masa depan.")
	}

	return nil
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[ExpenseForm]()
	if err != nil {
		return web.Fail(err)
	}
	if fail := form.check(r); fail != nil {
		return fail
	}

	expense := models.Expense{}
	if user := models.CurrentUser(r); user != nil {
		expense.UserID = &user.ID
	}
	fill(&expense, &form)
	if form.Receipt != nil {
		path, err := form.Receipt.Store(r, storage.Use("local"), "receipts")
		if err != nil {
			return web.Fail(err)
		}
		expense.ReceiptPath = &path
	}
	if err := model.Create(r, &expense); err != nil {
		return web.Fail(err)
	}

	return respond(r, expense).WithStatus(http.StatusCreated)
}

func Update(r *web.Request) *web.Response {
	expense, err := model.FromRoute[models.Expense](r, "expense")
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[ExpenseForm]()
	if err != nil {
		return web.Fail(err)
	}
	if fail := form.check(r); fail != nil {
		return fail
	}

	oldReceipt := expense.ReceiptPath
	fill(&expense, &form)
	switch {
	case form.Receipt != nil:
		path, err := form.Receipt.Store(r, storage.Use("local"), "receipts")
		if err != nil {
			return web.Fail(err)
		}
		expense.ReceiptPath = &path
	case form.RemoveReceipt:
		expense.ReceiptPath = nil
	}
	if err := model.Save(r, &expense); err != nil {
		return web.Fail(err)
	}
	if oldReceipt != nil && (expense.ReceiptPath == nil || *expense.ReceiptPath != *oldReceipt) {
		_ = storage.Use("local").Delete(r, *oldReceipt)
	}

	return respond(r, expense)
}

func Destroy(r *web.Request) *web.Response {
	expense, err := model.FromRoute[models.Expense](r, "expense")
	if err != nil {
		return web.Fail(err)
	}
	if err := model.Delete(r, &expense); err != nil {
		return web.Fail(err)
	}
	if expense.ReceiptPath != nil {
		_ = storage.Use("local").Delete(r, *expense.ReceiptPath)
	}

	return web.NoContent()
}

func fill(expense *models.Expense, form *ExpenseForm) {
	expense.SpentOn = form.SpentOn
	expense.Category = form.Category
	expense.UnitID = form.UnitID
	expense.Amount = form.Amount
	expense.Description = strings.TrimSpace(form.Description)
}

func respond(r *web.Request, expense models.Expense) *web.Response {
	if err := model.Load(r, &expense, "unit"); err != nil {
		return web.Fail(err)
	}
	if err := expense.LoadReceiptURL(r); err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"expense": expense})
}
