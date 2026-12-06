// Package lang turns the framework's English validation messages into
// Indonesian, since the framework ships no translations of its own.
package lang

import (
	"errors"
	"fmt"
	"regexp"
	"strconv"
	"strings"

	"go.laravel.com/web"
)

var labels = map[string]string{
	"address": "Alamat", "admin_note": "Catatan admin", "agree_terms": "Persetujuan syarat & ketentuan",
	"amount": "Jumlah", "bank_accounts": "Rekening bank", "category": "Kategori", "close_time": "Jam tutup",
	"code": "Kode booking", "current_password": "Password saat ini", "customer_email": "Email",
	"customer_name": "Nama", "customer_phone": "Nomor WhatsApp", "daily_price": "Harga sewa per hari",
	"description": "Keterangan", "email": "Email", "end_on": "Tanggal selesai", "from": "Tanggal awal",
	"id_number": "NIK", "identity_photo": "Foto KTP", "logo": "Logo", "maps_url": "Link Google Maps",
	"name": "Nama", "notes": "Catatan", "open_time": "Jam buka", "password": "Password",
	"password_confirmation": "Konfirmasi password", "payment": "Status pembayaran", "payment_method": "Metode pembayaran",
	"payment_window_minutes": "Batas waktu pembayaran", "phone": "Nomor WhatsApp", "photo": "Foto",
	"pickup_instructions": "Instruksi pengambilan", "pickup_time": "Jam ambil", "plate_number": "Nomor polisi",
	"proof": "Bukti transfer", "reason": "Alasan", "receipt": "Foto nota", "refund_amount": "Jumlah refund",
	"return_time": "Jam kembali", "role": "Peran", "seats": "Jumlah kursi", "sender_bank": "Bank pengirim",
	"sender_name": "Nama pengirim", "spent_on": "Tanggal", "start_on": "Tanggal mulai", "tagline": "Tagline",
	"terms": "Syarat & ketentuan", "to": "Tanggal akhir", "token": "Token", "transmission": "Transmisi",
	"unit_id": "Unit", "whatsapp": "Nomor WhatsApp", "year": "Tahun", "bank": "Bank",
	"account_number": "Nomor rekening", "account_name": "Atas nama", "is_active": "Status aktif",
}

type pattern struct {
	match *regexp.Regexp
	say   func(label string, m []string) string
}

func p(expr string, say func(string, []string) string) pattern {
	return pattern{regexp.MustCompile(`^The (?:selected )?(.+?) (?:field )?` + expr + `$`), say}
}

func fixed(text string) func(string, []string) string {
	return func(label string, _ []string) string { return label + " " + text }
}

var patterns = []pattern{
	p(`is required\.`, fixed("wajib diisi.")),
	p(`is required (?:when|unless) .*\.`, fixed("wajib diisi.")),
	p(`must be a valid email address\.`, fixed("harus berupa alamat email yang valid.")),
	p(`must not be greater than (\d+) characters\.`, func(l string, m []string) string { return l + " maksimal " + m[2] + " karakter." }),
	p(`must be at least (\d+) characters\.`, func(l string, m []string) string { return l + " minimal " + m[2] + " karakter." }),
	p(`must not be greater than (\d+) kilobytes\.`, func(l string, m []string) string { return l + " maksimal " + size(m[2]) + "." }),
	p(`must be at least (\d+) kilobytes\.`, func(l string, m []string) string { return l + " minimal " + size(m[2]) + "." }),
	p(`must not be greater than (\S+)\.`, func(l string, m []string) string { return l + " tidak boleh lebih dari " + m[2] + "." }),
	p(`must be at least (\S+)\.`, func(l string, m []string) string { return l + " minimal " + m[2] + "." }),
	p(`must be (\d+) digits\.`, func(l string, m []string) string { return l + " harus " + m[2] + " digit angka." }),
	p(`must be an image\.`, fixed("harus berupa gambar (JPG, PNG, atau WebP).")),
	p(`must be a file(?: of type: .*)?\.`, fixed("harus berupa file yang didukung.")),
	p(`failed to upload\.`, fixed("gagal diunggah, silakan coba lagi.")),
	p(`format is invalid\.`, fixed("formatnya tidak valid.")),
	p(`must be accepted(?: when .*)?\.`, fixed("harus disetujui.")),
	p(`is invalid\.`, fixed("tidak valid.")),
	p(`must be a valid date\.`, fixed("harus berupa tanggal yang valid.")),
	p(`must be an integer\.`, fixed("harus berupa angka bulat.")),
	p(`must be a number\.`, fixed("harus berupa angka.")),
	p(`must be a string\.`, fixed("harus berupa teks.")),
	p(`must be true or false\.`, fixed("tidak valid.")),
	p(`has already been taken\.`, fixed("sudah dipakai.")),
	p(`confirmation does not match\.`, fixed("tidak cocok dengan konfirmasinya.")),
	p(`must exist in .*\.`, fixed("tidak ditemukan.")),
}

func size(kilobytes string) string {
	kb, _ := strconv.Atoi(kilobytes)
	if kb >= 1024 && kb%1024 == 0 {
		return fmt.Sprintf("%d MB", kb/1024)
	}

	return kilobytes + " KB"
}

// Translate rewrites one message for field. Messages the app already wrote in
// Indonesian match no pattern and pass through untouched.
func Translate(field, message string) string {
	for _, pat := range patterns {
		if m := pat.match.FindStringSubmatch(message); m != nil {
			return pat.say(Label(field, m[1]), m)
		}
	}

	return message
}

func Label(field, fallback string) string {
	key := field
	if i := strings.LastIndex(field, "."); i >= 0 {
		key = field[i+1:]
	}
	if label, ok := labels[key]; ok {
		return label
	}

	return strings.ToUpper(fallback[:1]) + fallback[1:]
}

// Render translates validation errors in place and lets the framework render
// them as usual.
func Render(r *web.Request, err error) *web.Response {
	var input *web.InputError
	if !errors.As(err, &input) {
		return nil
	}
	count := 0
	for i := range input.Fields {
		for j, message := range input.Fields[i].Messages {
			input.Fields[i].Messages[j] = Translate(input.Fields[i].Field, message)
			count++
		}
	}
	if !strings.HasPrefix(r.URL.Path, "/api/") || count == 0 {
		return nil
	}

	message := input.Fields[0].Messages[0]
	if count > 1 {
		message = fmt.Sprintf("%s (dan %d kesalahan lainnya)", message, count-1)
	}

	return web.JSON(map[string]any{"message": message, "errors": input.Fields}).WithStatus(input.StatusCode())
}
