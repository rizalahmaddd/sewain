package bootstrap

import (
	"os"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/db/mysql"
	"go.laravel.com/db/postgres"
	"go.laravel.com/head"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/commands"
	"app/database/migrations"
	"app/database/schema"
	"app/database/seeders"
	"app/jobs"
	"app/lang"
	"app/listeners"
	"app/models"
	"app/resources"
	"app/routes"
	"app/services"
)

func Options() laravel.Options {
	return laravel.Options{
		Routes: laravel.Routes{
			Web:      routes.Web,
			API:      routes.API,
			Channels: routes.Channels,
			Health:   "/up",
		},
		Middleware: func(m *laravel.Middleware, cfg *config.Config) {
			// cloudflared terminates TLS and reaches the app over loopback.
			m.Proxies = []string{"127.0.0.1/32", "::1/128"}

			m.Web.Append(auth.Session[models.User]{})

			m.Web.Append(inertia.Middleware{
				Share:     share,
				ErrorPage: "Error",
			})
		},
		Views:  resources.Views,
		Errors: web.Errors{Render: lang.Render},
		Head: head.Config{
			Defaults: head.Head{
				TitleTemplate: "%s | Jogja Trans Rental",
				Description:   "Sewa mobil & motor di Jogja. Cek unit yang kosong, upload KTP, transfer, dan jadwal langsung terkunci. Booking 24 jam.",
				Canonical:     head.CurrentURL(),
				Type:          "website",
				SiteName:      "Jogja Trans Rental",
				TwitterCard:   "summary_large_image",
				Images: []head.Image{
					{URL: "/brand/og-image.png", Alt: "Jogja Trans Rental, sewa mobil dan motor di Jogja", Width: 1200, Height: 630},
				},
				Meta:        map[string]string{"og:locale": "id_ID"},
				ThemeColors: []head.ThemeColor{{Color: "#047857"}},
				Icons: []head.Icon{
					{Href: "/favicon.ico", Sizes: "48x48"},
					{Href: "/favicon.svg", Type: "image/svg+xml"},
					head.AppleTouchIcon("/apple-touch-icon.png", "180x180"),
				},
				Manifest:   "/site.webmanifest",
				Preconnect: []string{"https://fonts.bunny.net"},
			},
			Errors: func(int) head.Head {
				return head.Head{Robots: "noindex, follow"}
			},
		},

		Drivers:    []db.Driver{postgres.Driver, mysql.Driver},
		Migrations: migrations.All,
		Schema:     schema.Dumps,
		Seeders:    seeders.All,

		Commands:  commands.All,
		Schedule:  commands.Schedule,
		Listeners: listeners.All,
		Jobs:      jobs.All,

		Services: laravel.BuildServices(services.New),
	}
}

type sharedShop struct {
	Name     string  `json:"name"`
	Tagline  string  `json:"tagline"`
	LogoURL  *string `json:"logo_url"`
	Whatsapp string  `json:"whatsapp"`
	Address  string  `json:"address"`
}

func share(r *web.Request) (inertia.Props, error) {
	props := inertia.Props{
		"name":   config.From(r).App.Name,
		"status": r.Session().Get("status"),
		"demo":   os.Getenv("DEMO_RESET") == "true",
	}

	shop, err := models.CurrentShop(r)
	if db.IsNotFound(err) {
		return props, nil
	}
	if err != nil {
		return nil, err
	}
	props["shop"] = sharedShop{Name: shop.Name, Tagline: shop.Tagline, LogoURL: shop.LogoURL, Whatsapp: shop.Whatsapp, Address: shop.Address}

	return props, nil
}
