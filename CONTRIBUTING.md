# Contributing

Thanks for your interest in sewain!

## Workflow

1. Open an issue before large changes, so we agree on the direction before you start coding.
2. Fork the repo and branch off `main`.
3. Run the project locally following [docs/getting-started.md](./docs/getting-started.md). The demo seeder gives you a full shop to work with.
4. Make sure every check passes before opening a pull request:

   ```sh
   gofmt -l .
   go vet ./...
   go test ./...
   npm run types:check
   npm run check
   npm run build
   ```

5. Schema changes go in a new migration under `database/migrations/`. Never edit a migration that has already been released.

## Code guidelines

- Read the Laravel for Go docs for the installed version (`$(go env GOMODCACHE)/go.laravel.com@<version>/docs`) instead of guessing APIs from Laravel PHP. [AGENTS.md](./AGENTS.md) describes the project's conventions.
- Keep handlers lean and resource-oriented. An action that doesn't fit `Index`, `Show`, `Store`, `Update`, or `Destroy` gets its own sub-resource package, like `verifications` or `pickups`.
- Booking rules belong in `actions/`, inside a transaction with a row lock, and come with a feature test.
- User-facing text is in Bahasa Indonesia; code, comments, and commit messages are in English.
- Write comments only to explain *why*, not to repeat what the code does.
- Never commit secrets, `.env`, database dumps, or files from `storage/`.

## License of contributions

sewain is licensed under the AGPL-3.0-or-later. By submitting a pull request you agree that your contribution is released under the same license.

## Reporting bugs

Use the **Bug report** template when opening an issue. For security issues, follow [SECURITY.md](./SECURITY.md).
