ALTER TABLE ai_agents DROP CONSTRAINT ai_agents_revoked_check;
ALTER TABLE ai_agents ADD COLUMN revoked_at timestamptz;
-- 止めた日時は捨てたので、戻した時刻で埋める
UPDATE ai_agents SET revoked_at = now() WHERE revoked;
ALTER TABLE ai_agents DROP COLUMN revoked;
ALTER TABLE ai_agents ADD CONSTRAINT ai_agents_revoked_check
    CHECK (revoked_at IS NULL OR (login_token_hash IS NULL AND session_token_hash IS NULL));
