package admintokens

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"
	"go.laravel.com/str"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
)

type Credentials struct {
	Email    string `json:"email" transform:"lowercase"`
	Password string `json:"password"`
}

func (f *Credentials) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Email, rule.Required, rule.Email),
		rule.Field(&f.Password, rule.Required),
	)
}

// IdleLimit is how long a token survives without use before it must be
// replaced by signing in again.
const IdleLimit = 30 * 24 * time.Hour

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[Credentials]()
	if err != nil {
		return web.Fail(err)
	}

	user, err := model.Query[models.User]().WhereEq("email", form.Email).First(r)
	if db.IsNotFound(err) || (err == nil && !hash.Check(form.Password, user.Password)) {
		return web.Invalid("email", "Email atau password salah.")
	}
	if err != nil {
		return web.Fail(err)
	}

	token, err := Issue(r, user)
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{"token": token, "user": user}).WithStatus(http.StatusCreated)
}

func Destroy(r *web.Request) *web.Response {
	_, err := model.Query[models.APIToken]().WhereEq("token_hash", Digest(r.BearerToken())).Delete(r)
	if err != nil {
		return web.Fail(err)
	}

	return web.NoContent()
}

func User(r *web.Request) (*models.User, error) {
	plain := r.BearerToken()
	if plain == "" {
		return nil, nil
	}

	token, err := model.Query[models.APIToken]().WhereEq("token_hash", Digest(plain)).First(r)
	if db.IsNotFound(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	now := date.Now(r)
	if lastActive(token).Add(IdleLimit).Before(now) {
		return nil, model.Delete(r, &token)
	}

	user, err := model.Find[models.User](r, token.UserID)
	if err != nil {
		return auth.Found(&user, err)
	}
	if token.LastUsedAt == nil || now.Sub(*token.LastUsedAt).Minutes() > 5 {
		if err := model.Update(r, &token, db.Values{"last_used_at": now}); err != nil {
			return nil, err
		}
	}

	return &user, nil
}

func lastActive(token models.APIToken) time.Time {
	if token.LastUsedAt != nil {
		return *token.LastUsedAt
	}

	return token.CreatedAt
}

func PruneIdle(ctx context.Context) error {
	cutoff := date.Now(ctx).Add(-IdleLimit)
	_, err := model.Query[models.APIToken]().
		WhereGroup(func(q *model.Builder[models.APIToken]) *model.Builder[models.APIToken] {
			return q.WhereLt("last_used_at", cutoff).
				OrWhereGroup(func(q *model.Builder[models.APIToken]) *model.Builder[models.APIToken] {
					return q.WhereNull("last_used_at").WhereLt("created_at", cutoff)
				})
		}).
		Delete(ctx)

	return err
}

func Issue(r *web.Request, user models.User) (string, error) {
	plain := str.Random(48)
	token := models.APIToken{UserID: user.ID, TokenHash: Digest(plain)}

	return plain, model.Create(r, &token)
}

func Digest(token string) string {
	sum := sha256.Sum256([]byte(token))

	return hex.EncodeToString(sum[:])
}
