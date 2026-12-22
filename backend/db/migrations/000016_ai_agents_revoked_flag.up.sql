-- 止めた日時はどこからも読まれず、持つのは止めたかどうかだけでよい (issue #385)
ALTER TABLE ai_agents ADD COLUMN revoked boolean NOT NULL DEFAULT false;
UPDATE ai_agents SET revoked = revoked_at IS NOT NULL;
ALTER TABLE ai_agents DROP CONSTRAINT ai_agents_revoked_check;
ALTER TABLE ai_agents DROP COLUMN revoked_at;
ALTER TABLE ai_agents ADD CONSTRAINT ai_agents_revoked_check
    CHECK (NOT revoked OR (login_token_hash IS NULL AND session_token_hash IS NULL));
