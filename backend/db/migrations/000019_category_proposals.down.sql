DROP VIEW category_followers;
DROP TABLE category_proposals;
-- 前のロールの一覧に editor はないので、登録ごと消す
DELETE FROM ai_agents WHERE role = 'editor';
ALTER TABLE ai_agents DROP CONSTRAINT ai_agents_role_check;
ALTER TABLE ai_agents ADD CONSTRAINT ai_agents_role_check CHECK (role IN ('operator', 'collector', 'analyst'));
