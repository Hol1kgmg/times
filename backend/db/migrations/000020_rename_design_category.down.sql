ALTER TABLE articles DROP CONSTRAINT articles_category_check;
ALTER TABLE category_proposals DROP CONSTRAINT category_proposals_from_category_check;
ALTER TABLE category_proposals DROP CONSTRAINT category_proposals_to_category_check;
UPDATE articles SET category = 'UIデザイン' WHERE category = 'デザイン';
UPDATE category_proposals SET from_category = 'UIデザイン' WHERE from_category = 'デザイン';
UPDATE category_proposals SET to_category = 'UIデザイン' WHERE to_category = 'デザイン';
ALTER TABLE articles ADD CONSTRAINT articles_category_check CHECK (category IN ('セキュリティ', '開発技術', 'UIデザイン', 'AI', 'チーム・キャリア', '面白そうなツール・サービス', 'その他'));
ALTER TABLE category_proposals ADD CONSTRAINT category_proposals_from_category_check CHECK (from_category IN ('セキュリティ', '開発技術', 'UIデザイン', 'AI', 'チーム・キャリア', '面白そうなツール・サービス', 'その他'));
ALTER TABLE category_proposals ADD CONSTRAINT category_proposals_to_category_check CHECK (to_category IN ('セキュリティ', '開発技術', 'UIデザイン', 'AI', 'チーム・キャリア', '面白そうなツール・サービス', 'その他'));
