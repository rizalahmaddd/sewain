package seeders

import (
	"context"
	"embed"
	"fmt"
	"math/rand/v2"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"
	"go.laravel.com/numeric"
	"go.laravel.com/storage"

	"app/actions"
	"app/models"
)

//go:embed assets
var assets embed.FS

type demoUnit struct {
	photo        string
	name         string
	category     models.UnitCategory
	plate        string
	transmission models.Transmission
	seats, year  int
	price        int64
	description  string
	active       bool
}

var fleet = []demoUnit{
	{"innova-reborn", "Toyota Innova Reborn 2.4 V", models.Car, "AB 1821 KJ", models.Automatic, 7, 2021, 650000, "Diesel matic, captain seat, cocok untuk keluarga dan perjalanan luar kota. Sudah termasuk tas P3K dan charger mobil.", true},
	{"hiace-premio", "Toyota HiAce Premio", models.Car, "AB 7012 OA", models.Manual, 14, 2022, 1500000, "Rombongan wisata 14 kursi, AC double blower, bagasi luas. Tersedia opsi sopir (hubungi admin).", true},
	{"vios", "Toyota Vios 1.5 G", models.Car, "AB 1340 UH", models.Automatic, 5, 2020, 400000, "Sedan nyaman dan irit untuk keliling kota Jogja. Kabin senyap, bagasi muat 2 koper besar.", true},
	{"city", "Honda City 1.5 E", models.Car, "AB 1567 TR", models.Automatic, 5, 2019, 425000, "Sedan matic dengan audio Apple CarPlay, cocok untuk perjalanan bisnis.", true},
	{"hilux", "Toyota Hilux Double Cabin 4x4", models.Car, "AB 8805 ZE", models.Manual, 5, 2018, 800000, "Gagah untuk medan pantai selatan dan Merapi. Penggerak 4x4, bak terbuka untuk barang.", true},
	{"civic-type-r", "Honda Civic Type R", models.Car, "AB 1 TR", models.Manual, 4, 2021, 2500000, "Unit premium untuk prewedding & acara spesial. Wajib deposit dan pengalaman mengemudi manual.", true},
	{"gr86", "Toyota GR86", models.Car, "AB 86 GR", models.Manual, 4, 2022, 2200000, "Sports coupe RWD. Sementara tidak disewakan (menunggu ganti ban).", false},
	{"pcx-160", "Honda PCX 160", models.Motorbike, "AB 3412 KD", models.Automatic, 2, 2023, 150000, "Matic bongsor dan nyaman untuk berdua. Gratis 2 helm SNI dan jas hujan.", true},
	{"vario-125", "Honda Vario 125", models.Motorbike, "AB 5517 ZK", models.Automatic, 2, 2022, 85000, "Matic andalan keliling kota. Gratis 2 helm, jas hujan, dan holder HP.", true},
	{"super-cub", "Honda Super Cub C125", models.Motorbike, "AB 2125 CC", models.Manual, 2, 2023, 175000, "Bebek retro ikonik buat konten dan city tour. Kopling otomatis, gampang dikendarai.", true},
	{"scoopy", "Honda Scoopy Stylish", models.Motorbike, "AB 6620 SY", models.Automatic, 2, 2023, 90000, "Matic retro yang ringan dan lincah, favorit wisatawan. Gratis 2 helm dan jas hujan.", true},
}

var customers = []struct {
	name, phone, email string
}{
	{"Siti Rahmawati", "081200000001", "siti.rahma@example.com"},
	{"Budi Santoso", "081200000002", "budi.santoso88@example.com"},
	{"Dewi Lestari", "081200000003", "dewilestari@example.com"},
	{"Arif Hidayat", "081200000004", "arif.hidayat@example.com"},
	{"Putri Ayu Wulandari", "081200000005", ""},
	{"Rizky Ramadhan", "081200000006", "rizkyrmdhn@example.com"},
	{"Fajar Nugroho", "081200000007", ""},
	{"Nadia Paramitha", "081200000008", "nadia.paramitha@example.com"},
	{"Andi Saputra", "081200000009", ""},
	{"Maya Sari", "081200000010", "mayasari.travel@example.com"},
	{"Hendro Gunawan", "081200000011", "hendro.g@example.com"},
	{"Yulia Kartika", "081200000012", ""},
	{"Bagus Prasetyo", "081200000013", "bagus.prasetyo@example.com"},
	{"Lina Marlina", "081200000014", "linamarlina@example.com"},
	{"Kevin Tanoto", "081200000015", "kevin.tanoto@example.com"},
	{"Ratna Dewi Anggraini", "081200000016", ""},
	{"Wahyu Setiawan", "081200000017", "wahyu.setia@example.com"},
	{"Indah Permatasari", "081200000018", "indahpermata@example.com"},
}

