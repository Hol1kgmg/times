# Contract: サーバー関数

`frontend/src/pages/category-check/api/category-check.ts`。どれも `requireAdminToken` を通し (backend を呼ばない `judgeArticles` は、backend にセッションを照合する `requireVerifiedAdmin`)、入力を Zod で検証する。backend の契約は `backend/api/openapi.yaml` の `listArticlesForCategoryCheck` と `recategorizeArticles` が正。

## `loadCheckPage` (GET)

- 入力: `{ from, to, cursor? }`。日付は両端を含む。`from <= to`、366 日以内
- 出力: `{ items: CheckArticle[], next?: ArticleId }`
- backend: `GET /articles/category-check?after=<from の前日>&before=<to の翌日>&cursor=`

## `judgeArticles` (POST)

- 入力: `{ articles: { url, title }[] }`。1〜10 件。url は 2000 字、title は 500 字まで
- 出力: `(Answer | "failed")[]`。入力と同じ順・同じ件数
- 失敗: AI の無料枠が尽きたときだけ全体を失敗させる
- 記事・Digest・キャッシュに触れない

## `recategorizeArticles` (POST)

- 入力: `{ items: { articleId, from, category }[] }`。1〜100 件 (openapi.yaml と同じ)
- 出力: `{ articleId, reason }[]`。反映できなかった記事だけ
- backend: `POST /articles/recategorize`。返った `entryDates` のキャッシュを消す
