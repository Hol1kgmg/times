# Contracts: カテゴリの変更候補の API

スキーマの正は `backend/api/openapi.yaml`。ここには使う側 (#423・#437・#438) が要る決まりだけを書く。どの操作も、入力の誤りは 400 `/problems/validation-failed`、許していない相手は 401 `/problems/unauthorized`。

| 操作 | 認可 | 入力 | 応答 |
|---|---|---|---|
| `GET /articles/category-review` | `editorAuth` | `after`・`before` (両端を含まず間は 366 日以内)、`cursor` (前の応答の `next`) | 200 `{items: [{id, title, url}], next?}`。50 件ずつ。`next` がなければ終わり |
| `POST /category-proposals` | `editorAuth` | `{items: [{articleId, category, reason}]}` 1〜100 件。`reason` は 1〜200 字。同じ記事が 2 回以上あれば、最後のものだけを使う | 200 `{skipped: [{articleId, reason}]}`。`skipped` にない記事は保存した。`same-category` の記事に未決の候補があれば取り下げる (行を消す) |
| `GET /category-proposals/lookup` | `editorAuth` | `id` を 1〜50 件 (`?id=…&id=…`)。候補の ID は記事の ID | 200 `{items: [{articleId, title, url, state, from, to, currentCategory, reason, blockReason?}], missing: [id]}`。指定した順。`blockReason` は `blocked` だけ。候補がない ID と、下書きにしか載っていない記事の ID は `missing` |
| `GET /category-proposals` | `bearerAuth` | `state` を 1 つ以上 (`?state=ready&state=blocked`) | 200 `{items, counts: {ready, blocked, applied, dismissed}}` |
| `POST /category-proposals/apply` | `bearerAuth` | `{items: [{articleId, from, category}]}` 1〜100 件。`from` と `category` は画面で見た変更前と変更後のカテゴリ。同じ記事が 2 回以上あれば、最後のものだけを使う | 200 `{entryDates, failed: [{articleId, reason}]}` |
| `POST /category-proposals/dismiss` | `bearerAuth` | 反映と同じ | 200 `{failed}` |
| `POST /category-proposals/{id}/reopen` | `bearerAuth` | `id` は記事の ID | 204。見送った候補がなければ 404 |

## 一覧の `items`

- 並びは `ready` → `blocked` → `dismissed` → `applied`。未決は保存した日時の、決めたものは決めた日時の新しい順。`applied` と `dismissed` は 100 件まで (`counts` は全件)
- どの状態にも入る: `articleId`・`title`・`url`・`state`・`from`・`to`・`currentCategory`・`reason`・`agentName`・`proposedAt`
- `decidedAt`: `applied`・`dismissed` だけ
- `ready` だけ: `placements` (`{entryDate, repost}`、古い順)、`followers` (一緒に変わる子のタイトル。いなければ空)
- `blocked` だけ: `blocked` (`{reason, parent?}`)。`parent` は `follows-parent` のときの `{title, entryDate}` で、`entryDate` が編集画面の日付

## 失敗の理由

| `reason` | 意味 | 出る操作 |
|---|---|---|
| `proposal-changed` | 画面で見た候補がもう未決にない (決めた・置き換わった・消えた) | 反映・見送り |
| `follows-parent`・`category-changed` | 変更不可になった | 反映 |
| `unexpected` | 想定外の失敗。候補は未決のまま | 反映 |

`entryDates` は、反映で表示が変わった Digest の日付 (重複なし、古い順)。`purgeDigestCaches` に渡す。

## WebMCP のツール (#437・#438・#443)

編集のロールのときだけ登録する。認可は backend の `editorAuth` が行う。セッションが切れているかロールが違えば、ログインし直すように `isError` で返す。

| ツール | ページ | 入力 | 返り値 |
|---|---|---|---|
| `list_articles_to_review` | `/ai/articles` | `after`・`before`・`cursor` (`GET /articles/category-review` と同じ) | `{instructions, criteria, items, next?}`。`instructions` は迷ったときの順番、`criteria` はカテゴリごとの基準 |
| `get_category_proposals` | `/ai/articles` | `ids` (1〜50 件) | `{instructions, criteria, items, missing}`。`items` と `missing` は `GET /category-proposals/lookup` と同じ |
| `save_category_proposals` | `/ai/category-proposals` | `items` (`POST /category-proposals` と同じ) | `{skipped}` (同じ) |
