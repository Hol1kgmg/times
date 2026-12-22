package handler

import (
	"errors"
	"testing"
	"time"

	"github.com/Hol1kgmg/times/backend/internal/api"
	"github.com/Hol1kgmg/times/backend/internal/apperr"
	"github.com/Hol1kgmg/times/backend/internal/db"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// 状態は無効・ログイン中・未使用・終了の順に決まり、期限ちょうどは切れている。使える期限は使える間だけ返す
func TestAiAgentState(t *testing.T) {
	now := time.Date(2026, 12, 20, 0, 0, 0, 0, time.UTC)
	later := now.Add(time.Second)
	for name, tt := range map[string]struct {
		row    db.ListAiAgentsRow
		want   api.AiAgentState
		expiry *time.Time
	}{
		"期限内のトークンがあれば未使用":    {db.ListAiAgentsRow{LoginTokenExpiresAt: &later}, api.AiAgentUnused, &later},
		"期限ちょうどのトークンは終了":     {db.ListAiAgentsRow{LoginTokenExpiresAt: &now}, api.AiAgentEnded, nil},
		"期限内のセッションがあればログイン中": {db.ListAiAgentsRow{SessionExpiresAt: &later}, api.AiAgentActive, &later},
		"期限ちょうどのセッションは終了":    {db.ListAiAgentsRow{SessionExpiresAt: &now}, api.AiAgentEnded, nil},
		"ログアウトした登録は終了":       {db.ListAiAgentsRow{LoggedInAt: &now}, api.AiAgentEnded, nil},
		"無効にした登録は無効":         {db.ListAiAgentsRow{RevokedAt: &now}, api.AiAgentRevoked, nil},
	} {
		if got := toAiAgent(tt.row, now); got.State != tt.want || got.ExpiresAt != tt.expiry {
			t.Errorf("%s: got %s %v, want %s %v", name, got.State, got.ExpiresAt, tt.want, tt.expiry)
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