var notes = []string{
	"Antar ke Hotel Tentrem ya kak",
	"Jemput di Stasiun Tugu, kereta tiba jam 08.30",
	"Ambil di kantor",
	"Minta child seat kalau ada",
	"Antar ke Bandara YIA, pesawat landing 10.15",
	"Mau dipakai ke Pantai Indrayanti",
	"",
	"",
}

var rejections = []string{
	"Nominal transfer kurang Rp 50.000, mohon transfer kekurangannya lalu unggah ulang buktinya.",
	"Foto bukti transfer buram, nomor referensi tidak terbaca.",
}

func demo(ctx context.Context) error {
	seed := demoSeed{ctx: ctx, rng: rand.New(rand.NewPCG(2026, 12)), now: date.Now(ctx), today: actions.Today(ctx)}

	return seed.run()
}

type demoSeed struct {
	ctx   context.Context
	rng   *rand.Rand
	now   time.Time
	today date.Date
	staff []models.User
	shop  models.Shop
	units []models.Unit
}

func (s *demoSeed) run() error {
	steps := []func() error{s.users, s.settings, s.files, s.fleet, s.bookings, s.blocks, s.expenses, s.blacklist}
	for _, step := range steps {
		if err := step(); err != nil {
			return err
		}
	}

	return nil
}

func (s *demoSeed) users() error {
	password, err := hash.Make(s.ctx, "password")
	if err != nil {
		return err
	}

	team := []models.User{
		{Name: "Hendra Wijaya", Email: "owner@sewain.solusikoding.com", Role: models.Owner},
		{Name: "Rina Kusumawati", Email: "rina@sewain.solusikoding.com", Role: models.Staff},
		{Name: "Dimas Pratama", Email: "dimas@sewain.solusikoding.com", Role: models.Staff},
	}
	for i := range team {
		team[i].Password = password
		team[i].CreatedAt = s.now.AddDate(0, -8, i*20)
		if err := model.Create(s.ctx, &team[i]); err != nil {
			return err
		}
	}
	s.staff = team

	return nil
}

func (s *demoSeed) settings() error {
	logo := "logos/demo-jogja-trans-rental.png"
	if err := s.copy("assets/brand/logo.png", "public", logo); err != nil {
		return err
	}

	s.shop = models.Shop{
		LogoPath:    &logo,
		Name:        "Jogja Trans Rental",
		Tagline:     "Sewa mobil & motor di Jogja. Booking 24 jam, jadwal langsung terkunci.",
		Description: "Rental mobil dan motor lepas kunci di Yogyakarta sejak 2016. Unit terawat, servis rutin tiap 5.000 km, dan bisa diantar ke hotel, stasiun, atau Bandara YIA.",
		Whatsapp:    "6281200000000",
		Email:       "halo@sewain.solusikoding.com",
		Address:     "Jl. Kaliurang Km 6,5 No. 21, Condongcatur, Sleman, Yogyakarta",
		MapsURL:     "https://www.google.com/maps/search/?api=1&query=Jl.+Kaliurang+Km+6,5+Sleman",
		OpenTime:    "06:00",
		CloseTime:   "22:00",

		PaymentWindowMinutes: 120,
		BankAccounts: db.JSON[[]models.BankAccount]{V: []models.BankAccount{
			{Bank: "BCA", AccountNumber: "0371234567", AccountName: "Jogja Trans Rental"},
			{Bank: "Mandiri", AccountNumber: "1370012345678", AccountName: "Hendra Wijaya"},
			{Bank: "BRI", AccountNumber: "002101098765503", AccountName: "Hendra Wijaya"},
		}},
		Terms: "Penyewa wajib menunjukkan KTP asli saat pengambilan unit.\n" +
			"Untuk sewa lepas kunci, wajib memiliki SIM yang masih berlaku (SIM A untuk mobil, SIM C untuk motor).\n" +
			"Pembayaran lunas sebelum unit diambil. Booking otomatis batal bila tidak dibayar dalam 2 jam.\n" +
			"Keterlambatan pengembalian dikenakan denda 10% dari harga sewa per jam, maksimal 1 hari sewa.\n" +
			"BBM dikembalikan sesuai posisi saat pengambilan.\n" +
			"Unit tidak boleh dibawa keluar Pulau Jawa tanpa izin tertulis.\n" +
			"Pembatalan setelah pembayaran terverifikasi: dana dikembalikan 50%.",
		PickupInstructions: "Ambil unit di kantor kami (Jl. Kaliurang Km 6,5). Bawa KTP asli dan SIM. " +
			"Mau diantar ke hotel/stasiun/bandara? Tulis alamatnya di catatan booking, biaya antar mulai Rp 50.000.",
	}

	return model.Create(s.ctx, &s.shop)
}

