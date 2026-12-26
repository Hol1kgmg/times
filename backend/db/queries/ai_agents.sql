-- name: ListAiAgents :many
SELECT ai_agents.*, users.login AS created_by_login
FROM ai_agents JOIN users ON users.id = ai_agents.created_by
ORDER BY issued_at DESC, ai_agents.id;

-- name: CreateAiAgent :one
INSERT INTO ai_agents (name, role, created_by, session_hours, login_token_hash, login_token_expires_at)
VALUES ($1, $2, $3, $4, $5, now() + interval '10 minutes')
RETURNING *, (SELECT login FROM users WHERE users.id = ai_agents.created_by)::text AS created_by_login;

-- name: ReissueAiAgentToken :one
-- 1 文で置き換えるので、前のトークンとセッションが新しいものと並んで生きる間がない
UPDATE ai_agents SET
    session_hours = $2, login_token_hash = $3, login_token_expires_at = now() + interval '10 minutes',
    session_token_hash = NULL, session_expires_at = NULL, issued_at = now(), revoked = false,
    -- 管理者が知りたいのは最後に渡したトークンが使われたかなので、前のトークンの分は残さない
    logged_in_at = NULL
WHERE ai_agents.id = $1
RETURNING *, (SELECT login FROM users WHERE users.id = ai_agents.created_by)::text AS created_by_login;

-- name: RevokeAiAgent :execrows
UPDATE ai_agents SET
    login_token_hash = NULL, login_token_expires_at = NULL,
    session_token_hash = NULL, session_expires_at = NULL, revoked = true
WHERE id = $1;

-- name: DeleteAiAgent :execrows
DELETE FROM ai_agents WHERE id = $1;

-- name: LogInAiAgent :one
-- SELECT と分けない。同時に使われても、後の UPDATE は先の確定後に WHERE を評価し直して 0 行になる (specs/030 research R2)
UPDATE ai_agents SET
    login_token_hash = NULL, login_token_expires_at = NULL,
    session_token_hash = sqlc.arg(new_session_hash)::bytea,
    session_expires_at = now() + make_interval(hours => session_hours), logged_in_at = now()
WHERE login_token_hash = sqlc.arg(token_hash)::bytea AND login_token_expires_at > now()
RETURNING *;

-- name: GetAiAgentBySession :one
SELECT * FROM ai_agents WHERE session_token_hash = sqlc.arg(session_hash)::bytea AND session_expires_at > now();

-- name: LogOutAiAgent :exec
UPDATE ai_agents SET session_token_hash = NULL, session_expires_at = NULL WHERE session_token_hash = sqlc.arg(session_hash)::bytea;
