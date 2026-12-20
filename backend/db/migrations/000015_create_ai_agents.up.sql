-- 名前 1 つ = 1 行。再発行で上書きし、発行やログインのたびに行を増やさない (specs/030 FR-011)
-- sessions に入れないのは、管理者の照合 (bearerAuth) に AI のセッションが当たらないようにするため
CREATE TABLE ai_agents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL UNIQUE CHECK (name ~ '\S'),
    role text NOT NULL CHECK (role IN ('operator', 'collector', 'analyst')),
    created_by bigint NOT NULL REFERENCES users (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    session_hours integer NOT NULL CHECK (session_hours IN (1, 8, 24)),
    -- 平文は保存しない。1 回使うか無効にしたら NULL に戻す
    login_token_hash bytea UNIQUE,
    login_token_expires_at timestamptz,
    session_token_hash bytea UNIQUE,
    -- 延長しない (specs/030 FR-015)
    session_expires_at timestamptz,
    issued_at timestamptz NOT NULL DEFAULT now(),
    logged_in_at timestamptz,
    revoked_at timestamptz,
    CONSTRAINT ai_agents_login_token_check CHECK ((login_token_hash IS NULL) = (login_token_expires_at IS NULL)),
    CONSTRAINT ai_agents_session_check CHECK ((session_token_hash IS NULL) = (session_expires_at IS NULL)),
    -- 使ったトークンとログイン状態が同時に生きることはない
    CONSTRAINT ai_agents_single_credential_check CHECK (login_token_hash IS NULL OR session_token_hash IS NULL),
    CONSTRAINT ai_agents_revoked_check CHECK (revoked_at IS NULL OR (login_token_hash IS NULL AND session_token_hash IS NULL))
);
