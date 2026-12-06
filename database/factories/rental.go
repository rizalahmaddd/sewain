package factories

import (
	"go.laravel.com/db"
	"go.laravel.com/factory"
	"go.laravel.com/numeric"

	"app/models"
)

var Shop = factory.New(func(fake *factory.Faker) models.Shop {
	return models.Shop{
		Name:                 "Rental " + fake.LastName(),
		Tagline:              "Sewa mobil & motor tanpa ribet",
		Whatsapp:             "6281234567890",
		Email:                fake.Email(),
		Address:              fake.StreetAddress(),
		OpenTime:             "07:00",
		CloseTime:            "21:00",
		PaymentWindowMinutes: 120,
		BankAccounts:         db.JSON[[]models.BankAccount]{V: []models.BankAccount{{Bank: "BCA", AccountNumber: "8730123456", AccountName: "Rental Test"}}},
		Terms:                "Wajib KTP asli",
	}
})

var Unit = factory.New(func(fake *factory.Faker) models.Unit {
	return models.Unit{
		Name:         "Toyota Avanza " + fake.Alphanumeric(4),
		Category:     models.Car,
		PlateNumber:  "AB 1234 XY",
		Transmission: models.Automatic,
		Seats:        7,
		Year:         2023,
		Description:  "7 seat, AC dingin",
		DailyPrice:   numeric.FromInt(350000),
		IsActive:     true,
	}
})

func Staff(_ *factory.Faker, user *models.User) {
	user.Role = models.Staff
}

func OwnerRole(_ *factory.Faker, user *models.User) {
	user.Role = models.Owner
}