func (s *demoSeed) files() error {
	copies := map[string]string{}
	for i := 1; i <= 4; i++ {
		copies[fmt.Sprintf("assets/documents/ktp-%d.jpg", i)] = fmt.Sprintf("identities/demo-ktp-%d.jpg", i)
		copies[fmt.Sprintf("assets/documents/proof-%d.jpg", i)] = fmt.Sprintf("payment-proofs/demo-proof-%d.jpg", i)
	}
	for from, to := range copies {
		if err := s.copy(from, "local", to); err != nil {
			return err
		}
	}

	return nil
}

func (s *demoSeed) fleet() error {
	for i, u := range fleet {
		photo := "units/demo-" + u.photo + ".jpg"
		if err := s.copy("assets/units/"+u.photo+".jpg", "public", photo); err != nil {
			return err
		}

		unit := models.Unit{
			Name: u.name, Category: u.category, PlateNumber: u.plate, Transmission: u.transmission,
			Seats: u.seats, Year: u.year, Description: u.description, DailyPrice: numeric.FromInt(u.price),
			PhotoPath: &photo, IsActive: u.active, CreatedAt: s.now.AddDate(0, -7, i),
		}
		if err := model.Create(s.ctx, &unit); err != nil {
			return err
		}
		s.units = append(s.units, unit)
	}

	return nil
}

// bookings lays out a realistic, non-overlapping rental history per unit: two
// months of finished rentals, today's handovers, and a month of upcoming ones.
func (s *demoSeed) bookings() error {
	for _, unit := range s.units {
		maxDays := 4
		if unit.Category == models.Motorbike {
			maxDays = 3
		}

		cursor := s.today.AddDays(-60 + s.rng.IntN(4))
		last := s.today.AddDays(30)
		if !unit.IsActive {
			last = s.today.AddDays(-14)
		}
		for cursor.Before(last) {
			start := cursor
			end := start.AddDays(s.rng.IntN(maxDays))
			if err := s.booking(unit, start, end); err != nil {
				return err
			}
			cursor = end.AddDays(1 + s.rng.IntN(5))
		}
	}

	return nil
}

