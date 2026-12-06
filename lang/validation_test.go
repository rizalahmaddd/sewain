package lang_test

import (
	"testing"

	"app/lang"
)

func TestTranslate(t *testing.T) {
	cases := []struct{ field, in, want string }{
		{"start_on", "The start on field is required.", "Tanggal mulai wajib diisi."},
		{"customer_name", "The customer name field must not be greater than 100 characters.", "Nama maksimal 100 karakter."},
		{"identity_photo", "The identity photo field must not be greater than 4096 kilobytes.", "Foto KTP maksimal 4 MB."},
		{"id_number", "The id number field must be 16 digits.", "NIK harus 16 digit angka."},
		{"unit_id", "The selected unit id is invalid.", "Unit tidak valid."},
		{"bank_accounts.0.account_number", "The bank accounts.0.account number field is required.", "Nomor rekening wajib diisi."},
		{"nickname", "The nickname field is required.", "Nickname wajib diisi."},
		{"spent_on", "Tanggal pengeluaran tidak boleh di masa depan.", "Tanggal pengeluaran tidak boleh di masa depan."},
	}
	for _, c := range cases {
		if got := lang.Translate(c.field, c.in); got != c.want {
			t.Errorf("Translate(%q) = %q, want %q", c.in, got, c.want)
		}
	}
}
