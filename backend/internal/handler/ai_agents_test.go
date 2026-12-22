package handler

import (
	"errors"
	"testing"
	"time"

	"github.com/Hol1kgmg/times/backend/internal/apperr"
	"github.com/Hol1kgmg/times/backend/internal/db"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// ログアウトしたと返すのは、ログインした後にセッションだけが消えた登録
func TestToAiAgentLoggedOut(t *testing.T) {
	at := time.Now()
	for name, tc := range map[string]struct {
		row  db.ListAiAgentsRow
		want bool
	}{
		"ログインした後にセッションが消えた": {db.ListAiAgentsRow{LoggedInAt: &at}, true},
		"ログインしてセッションが残っている": {db.ListAiAgentsRow{LoggedInAt: &at, SessionTokenHash: []byte{1}}, false},
		"まだログインしていない":       {db.ListAiAgentsRow{}, false},
		"ログインした後に無効にした":     {db.ListAiAgentsRow{LoggedInAt: &at, Revoked: true}, false},
	} {
		if got := toAiAgent(tc.row).LoggedOut; got != tc.want {
			t.Errorf("%s: got %v, want %v", name, got, tc.want)
		}
	}
}

// 名前の重複は専用の 400、空白だけの名前は 400、ない登録は 404、ほかの DB の失敗はそのまま (500)
func TestAiAgentError(t *testing.T) {
	down := errors.New("connection refused")
	for err, want := range map[error]string{
		&pgconn.PgError{Code: "23505", ConstraintName: "ai_agents_name_key"}:   "/problems/ai-agent-name-taken",
		&pgconn.PgError{Code: "23514", ConstraintName: "ai_agents_name_check"}: "/problems/validation-failed",
		pgx.ErrNoRows: "/problems/not-found",
		down:          "",
	} {
		var e *apperr.Error
		got := aiAgentError(err)
		if errors.As(got, &e) != (want != "") || (e != nil && e.Type != want) {
			t.Errorf("%v: got %v, want %q", err, got, want)
		}
	}
}
