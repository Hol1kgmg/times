package auth

import (
	"context"
	"time"

	"github.com/Hol1kgmg/times/backend/internal/api"
	"github.com/google/uuid"
)

// Principal は Bearer の照合に成功した管理者と session。newRouter の AuthenticationFunc が request context に載せる。
type Principal struct {
	UserID    int64
	Login     string
	ExpiresAt time.Time
	TokenHash []byte
}

type ctxKey struct{}

func WithPrincipal(ctx context.Context, p Principal) context.Context {
	return context.WithValue(ctx, ctxKey{}, p)
}

func PrincipalFrom(ctx context.Context) (Principal, bool) {
	p, ok := ctx.Value(ctxKey{}).(Principal)
	return p, ok
}

// AgentPrincipal は照合に成功した AI の session。管理者の Principal と型も key も分け、取り違えた handler が通らないようにする。
type AgentPrincipal struct {
	ID          uuid.UUID
	Name        string
	Role        api.AiRole
	ExpiresAt   time.Time
	SessionHash []byte
}

type agentCtxKey struct{}

func WithAgentPrincipal(ctx context.Context, p AgentPrincipal) context.Context {
	return context.WithValue(ctx, agentCtxKey{}, p)
}

func AgentPrincipalFrom(ctx context.Context) (AgentPrincipal, bool) {
	p, ok := ctx.Value(agentCtxKey{}).(AgentPrincipal)
	return p, ok
}