func (s *demoSeed) booking(unit models.Unit, start, end date.Date) error {
	c := customers[s.rng.IntN(len(customers))]
	k := s.rng.IntN(4) + 1
	pickup := []string{"07:00", "08:00", "09:00", "10:00", "13:00", "15:00"}[s.rng.IntN(6)]
	ret := []string{"09:00", "12:00", "17:00", "19:00", "20:00"}[s.rng.IntN(5)]
	days := actions.RentalDays(start, end)

	b := models.Booking{
		Code: fmt.Sprintf("BK-%s", code(s.rng)), UnitID: unit.ID, Source: models.Online,
		StartOn: start, EndOn: end, Days: days, PickupTime: pickup, ReturnTime: ret,
		DailyPrice: unit.DailyPrice, TotalPrice: unit.DailyPrice.Mul(numeric.FromInt(int64(days))),
		CustomerName: c.name, CustomerPhone: c.phone,
	}
	if c.email != "" {
		b.CustomerEmail = &c.email
	}
	if note := notes[s.rng.IntN(len(notes))]; note != "" {
		b.Notes = &note
	}
	nik := []string{"3404015208950002", "3471021503880005", "3374036101920003", "3578040707900001"}[k-1]
	ktp := fmt.Sprintf("identities/demo-ktp-%d.jpg", k)

	manual := s.rng.IntN(5) == 0
	if manual {
		b.Source = models.Walkin
	} else {
		b.IDNumber, b.IdentityPhotoPath = &nik, &ktp
	}

	startAt := at(start, pickup)
	endAt := at(end, ret)
	roll := s.rng.IntN(100)
	var events []models.BookingEvent
	event := func(kind models.EventType, when time.Time, by *models.User, note *string) {
		e := models.BookingEvent{Type: kind, CreatedAt: when, Note: note}
		if by != nil {
			e.UserID = &by.ID
		}
		events = append(events, e)
	}
	staff := func() *models.User { return &s.staff[s.rng.IntN(len(s.staff))] }

	switch {
	case end.Before(s.today):
		b.CreatedAt = startAt.Add(-time.Duration(24+s.rng.IntN(24*12)) * time.Hour)
		switch {
		case roll < 80:
			s.paid(&b, manual, k, staff, event)
			pickedUp, returned := startAt.Add(time.Duration(s.rng.IntN(40))*time.Minute), endAt.Add(-time.Duration(s.rng.IntN(50))*time.Minute)
			b.Status, b.PickedUpAt, b.ReturnedAt = models.Completed, &pickedUp, &returned
			event(models.EventPickedUp, pickedUp, staff(), nil)
			event(models.EventReturned, returned, staff(), nil)
		case roll < 85:
			s.paid(&b, manual, k, staff, event)
			cancelledAt := b.PaidAt.Add(time.Duration(2+s.rng.IntN(48)) * time.Hour)
			reason := []string{"Keluarga sakit, perjalanan dibatalkan", "Acara kantor diundur ke bulan depan"}[s.rng.IntN(2)]
			refund := b.TotalPrice.Div(numeric.FromInt(2), 2)
			b.Status, b.CancelledAt, b.CancelReason, b.RefundAmount = models.Cancelled, &cancelledAt, &reason, &refund
			event(models.EventCancelled, cancelledAt, staff(), &reason)
		case roll < 91:
			cancelledAt := b.CreatedAt.Add(time.Duration(30+s.rng.IntN(600)) * time.Minute)
			reason := []string{"Jadwal liburan diundur", "Pesawat dibatalkan maskapai", "Sudah dapat kendaraan dari kantor"}[s.rng.IntN(3)]
			b.Status, b.CancelledAt, b.CancelReason = models.Cancelled, &cancelledAt, &reason
			event(models.EventCreated, b.CreatedAt, nil, nil)
			event(models.EventCancelled, cancelledAt, nil, &reason)
		default:
			expiresAt := b.CreatedAt.Add(s.shop.PaymentWindow())
			b.Status, b.ExpiresAt = models.Expired, &expiresAt
			event(models.EventCreated, b.CreatedAt, nil, nil)
			event(models.EventExpired, expiresAt, nil, nil)
		}

	case !start.After(s.today):
		b.CreatedAt = startAt.Add(-time.Duration(24+s.rng.IntN(24*10)) * time.Hour)
		s.paid(&b, manual, k, staff, event)
		if start.String() == s.today.String() && roll < 50 {
			b.Status = models.Confirmed
			break
		}
		pickedUp := startAt.Add(time.Duration(s.rng.IntN(30)) * time.Minute)
		b.Status, b.PickedUpAt = models.Ongoing, &pickedUp
		event(models.EventPickedUp, pickedUp, staff(), nil)

	default:
		lead := start.DaysUntil(s.today) * -1
		switch {
		case lead <= 5 && roll < 18:
			b.CreatedAt = s.now.Add(-time.Duration(10+s.rng.IntN(60)) * time.Minute)
			expiresAt := b.CreatedAt.Add(s.shop.PaymentWindow())
			b.Status, b.ExpiresAt = models.PendingPayment, &expiresAt
			event(models.EventCreated, b.CreatedAt, nil, nil)
			if roll < 6 {
				rejected := b.CreatedAt.Add(-20 * time.Minute)
				b.CreatedAt = rejected.Add(-90 * time.Minute)
				reason := rejections[s.rng.IntN(len(rejections))]
				b.RejectionReason = &reason
				expiresAt = rejected.Add(s.shop.PaymentWindow())
				b.ExpiresAt = &expiresAt
				events[0].CreatedAt = b.CreatedAt
				event(models.EventProofUploaded, b.CreatedAt.Add(30*time.Minute), nil, nil)
				event(models.EventProofRejected, rejected, staff(), &reason)
			}
		case lead <= 10 && roll < 36 && !manual:
			b.CreatedAt = s.now.Add(-time.Duration(60+s.rng.IntN(300)) * time.Minute)
			uploaded := b.CreatedAt.Add(time.Duration(10+s.rng.IntN(40)) * time.Minute)
			proof := fmt.Sprintf("payment-proofs/demo-proof-%d.jpg", k)
			bank := []string{"BCA", "Mandiri", "BRI", "BNI"}[k-1]
			b.Status, b.PaymentProofPath, b.PaymentProofUploadedAt = models.WaitingVerification, &proof, &uploaded
			b.PaymentSenderName, b.PaymentSenderBank = &c.name, &bank
			event(models.EventCreated, b.CreatedAt, nil, nil)
			event(models.EventProofUploaded, uploaded, nil, nil)
		default:
			b.CreatedAt = s.now.Add(-time.Duration(2+s.rng.IntN(24*9)) * time.Hour)
			s.paid(&b, manual, k, staff, event)
			b.Status = models.Confirmed
		}
	}

	if b.CreatedAt.After(s.now) {
		b.CreatedAt = s.now.Add(-time.Hour)
	}
	if err := model.Create(s.ctx, &b); err != nil {
		return err
	}
	for i := range events {
		events[i].BookingID = b.ID
		if err := model.Create(s.ctx, &events[i]); err != nil {
			return err
		}
	}

	return nil
}

