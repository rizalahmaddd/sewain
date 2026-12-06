package migrations

import "go.laravel.com/db"

var All = []db.Migration{
	{Name: "0001_01_01_000000_create_users_table", Run: createUsersTable},
	{Name: "0001_01_01_000001_create_cache_table", Run: createCacheTable},
	{Name: "0001_01_01_000002_create_jobs_table", Run: createJobsTable},
	{Name: "2026_12_07_000000_create_shops_tables", Run: createShopsTables},
	{Name: "2026_12_07_000001_create_customer_blacklists_table", Run: createCustomerBlacklistsTable},
	{Name: "2026_12_07_000002_create_expenses_table", Run: createExpensesTable},
}
