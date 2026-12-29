ALTER TABLE ai_agents DROP CONSTRAINT ai_agents_role_check;
ALTER TABLE ai_agents ADD CONSTRAINT ai_agents_role_check CHECK (role IN ('operator', 'collector', 'analyst', 'editor'));

-- 1 記事 1 行。AI が出し直したら置き換え、決めた後も見送りを覚えておくために残す (specs/036)
CREATE TABLE category_proposals (
    -- 編集画面の保存はどこにも載らなくなった記事を消すので、候補が残っていても通るようにする
    article_id uuid PRIMARY KEY REFERENCES articles (id) ON DELETE CASCADE,
    from_category text NOT NULL CHECK (from_category IN ('セキュリティ', '開発技術', 'UIデザイン', 'AI', 'チーム・キャリア', '面白そうなツール・サービス', 'その他')),
    to_category text NOT NULL CHECK (to_category IN ('セキュリティ', '開発技術', 'UIデザイン', 'AI', 'チーム・キャリア', '面白そうなツール・サービス', 'その他')),
    reason text NOT NULL CHECK (reason ~ '\S'),
    -- 登録を消した後もどの AI の候補かをたどれるよう、外部キーにせず名前も写す
    agent_id uuid NOT NULL,
    agent_name text NOT NULL,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'applied', 'dismissed')),
    proposed_at timestamptz NOT NULL DEFAULT now(),
    decided_at timestamptz,
    CONSTRAINT category_proposals_change_check CHECK (from_category <> to_category),
    CONSTRAINT category_proposals_decided_check CHECK ((status = 'pending') = (decided_at IS NULL))
);

-- 親と元の掲載 (下書き・非公開も含めていちばん古い日付の掲載) が同じ Digest の子。編集画面の保存で親のカテゴリに上書きされる (specs/018)
CREATE VIEW category_followers AS
WITH originals AS (
    SELECT DISTINCT ON (da.article_id) da.article_id, da.digest_id, d.entry_date
    FROM digest_articles da JOIN digests d ON d.id = da.digest_id
    ORDER BY da.article_id, d.entry_date, d.created_at
)
SELECT c.id AS article_id, c.parent_id, o.entry_date
FROM articles c
JOIN originals o ON o.article_id = c.id
JOIN originals p ON p.article_id = c.parent_id AND p.digest_id = o.digest_id;
