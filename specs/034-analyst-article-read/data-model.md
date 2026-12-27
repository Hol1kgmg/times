# Data Model: 解析のロールの AI が、登録済みの記事を期間で読み、検索・絞り込みする

DB のスキーマは変えない。既存の `digests`・`articles`・`digest_articles` を読むだけ。

## 期間 (Range)

| 項目 | 型 | 規則 |
|---|---|---|
| `after` | date | 必須。この日付を含まない |
| `before` | date | 必須。この日付を含まない |

- `after < before` (FR-003)
- `before − after − 1 ≤ 366` (間に入る日付の数。FR-003)

## backend の応答

既存の `DigestPage` / `Digest` / `Article` / `ChildArticle` をそのまま使う (`toDigest(..., public=false)`)。`concealed` は付かない。

## 掲載の行 (Placement): ツールの返り値の 1 件

`Digest[]` から作る。1 つの掲載 = 1 行。

| 項目 | 元 | 備考 |
|---|---|---|
| `id` | `Article.id` / `ChildArticle.id` | |
| `title` | `title` | |
| `url` | `url` | |
| `category` | `category` | 再掲載の親は、その日のカテゴリ (既存の `toDigest` と同じ) |
| `description` | `description` | `shortDescription` で 100 字に切る。ないときは省く |
| `entryDate` | `Digest.entryDate` | |
| `status` | `Digest.status` | `draft` / `published` / `private` |
| `hot` | `hot` | |
| `hidden` | `hidden` | |
| `repost` | `repost` | |
| `parentId` | 親の `Article.id` | 子だけ |

- `listed=false` の親は行にしない (子の `parentId` には入れる)。
- 並び: `entryDate` の新しい順、同じ日は Digest の中の順 (親 → その子)。
- 返さないもの: `created_by`、AI の登録の識別子、`originalStatus`・`firstPublishedOn` などの編集用の項目 (FR-006)。

## ツールの入力 (find_registered_articles)

| 項目 | 型 | 既定 | 規則 |
|---|---|---|---|
| `after` | date | — | 必須。期間の規則 |
| `before` | date | — | 必須。期間の規則 |
| `keywords` | string[] | — | 1〜10 個、各 50 字以内、空白でない語を 1 つ以上。タイトルか URL にどれか 1 つを含めば当たる |
| `category` | Category | — | |
| `status` | DigestStatus | — | |
| `hot` | boolean | — | |
| `hidden` | boolean | — | |
| `domain` | string | — | 1〜253 字。ホスト名だけ (URL や空白入りは断る)。日本語ドメインは Punycode にそろえて比べる。ホストが同じか、そのサブドメイン |
| `limit` | int | 20 | 1〜50 |

`registerTool` が `toJSONSchema` に通すので、`transform` と `default` は使わない (既存の `findArticlesInput` と同じ)。

## ツールの返り値

`{ articles: Placement[], truncated: boolean }`。検索語があるときは、当たった語の数の多い順に並べ、同点は上の並びのまま。
