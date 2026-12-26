# Data Model: タイムラインの WebMCP ツールの強化

データは backend にも DB にも足さない。どれも読み込み済みの `Digest` (`shared/api/schemas.ts`) から作る、ツールの入力と返り値の形。

## ReadDigestsInput (読むツールの入力)

| 項目 | 型 | 必須 | 検証 |
|---|---|---|---|
| `from` | `YYYY-MM-DD` | いいえ | `z.iso.date()` |
| `to` | `YYYY-MM-DD` | いいえ | `z.iso.date()`。`from` があれば `from <= to` |
| `category` | `Category` | いいえ | `schemas.ts` の `category` |

`registerTool` が `toJSONSchema` に通すので、`transform` と `default` は使わない (`findArticlesInput` と同じ)。

## ReadDigestsResult (読むツールの返り値)

```ts
{
  loaded: { from: string; to: string } | null; // 読み込み済みの最も古い日と新しい日。Digest がなければ null
  digests: {
    entryDate: string;
    articles: ToolArticle[];               // カテゴリの固定順 → 日付の中の並び順
  }[];                                     // 新しい日から。絞り込みで記事が 0 件の日は入れない
  next: { to: string } | null;             // 7 日で打ち切ったとき、次に to に渡す日 (返した最も古い日の前日)
}
```

### ToolArticle (親)

- 見える親: `{ id, title, url, category, hot, repost, description?, children: ToolChild[] }`
  - `repost`: `firstPublishedOn !== undefined` (公開ページの「再掲載」の印と同じ、specs/018 FR-010)
  - `hot`: `!article.repost && article.hot` (`DigestPost` と同じ)
- 非公開記事の場所: `{ concealed: true, category, children: ToolChild[] }`

### ToolChild

- `{ id, title, url, category, hot, description? }`。子には再掲載の印を付けない (画面と同じ)。

### 絞り込みと打ち切り

1. `from` / `to` で日を絞る。
2. `category` があれば、そのカテゴリの親だけを残す (子は親に付いたまま)。記事が 0 件になった日は落とす。
3. 新しい日から 7 日分を返し、残りがあれば `next.to` に返した最も古い日の前日を入れる。

## ArticleHit (探すツールの返り値の 1 件、`shared/lib/find-articles.ts`)

今の `{ id, title, url, entryDate, category }` に足す:

| 項目 | 型 | 内容 |
|---|---|---|
| `hot` | `boolean` | その記事の HOT |
| `description` | `string?` | 100 字で切った概要 |
| `parentId` | `ArticleId?` | 子の記事のとき、親の ID。非公開の場所の子は親の中身を返さないので入れない |

`/ask` は `ArticleHit` のうち `title` だけをモデルに渡し (`picksPrompt`)、履歴には ID と日付だけを残す (`storedPick`)。足した項目は `/ask` のモデルにも保存にも届かない (FR-011)。

## ShowArticleInput (示すツールの入力)

| 項目 | 型 | 必須 | 検証 |
|---|---|---|---|
| `id` | 記事の ID | はい | `z.uuid()`。ブランド型は付けない (読み込み済みの記事と照らすだけ) |
| `entryDate` | `YYYY-MM-DD` | はい | `z.iso.date()` |

読み込み済みの Digest のうち `entryDate` の日の、見える親とすべての子から `id` を探す。なければ `{ error }` で返す。

## 共通: 概要の切り方

`description` が 100 字を超えたら、99 字 + 「…」にする。読むツールと探すツールで同じ関数を使う。
