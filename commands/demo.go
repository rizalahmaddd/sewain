package commands

import (
	"context"
	"errors"
	"os"
	"os/exec"

	"go.laravel.com/console"
	"go.laravel.com/storage"
)

// DemoReset wipes the database and uploads, then seeds the demo shop again.
// It only runs where DEMO_RESET=true, so a real shop can never lose its data.
type DemoReset struct{}

func (*DemoReset) Name() string        { return "demo:reset" }
func (*DemoReset) Description() string { return "Restore the public demo to its seeded state" }

var uploads = map[string][]string{
	"local":  {"identities", "payment-proofs", "receipts"},
	"public": {"logos", "units"},
}

func DemoEnabled(context.Context) (bool, error) {
	return os.Getenv("DEMO_RESET") == "true", nil
}

func (*DemoReset) Run(ctx context.Context, c *console.Console) error {
	if on, _ := DemoEnabled(ctx); !on {
		return errors.New("demo:reset refuses to run unless DEMO_RESET=true")
	}

	for disk, dirs := range uploads {
		for _, dir := range dirs {
			if err := storage.Use(disk).DeleteDirectory(ctx, dir); err != nil {
				return err
			}
		}
	}

	self, err := os.Executable()
	if err != nil {
		return err
	}
	fresh := exec.CommandContext(ctx, self, "migrate:fresh", "--seed", "--force")
	fresh.Stdout, fresh.Stderr = os.Stdout, os.Stderr
	if err := fresh.Run(); err != nil {
		return err
	}

	c.Line("Demo restored.")

	return nil
}