func (s *demoSeed) paid(b *models.Booking, manual bool, k int, staff func() *models.User, event func(models.EventType, time.Time, *models.User, *string)) {
	if manual {
		cash := "cash"
		note := "Bayar tunai di kantor"
		b.PaidAt, b.PaymentMethod, b.AdminNote = &b.CreatedAt, &cash, &note
		by := staff()
		event(models.EventCreated, b.CreatedAt, by, nil)
		event(models.EventConfirmed, b.CreatedAt, by, nil)

		return
	}

	uploaded := b.CreatedAt.Add(time.Duration(8+s.rng.IntN(50)) * time.Minute)
	paidAt := uploaded.Add(time.Duration(5+s.rng.IntN(90)) * time.Minute)
	proof := fmt.Sprintf("payment-proofs/demo-proof-%d.jpg", k)
	bank := []string{"BCA", "Mandiri", "BRI", "BNI"}[k-1]
	transfer := "transfer"
	b.PaymentProofPath, b.PaymentProofUploadedAt, b.PaidAt, b.PaymentMethod = &proof, &uploaded, &paidAt, &transfer
	b.PaymentSenderName, b.PaymentSenderBank = &b.CustomerName, &bank
	event(models.EventCreated, b.CreatedAt, nil, nil)
	event(models.EventProofUploaded, uploaded, nil, nil)
	event(models.EventConfirmed, paidAt, staff(), nil)
}

func (s *demoSeed) blocks() error {
	hilux := s.units[4]
	start := s.today.AddDays(9)
	for {
		taken, err := actions.IsTaken(s.ctx, hilux.ID, start, start.AddDays(2))
		if err != nil {
			return err
		}
		if !taken {
			break
		}
		start = start.AddDays(1)
	}

	block := models.Block{UnitID: hilux.ID, StartOn: start, EndOn: start.AddDays(2), Reason: "Servis berkala 60.000 km + ganti kampas rem", UserID: &s.staff[0].ID}

	return model.Create(s.ctx, &block)
}

