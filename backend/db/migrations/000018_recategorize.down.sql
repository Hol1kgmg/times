ALTER TABLE articles DROP CONSTRAINT articles_category_check;
-- チーム・キャリアは対応する旧名がないので「その他」に寄せる (specs/035)
UPDATE articles SET category = CASE category WHEN '開発技術' THEN 'IT系' WHEN 'UIデザイン' THEN 'UI系' WHEN 'AI' THEN 'AI系' ELSE 'その他' END WHERE category IN ('開発技術', 'UIデザイン', 'AI', 'チーム・キャリア');
ALTER TABLE articles ADD CONSTRAINT articles_category_check CHECK (category IN ('セキュリティ', 'IT系', 'UI系', 'AI系', '面白そうなツール・サービス', 'その他'));
