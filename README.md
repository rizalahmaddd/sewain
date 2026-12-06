# sewain

Aplikasi booking self-hosted untuk usaha rental mobil dan motor. Pelanggan memilih unit, mengunggah KTP, mentransfer pembayaran, lalu tanggalnya langsung terkunci. Pemilik rental mengelola unit, kalender, pelanggan, pembayaran, pengeluaran, dan laporan dari satu panel admin. Dibuat untuk rental di Indonesia: tampilan, mata uang, dan alur transfer bank sudah berbahasa Indonesia.

[![Go](https://img.shields.io/badge/Go-1.27-00ADD8?logo=go&logoColor=white)](https://go.dev)
[![Laravel for Go](https://img.shields.io/badge/Laravel_for_Go-0.2-FF2D20?logo=laravel&logoColor=white)](https://laravel.com/go/docs)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![MariaDB](https://img.shields.io/badge/MariaDB%20%2F%20MySQL-003545?logo=mariadb&logoColor=white)](https://mariadb.org)
[![Inertia](https://img.shields.io/badge/Inertia-3-9553E9)](https://inertiajs.com)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](./LICENSE)

**Demo:** [sewain.solusikoding.com](https://sewain.solusikoding.com) (login `owner@sewain.solusikoding.com` / `password`, data direset tiap jam)

![Halaman toko sewain: hero, pemilih tanggal, dan daftar unit dengan ketersediaan langsung](./docs/media/store.webp)

| Dashboard admin | Kalender booking |
|---|---|
| ![Dashboard admin dengan pendapatan bulanan, verifikasi tertunda, dan grafik pendapatan 30 hari](./docs/media/dashboard.webp) | ![Kalender yang menampilkan booking semua unit selama sebulan, diwarnai sesuai status](./docs/media/calendar.webp) |

---

## Fitur

### Toko (pelanggan)
- **Daftar unit dengan ketersediaan langsung:** pilih tanggal serta jam ambil dan kembali, saring mobil atau motor, matic atau manual, lalu lihat unit mana yang kosong.
- **Kalender unit 90 hari** sebelum booking, jadi pelanggan langsung tahu tanggal yang masih tersedia.
- **Booking online** dengan NIK dan unggah foto KTP.
- **Tanggal ditahan selama menunggu pembayaran:** booking baru mengunci tanggal sesuai batas waktu bayar toko (misalnya 120 menit). Kalau tidak dibayar, booking kedaluwarsa sendiri dan tanggalnya kembali tersedia.
- **Unggah bukti transfer** lengkap dengan nama pengirim dan bank, ke rekening yang tercantum di toko.
- **Cek booking** dengan kode dan nomor HP, halaman status, bukti booking yang bisa dicetak, dan pembatalan mandiri selama booking belum dibayar atau belum diverifikasi.
- **Tombol WhatsApp** untuk menghubungi toko, plus tag SEO dan pratinjau media sosial yang sudah siap pakai.

### Panel admin
- **Dashboard:** pendapatan dan laba bulanan, booking yang menunggu verifikasi, unit yang sedang jalan hari ini, dan grafik pendapatan 30 hari.
- **Kalender** semua unit per bulan: klik sel kosong untuk booking langsung di tempat atau untuk memblokir tanggal saat unit diservis.
- **Alur booking:** verifikasi atau tolak pembayaran, catat pengambilan dan pengembalian, batalkan dengan alasan dan nominal refund. Setiap langkah tercatat di riwayat booking.
- **Unit:** foto, plat nomor, transmisi, jumlah kursi, tahun, harga harian, dan status aktif.
- **Pelanggan:** riwayat booking per nomor HP dan daftar hitam yang memblokir booking online baru.
- **Keuangan:** pemasukan dibanding pengeluaran, nota pengeluaran, serta ekspor CSV untuk laporan dan keuangan.
- **Log aktivitas, pengaturan toko** (nama, logo, jam buka, batas waktu bayar, rekening bank, syarat dan ketentuan, petunjuk pengambilan), dan **pengguna** dengan peran `owner` dan `staff`. Keuangan, pengaturan, dan pengguna hanya bisa diakses owner.
- **Notifikasi email** ke admin saat ada booking baru dan bukti transfer masuk, serta ke pelanggan saat status booking-nya berubah.

### Self-hosting
- **Satu binary Go** yang sudah berisi migrasi dan tampilan, dengan database PostgreSQL atau MariaDB/MySQL, tinggal pilih lewat `DATABASE_URL`.
- **Seeder demo** berisi unit lengkap, pelanggan, dan data booking berbulan-bulan untuk mencoba semua halaman.
- **Feature test** yang mencakup alur booking pelanggan, aksi admin, keuangan, dan API.

## Mulai cepat

Kebutuhan: Go 1.27+, Node 22.18+, PostgreSQL atau MariaDB/MySQL.

```sh
cp .env.example .env            # isi DATABASE_URL, APP_NAME, APP_URL
go run . key:generate

npm install
go run . migrate --force        # sekaligus membuat database kalau belum ada
go run . db:seed                # opsional, data demo
npm run dev                     # server, queue worker, dan Vite
```

Buka toko di http://localhost:8000 dan panel admin di http://localhost:8000/admin. Seeder demo membuat akun `owner@sewain.solusikoding.com` dengan password `password`.

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [Getting started](./docs/getting-started.md) | Menjalankan di lokal, konfigurasi, data demo, test |
| [Deployment](./docs/deployment.md) | Build production, systemd, scheduler, reverse proxy, backup |
| [Customizing](./docs/customizing.md) | Nama toko, branding, default SEO, dan go-live tanpa data demo |
| [Architecture](./docs/architecture.md) | Siklus booking, struktur project, route API |

## Kontribusi

Pull request dan laporan bug sangat diterima. Baca [CONTRIBUTING.md](./CONTRIBUTING.md) terlebih dulu. Laporkan celah keamanan secara privat sesuai petunjuk di [SECURITY.md](./SECURITY.md).

## Disclaimer

sewain menyimpan NIK, foto KTP, dan bukti transfer pelanggan. Anda bertanggung jawab menjaga data tersebut dan mematuhi peraturan perlindungan data yang berlaku, seperti UU PDP. Jalankan lewat HTTPS, batasi akses ke server, dan backup database serta folder `storage/`.

## Lisensi

Copyright (C) 2026 Solusi Koding

Program ini adalah perangkat lunak bebas: Anda boleh mendistribusikan ulang dan/atau mengubahnya di bawah ketentuan GNU Affero General Public License yang diterbitkan oleh Free Software Foundation, baik versi 3 maupun (sesuai pilihan Anda) versi yang lebih baru. Lihat [LICENSE](./LICENSE).

Jika Anda menjalankan versi yang sudah dimodifikasi sebagai layanan jaringan, AGPL mewajibkan Anda menyediakan source code-nya kepada pengguna layanan tersebut.

Aplikasi ini berawal dari starter kit [Laravel for Go](https://laravel.com/go/docs) yang dirilis di bawah lisensi MIT oleh Laravel Holdings Inc. Framework-nya sendiri tetap berada di bawah lisensinya masing-masing.

## Kontak

Dibuat oleh [@rizalahmaddd](https://github.com/rizalahmaddd). Butuh bantuan atau setup khusus?

- WhatsApp: [+62 857-7777-5477](https://wa.me/6285777775477)
- Website: [solusikoding.com](https://solusikoding.com)
