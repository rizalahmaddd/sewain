package actions

import (
	"context"

	"go.laravel.com/mail"
	"go.laravel.com/model"
	"go.laravel.com/notification"

	"app/models"
	"app/notifications"
)

func notifyBookingCreated(ctx context.Context, shop models.Shop, booking models.Booking) error {
	if booking.Source == models.Online {
		if err := notifyAdmins(ctx, shop, booking, models.EventCreated); err != nil {
			return err
		}
	}

	return notifyCustomer(ctx, shop, booking, models.EventCreated)
}

func notifyProofUploaded(ctx context.Context, shop models.Shop, booking models.Booking) error {
	return notifyAdmins(ctx, shop, booking, models.EventProofUploaded)
}

func notifyAdmins(ctx context.Context, shop models.Shop, booking models.Booking, event models.EventType) error {
	if err := withUnit(ctx, &booking); err != nil {
		return err
	}

	admins, err := model.Query[models.User]().OrderBy("id").Get(ctx)
	if err != nil {
		return err
	}

	mailData := notifications.BookingMail{Shop: shop, Booking: booking, Event: event}

	return notification.QueueAll(ctx, notifications.AdminUpdate{Mail: mailData}, admins)
}

func notifyCustomer(ctx context.Context, shop models.Shop, booking models.Booking, event models.EventType) error {
	if booking.CustomerEmail == nil || *booking.CustomerEmail == "" {
		return nil
	}
	if err := withUnit(ctx, &booking); err != nil {
		return err
	}

	to := notification.Routes{"mail": mail.Addr(*booking.CustomerEmail, booking.CustomerName)}
	mailData := notifications.BookingMail{Shop: shop, Booking: booking, Event: event}

	return notification.Queue(ctx, notifications.CustomerUpdate{Mail: mailData}, to)
}

func withUnit(ctx context.Context, booking *models.Booking) error {
	if booking.Unit != nil {
		return nil
	}

	unit, err := model.Find[models.Unit](ctx, booking.UnitID)
	if err != nil {
		return err
	}
	booking.Unit = &unit

	return nil
}
