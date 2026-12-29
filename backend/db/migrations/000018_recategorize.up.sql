ALTER TABLE articles DROP CONSTRAINT articles_category_check;
UPDATE articles SET category = CASE category WHEN 'IT系' THEN '開発技術' WHEN 'UI系' THEN 'UIデザイン' ELSE 'AI' END WHERE category IN ('IT系', 'UI系', 'AI系');
ALTER TABLE articles ADD CONSTRAINT articles_category_check CHECK (category IN ('セキュリティ', '開発技術', 'UIデザイン', 'AI', 'チーム・キャリア', '面白そうなツール・サービス', 'その他'));
