package financeexports

import (
	"encoding/csv"
	"fmt"
	"strings"

	"go.laravel.com/web"

	"app/actions"
	"app/handlers/finance"
	"app/handlers/reports"
)

var kinds = map[finance.Kind]string{
	finance.Income:  "Pemasukan",
	finance.Refund:  "Refund",
	finance.Expense: "Pengeluaran",
}

func Show(r *web.Request) *web.Response {
	from, to, fail := reports.Period(r)
	if fail != nil {
		return fail
	}
	entries, err := finance.Ledger(r, from, to)
	if err != nil {
		return web.Fail(err)
	}

	var out strings.Builder
	out.WriteString("\ufeff")
	rows := csv.NewWriter(&out)
	_ = rows.Write([]string{"Tanggal", "Jenis", "Referensi", "Keterangan", "Unit", "Metode", "Masuk", "Keluar"})
	for _, e := range entries {
		in, outflow := e.Amount.String(), ""
		if e.Kind != finance.Income {
			in, outflow = "", e.Amount.String()
		}
		_ = rows.Write([]string{e.On.String(), kinds[e.Kind], actions.CSVText(e.Reference), actions.CSVText(e.Description), actions.CSVText(e.UnitName), actions.CSVText(e.Method), in, outflow})
	}
	rows.Flush()

	return web.Attachment(fmt.Sprintf("buku-kas-%s-sd-%s.csv", from, to), strings.NewReader(out.String()))
}
