-- name: ListArticlesForCategoryReview :many
-- 読む間に日付が変わっても漏れと重複が出ないよう、変わらない id の順に進める
SELECT a.id, a.title, a.url, a.category FROM articles a
WHERE a.created_by IN (SELECT id FROM users WHERE lower(login) = lower(sqlc.arg(admin_login)))
  AND (sqlc.narg(after_id)::uuid IS NULL OR a.id > sqlc.narg(after_id))
  AND NOT EXISTS (SELECT 1 FROM category_followers f WHERE f.article_id = a.id)
  AND (SELECT min(d.entry_date) FROM digest_articles da JOIN digests d ON d.id = da.digest_id
    WHERE da.article_id = a.id AND d.status <> 'draft')
    BETWEEN sqlc.arg(after)::date + 1 AND sqlc.arg(before)::date - 1
ORDER BY a.id LIMIT sqlc.arg(lim);

-- name: ListReviewableArticles :many
-- 期間は見ない。AI に伝えた期間と違う候補は管理者が見送る (specs/036 Assumptions)
SELECT a.id, a.category, p.status, p.from_category, p.to_category
FROM articles a LEFT JOIN category_proposals p ON p.article_id = a.id
WHERE a.id = ANY(sqlc.arg(ids)::uuid[])
  AND a.created_by IN (SELECT id FROM users WHERE lower(login) = lower(sqlc.arg(admin_login)))
  AND NOT EXISTS (SELECT 1 FROM category_followers f WHERE f.article_id = a.id)
  AND EXISTS (SELECT 1 FROM digest_articles da JOIN digests d ON d.id = da.digest_id
    WHERE da.article_id = a.id AND d.status <> 'draft');

-- name: UpsertCategoryProposal :exec
INSERT INTO category_proposals (article_id, from_category, to_category, reason, agent_id, agent_name)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (article_id) DO UPDATE SET from_category = EXCLUDED.from_category, to_category = EXCLUDED.to_category,
  reason = EXCLUDED.reason, agent_id = EXCLUDED.agent_id, agent_name = EXCLUDED.agent_name,
  status = 'pending', proposed_at = now(), decided_at = NULL;

-- name: WithdrawCategoryProposal :exec
-- 決めた候補は残す。見送りの記憶が消えると、同じ変更がまた候補に出るため
DELETE FROM category_proposals WHERE article_id = $1 AND status = 'pending';

-- name: ListCategoryProposals :many
-- lim が NULL なら全件。未決は件数を数えるために全部要る
SELECT p.article_id, p.from_category, p.to_category, p.reason, p.agent_name, p.proposed_at, p.decided_at,
  a.title, a.url, a.category AS current_category,
  parent.title AS parent_title, f.entry_date AS parent_entry_date,
  coalesce(c.titles, '{}')::text[] AS follower_titles
FROM category_proposals p
JOIN articles a ON a.id = p.article_id
LEFT JOIN category_followers f ON f.article_id = a.id
LEFT JOIN articles parent ON parent.id = f.parent_id
LEFT JOIN (
  SELECT g.parent_id, array_agg(x.title ORDER BY x.title, x.id) AS titles
  FROM category_followers g JOIN articles x ON x.id = g.article_id GROUP BY g.parent_id
) c ON c.parent_id = a.id
WHERE a.created_by = sqlc.arg(created_by) AND p.status = sqlc.arg(status)
ORDER BY coalesce(p.decided_at, p.proposed_at) DESC, p.article_id
LIMIT sqlc.narg(lim)::int;

-- name: LookupCategoryProposals :many
-- 候補が出た後に下書きだけになった記事は、編集中なので AI に読ませない (specs/036 FR-005)
SELECT p.article_id, p.status, p.from_category, p.to_category, p.reason, a.title, a.url, a.category AS current_category,
  EXISTS (SELECT 1 FROM category_followers f WHERE f.article_id = a.id) AS follows_parent
FROM category_proposals p JOIN articles a ON a.id = p.article_id
WHERE p.article_id = ANY(sqlc.arg(ids)::uuid[])
  AND a.created_by IN (SELECT id FROM users WHERE lower(login) = lower(sqlc.arg(admin_login)))
  AND EXISTS (SELECT 1 FROM digest_articles da JOIN digests d ON d.id = da.digest_id
    WHERE da.article_id = a.id AND d.status <> 'draft');

-- name: CountDecidedProposals :one
SELECT count(*) FILTER (WHERE p.status = 'applied') AS applied, count(*) FILTER (WHERE p.status = 'dismissed') AS dismissed
FROM category_proposals p JOIN articles a ON a.id = p.article_id
WHERE a.created_by = $1;

-- name: ListCategoryPlacements :many
-- 記事のカテゴリを変えると表示が変わる掲載。一緒に変わる子がほかの日に単独で載っていれば、その日も入る
SELECT x.article_id::uuid AS article_id, d.entry_date
FROM (
  SELECT da.article_id, da.digest_id FROM digest_articles da WHERE da.article_id = ANY(sqlc.arg(ids)::uuid[])
  UNION
  SELECT f.parent_id, da.digest_id FROM category_followers f JOIN digest_articles da ON da.article_id = f.article_id
  WHERE f.parent_id = ANY(sqlc.arg(ids)::uuid[])
) x JOIN digests d ON d.id = x.digest_id
-- 親の元の掲載の日に出る子は親のカテゴリに出るので、自分のカテゴリを変えても表示は変わらない
WHERE NOT EXISTS (
  SELECT 1 FROM articles a JOIN digest_articles p ON p.article_id = a.parent_id AND p.digest_id = x.digest_id
  WHERE a.id = x.article_id AND NOT EXISTS (
    SELECT 1 FROM digest_articles o JOIN digests e ON e.id = o.digest_id
    WHERE o.article_id = a.parent_id AND e.entry_date < d.entry_date)
)
ORDER BY x.article_id, d.entry_date;

-- name: DecideCategoryProposals :many
-- 画面で見た候補と違うものは決めない。開いている間に AI が置き換えられるため (specs/036 research R3)
UPDATE category_proposals p SET status = sqlc.arg(status), decided_at = now()
FROM (SELECT unnest(sqlc.arg(ids)::uuid[]) AS id, unnest(sqlc.arg(from_categories)::text[]) AS from_category,
  unnest(sqlc.arg(to_categories)::text[]) AS to_category) seen, articles a
WHERE p.article_id = seen.id AND p.from_category = seen.from_category AND p.to_category = seen.to_category AND p.status = 'pending'
  AND a.id = p.article_id AND a.created_by = sqlc.arg(created_by)
RETURNING p.article_id, p.from_category, a.category AS current_category,
  EXISTS (SELECT 1 FROM category_followers f WHERE f.article_id = p.article_id) AS follows_parent;

-- name: SetCategoryWithFollowers :exec
UPDATE articles SET category = sqlc.arg(category)
WHERE id = sqlc.arg(id) OR id IN (SELECT f.article_id FROM category_followers f WHERE f.parent_id = sqlc.arg(id));

-- name: ReopenCategoryProposal :execrows
UPDATE category_proposals p SET status = 'pending', decided_at = NULL
FROM articles a
WHERE p.article_id = sqlc.arg(article_id) AND p.status = 'dismissed'
  AND a.id = p.article_id AND a.created_by = sqlc.arg(created_by);
