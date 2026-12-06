package notifications

import (
	"fmt"
	"strings"
	"time"

	"go.laravel.com/mail"
	"go.laravel.com/notification"

	"app/models"
)

type BookingMail struct {
	Shop       models.Shop
	Booking    models.Booking
	Event      models.EventType
	Recipient  string
	ForAdmin   bool
	StatusText string
}

func (m BookingMail) Build() mail.Message {
	view := "mails.customer-booking"
	if m.ForAdmin {
		view = "mails.admin-booking"
	}

	return mail.Message{Subject: m.Subject(), View: view, Data: m}
}

func (m BookingMail) Subject() string {
	b := m.Booking
	if m.ForAdmin {
		switch m.Event {
		case models.EventCreated:
			return fmt.Sprintf("Booking baru %s: %s (%s)", b.Code, b.CustomerName, m.UnitName())
		case models.EventProofUploaded:
			return fmt.Sprintf("Bukti transfer masuk %s, perlu verifikasi", b.Code)
		case models.EventCancelled:
			return fmt.Sprintf("Booking %s dibatalkan customer", b.Code)
		}
	}

	switch m.Event {
	case models.EventCreated:
		if b.Status == models.Confirmed {
			return fmt.Sprintf("Booking %s terkonfirmasi - %s", b.Code, m.Shop.Name)
		}
		return fmt.Sprintf("Selesaikan pembayaran booking %s - %s", b.Code, m.Shop.Name)
	case models.EventConfirmed:
		return fmt.Sprintf("Pembayaran diterima, jadwal %s terkunci - %s", b.Code, m.Shop.Name)
	case models.EventProofRejected:
		return fmt.Sprintf("Bukti transfer %s perlu diunggah ulang - %s", b.Code, m.Shop.Name)
	case models.EventCancelled:
		return fmt.Sprintf("Booking %s dibatalkan - %s", b.Code, m.Shop.Name)
	}

	return fmt.Sprintf("Update booking %s - %s", b.Code, m.Shop.Name)
}

func (m BookingMail) UnitName() string {
	if m.Booking.Unit == nil {
		return ""
	}

	return m.Booking.Unit.Name
}

func (m BookingMail) Total() string {
	return Rupiah(m.Booking.TotalPrice.String())
}

func (m BookingMail) Period() string {
	b := m.Booking

	return fmt.Sprintf("%s %s s/d %s %s WIB (%d hari)", tanggal(b.StartOn.In(models.WIB)), b.PickupTime, tanggal(b.EndOn.In(models.WIB)), b.ReturnTime, b.Days)
}

func (m BookingMail) Deadline() string {
	if m.Booking.ExpiresAt == nil {
		return ""
	}

	at := m.Booking.ExpiresAt.In(models.WIB)

	return tanggal(at) + " " + at.Format("15:04") + " WIB"
}

var months = [...]string{"Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"}

func tanggal(t time.Time) string {
	return fmt.Sprintf("%d %s %d", t.Day(), months[t.Month()-1], t.Year())
}

func (m BookingMail) BookingPath() string {
	return "/booking/" + m.Booking.Code
}

func (m BookingMail) AdminPath() string {
	return "/admin/bookings/" + m.Booking.Code
}

func (m BookingMail) Is(event string) bool {
	return string(m.Event) == event
}

type AdminUpdate struct {
	Mail BookingMail
}

func (n AdminUpdate) Messages(user *models.User) (notification.Messages, error) {
	m := n.Mail
	m.Recipient = user.Name
	m.ForAdmin = true

	return notification.Messages{Mail: m}, nil
}

type CustomerUpdate struct {
	Mail BookingMail
}

func (n CustomerUpdate) Messages(notification.Routes) (notification.Messages, error) {
	m := n.Mail
	m.Recipient = m.Booking.CustomerName

	return notification.Messages{Mail: m}, nil
}

func Rupiah(amount string) string {
	whole, _, _ := strings.Cut(amount, ".")
	var out []byte
	for i, digit := range []byte(whole) {
		if i > 0 && (len(whole)-i)%3 == 0 {
			out = append(out, '.')
		}
		out = append(out, digit)
	}

	return "Rp " + string(out)
}
