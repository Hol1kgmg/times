package handler

import (
	"context"
	"errors"

	"github.com/Hol1kgmg/times/backend/internal/api"
	"github.com/Hol1kgmg/times/backend/internal/apperr"
	"github.com/Hol1kgmg/times/backend/internal/auth"
	"github.com/Hol1kgmg/times/backend/internal/db"
	"github.com/jackc/pgerrcode"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

func (s *Server) ListAiAgents(ctx context.Context, _ api.ListAiAgentsRequestObject) (api.ListAiAgentsResponseObject, error) {
	rows, err := s.q.ListAiAgents(ctx)
	if err != nil {
		return nil, err
	}
	items := make([]api.AiAgent, len(rows))
	for i, r := range rows {
		items[i] = toAiAgent(r)
	}
	return api.ListAiAgents200JSONResponse{Items: items}, nil
}

func (s *Server) CreateAiAgent(ctx context.Context, req api.CreateAiAgentRequestObject) (api.CreateAiAgentResponseObject, error) {
	p, ok := auth.PrincipalFrom(ctx)
	if !ok {
		return nil, apperr.Unauthorized("no session in context")
	}
	token, err := auth.NewToken()
	if err != nil {
		return nil, err
	}
	row, err := s.q.CreateAiAgent(ctx, db.CreateAiAgentParams{
		Name: req.Body.Name, Role: string(req.Body.Role), CreatedBy: p.UserID,
		SessionHours: int32(req.Body.SessionHours), LoginTokenHash: auth.Hash(token),
	})
	if err != nil {
		return nil, aiAgentError(err)
	}
	return api.CreateAiAgent201JSONResponse{Agent: toAiAgent(db.ListAiAgentsRow(row)), Token: token}, nil
}

func (s *Server) ReissueAiAgentToken(ctx context.Context, req api.ReissueAiAgentTokenRequestObject) (api.ReissueAiAgentTokenResponseObject, error) {
	token, err := auth.NewToken()
	if err != nil {
		return nil, err
	}
	row, err := s.q.ReissueAiAgentToken(ctx, db.ReissueAiAgentTokenParams{
		ID: req.Id, SessionHours: int32(req.Body.SessionHours), LoginTokenHash: auth.Hash(token),
	})
	if err != nil {
		return nil, aiAgentError(err)
	}
	return api.ReissueAiAgentToken201JSONResponse{Agent: toAiAgent(db.ListAiAgentsRow(row)), Token: token}, nil
}

func (s *Server) RevokeAiAgentToken(ctx context.Context, req api.RevokeAiAgentTokenRequestObject) (api.RevokeAiAgentTokenResponseObject, error) {
	n, err := s.q.RevokeAiAgent(ctx, req.Id)
	if err != nil {
		return nil, err
	}
	if n == 0 {
		return nil, aiAgentError(pgx.ErrNoRows)
	}
	return api.RevokeAiAgentToken204Response{}, nil
}

func (s *Server) DeleteAiAgent(ctx context.Context, req api.DeleteAiAgentRequestObject) (api.DeleteAiAgentResponseObject, error) {
	n, err := s.q.DeleteAiAgent(ctx, req.Id)
	if err != nil {
		return nil, err
	}
	if n == 0 {
		return nil, aiAgentError(pgx.ErrNoRows)
	}
	return api.DeleteAiAgent204Response{}, nil
}

// CreateAiSession は AI のログイン。使えない理由は区別して返さない (specs/030 FR-014)。
func (s *Server) CreateAiSession(ctx context.Context, req api.CreateAiSessionRequestObject) (api.CreateAiSessionResponseObject, error) {
	session, err := auth.NewToken()
	if err != nil {
		return nil, err
	}
	row, err := s.q.LogInAiAgent(ctx, db.LogInAiAgentParams{
		NewSessionHash: auth.Hash(session), TokenHash: auth.Hash(req.Body.Token),
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, apperr.Unauthorized("login token is not usable")
	}
	if err != nil {
		return nil, err
	}
	return api.CreateAiSession201JSONResponse{
		Token:   session,
		Session: api.AiSession{Name: row.Name, Role: api.AiRole(row.Role), ExpiresAt: *row.SessionExpiresAt},
	}, nil
}

func (s *Server) GetCurrentAiSession(ctx context.Context, _ api.GetCurrentAiSessionRequestObject) (api.GetCurrentAiSessionResponseObject, error) {
	p, ok := auth.AgentPrincipalFrom(ctx)
	if !ok {
		return nil, apperr.Unauthorized("no ai session in context")
	}
	return api.GetCurrentAiSession200JSONResponse{Name: p.Name, Role: p.Role, ExpiresAt: p.ExpiresAt}, nil
}

func (s *Server) DeleteCurrentAiSession(ctx context.Context, _ api.DeleteCurrentAiSessionRequestObject) (api.DeleteCurrentAiSessionResponseObject, error) {
	p, ok := auth.AgentPrincipalFrom(ctx)
	if !ok {
		return nil, apperr.Unauthorized("no ai session in context")
	}
	if err := s.q.LogOutAiAgent(ctx, p.SessionHash); err != nil {
		return nil, err
	}
	return api.DeleteCurrentAiSession204Response{}, nil
}

func aiAgentError(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound("ai agent not found")
	}
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.ConstraintName == "ai_agents_name_key" {
		return apperr.AiAgentNameTaken("ai agent name is already taken")
	}
	// RE2 の \S は ASCII の空白しか除かず、全角スペースだけの名前は OpenAPI を通って DB の CHECK で落ちる
	if errors.As(err, &pg) && pg.Code == pgerrcode.CheckViolation {
		return apperr.ValidationFailed(pg.ConstraintName + " violated")
	}
	return err
}

func toAiAgent(r db.ListAiAgentsRow) api.AiAgent {
	return api.AiAgent{
		Id: r.ID, Name: r.Name, Role: api.AiRole(r.Role), Revoked: r.Revoked,
		// ログアウトだけがセッションを消し、ログインの記録と無効の印を残す
		LoggedOut:    r.LoggedInAt != nil && !r.Revoked && r.SessionTokenHash == nil,
		SessionHours: api.AiSessionHours(r.SessionHours), IssuedAt: r.IssuedAt, LoggedInAt: r.LoggedInAt, CreatedBy: r.CreatedByLogin,
	}
}
