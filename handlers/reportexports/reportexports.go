package reportexports

import (
	"encoding/csv"
	"fmt"
	"strings"

	"go.laravel.com/web"

	"app/actions"
	"app/handlers/reports"
	"app/models"
)

func Show(r *web.Request) *web.Response {
	from, to, fail := reports.Period(r)
	if fail != nil {
		return fail
	}
	paid, err := reports.PaidBetween(r, from, to)
	if err != nil {
		return web.Fail(err)
	}

	var out strings.Builder
	out.WriteString("\ufeff")
	rows := csv.NewWriter(&out)
	_ = rows.Write([]string{"Kode", "Tanggal Bayar", "Unit", "Plat", "Pelanggan", "Telepon", "Mulai", "Selesai", "Hari", "Sumber", "Metode", "Status", "Total"})
	for _, b := range paid {
		unit, plate := "", ""
		if b.Unit != nil {
			unit, plate = b.Unit.Name, b.Unit.PlateNumber
		}
		method := ""
		if b.PaymentMethod != nil {
			method = *b.PaymentMethod
		}
		source := "Online"
		if b.Source == models.Walkin {
			source = "Walk-in"
		}
		_ = rows.Write([]string{
			b.Code, b.PaidAt.In(models.WIB).Format("2006-01-02 15:04"), actions.CSVText(unit), actions.CSVText(plate),
			actions.CSVText(b.CustomerName), actions.CSVText(b.CustomerPhone),
			b.StartOn.String(), b.EndOn.String(), fmt.Sprint(b.Days), source, actions.CSVText(method), actions.StatusLabel(b.Status), b.TotalPrice.String(),
		})
	}
	rows.Flush()

	return web.Attachment(fmt.Sprintf("laporan-%s-sd-%s.csv", from, to), strings.NewReader(out.String()))
}