// expenses books two months of running costs: fixed monthly bills on their
// usual dates plus servicing, washing, and errand fuel spread across the fleet.
func (s *demoSeed) expenses() error {
	owner, rina, dimas := &s.staff[0].ID, &s.staff[1].ID, &s.staff[2].ID
	from := s.today.AddDays(-62)
	var list []models.Expense
	add := func(on date.Date, category models.ExpenseCategory, unit *models.Unit, amount int64, description string, by *int64) {
		if on.Before(from) || on.After(s.today) {
			return
		}
		e := models.Expense{SpentOn: on, Category: category, Amount: numeric.FromInt(amount), Description: description, UserID: by, CreatedAt: at(on, "16:00")}
		if unit != nil {
			e.UnitID = &unit.ID
		}
		list = append(list, e)
	}

	for m := -2; m <= 0; m++ {
		month := s.today.AddMonths(m)
		day := func(d int) date.Date { return date.Of(time.Date(month.Year, month.Month, d, 0, 0, 0, 0, models.WIB)) }
		add(day(1), models.Rent, nil, 4500000, "Sewa ruko kantor Jl. Kaliurang Km 6,5", owner)
		add(day(5), models.Other, nil, 685000, "Listrik PLN dan internet IndiHome kantor", owner)
		add(day(8), models.Insurance, nil, 1250000, "Premi asuransi all risk armada mobil", owner)
		add(day(10), models.Installment, &s.units[1], 9800000, "Cicilan leasing Toyota HiAce Premio", owner)
		add(day(12), models.Marketing, nil, 750000, "Iklan Instagram & Google Ads", owner)
		add(day(25), models.Salary, nil, 3200000, "Gaji Rina Kusumawati", owner)
		add(day(25), models.Salary, nil, 2900000, "Gaji Dimas Pratama", owner)
	}

	for i, unit := range s.units {
		if !unit.IsActive {
			continue
		}
		on := from.AddDays(5 + i*5)
		if unit.Category == models.Car {
			add(on, models.Maintenance, &unit, int64(650000+s.rng.IntN(12)*100000), "Servis berkala, ganti oli mesin dan filter", rina)
		} else {
			add(on, models.Maintenance, &unit, int64(120000+s.rng.IntN(8)*25000), "Servis rutin, ganti oli dan cek CVT", dimas)
		}
	}
	add(from.AddDays(20), models.Tax, &s.units[0], 4350000, "Pajak tahunan STNK Innova Reborn", owner)
	add(from.AddDays(33), models.Tax, &s.units[8], 285000, "Pajak tahunan STNK Vario 125", owner)
	add(from.AddDays(41), models.Maintenance, &s.units[4], 1850000, "Ganti 2 ban depan Hilux", rina)

	for d := from; !d.After(s.today); d = d.AddDays(1 + s.rng.IntN(3)) {
		unit := s.units[s.rng.IntN(len(s.units))]
		if !unit.IsActive {
			continue
		}
		price := int64(40000)
		if unit.Category == models.Motorbike {
			price = 15000
		}
		add(d, models.Washing, &unit, price, "Cuci "+unit.Name+" setelah dikembalikan", []*int64{rina, dimas}[s.rng.IntN(2)])
		if s.rng.IntN(3) == 0 {
			add(d, models.Fuel, nil, int64(100000+s.rng.IntN(4)*50000), "BBM mobil operasional antar-jemput unit", dimas)
		}
	}

	for i := range list {
		if err := model.Create(s.ctx, &list[i]); err != nil {
			return err
		}
	}

	return nil
}

func (s *demoSeed) blacklist() error {
	entry := models.CustomerBlacklist{
		Phone:     "081200000009",
		Reason:    "Scoopy dikembalikan telat 2 hari tanpa kabar, spion patah dan menolak ganti rugi.",
		UserID:    &s.staff[1].ID,
		CreatedAt: s.now.AddDate(0, 0, -9),
	}

	return model.Create(s.ctx, &entry)
}

func (s *demoSeed) copy(from, disk, to string) error {
	contents, err := assets.ReadFile(from)
	if err != nil {
		return err
	}

	return storage.Use(disk).Put(s.ctx, to, contents)
}

func at(day date.Date, clock string) time.Time {
	t, _ := time.ParseInLocation("2006-01-02 15:04", day.String()+" "+clock, models.WIB)

	return t
}

func code(rng *rand.Rand) string {
	const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	out := make([]byte, 8)
	for i := range out {
		out[i] = alphabet[rng.IntN(len(alphabet))]
	}

	return string(out)
}
