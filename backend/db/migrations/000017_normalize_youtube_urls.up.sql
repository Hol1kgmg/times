-- 新しく追加する URL は画面で watch?v= にそろえるので、登録済みの URL も合わせないと同じ動画を重ねて登録できる (issue #411)
-- 同じ動画の二重登録があれば一意制約で失敗させる。どちらの記事を残すかは SQL では決められないため
UPDATE articles a SET url = 'https://www.youtube.com/watch?v=' || v.id
FROM (
    SELECT id AS article_id, coalesce(
        substring(url from '^https?://youtu\.be/([A-Za-z0-9_-]{11})(?:[?#]|$)'),
        substring(url from '^https?://(?:www\.|m\.)?youtube\.com/(?:shorts|live|embed)/([A-Za-z0-9_-]{11})(?:[/?#]|$)'),
        substring(url from '^https?://(?:www\.|m\.)?youtube\.com/watch\?(?:[^#]*&)?v=([A-Za-z0-9_-]{11})(?:[&#]|$)')
    ) AS id
    FROM articles
) v
WHERE v.article_id = a.id AND v.id IS NOT NULL AND a.url <> 'https://www.youtube.com/watch?v=' || v.id;
