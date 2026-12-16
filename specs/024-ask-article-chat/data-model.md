# Data Model: 悩みに近い記事を AI と探す (specs/024)

DB と OpenAPI は変えない。どれもブラウザの中だけの形で、Zod のスキーマとして持つ。

## ArticleHit (記事の掲載)

`findArticles` の結果の 1 行。Digest の 1 日分に載った 1 本の記事。

| 項目 | 型 | 元 |
|---|---|---|
| `id` | `ArticleId` (UUID のブランド型) | `article.id` / `childArticle.id` |
| `title` | string | 同上 |
| `url` | string (URL) | 同上 |
| `entryDate` | string (YYYY-MM-DD) | `digest.entryDate` |
| `category` | `Category` | 同上 |

- 対象: specs/023 の `findByTitle` と同じ。`concealed` の親は除き、その子は含める。
- 一意: `id`。再掲載は元の掲載の日に数え、元の掲載が読み込んだ範囲の外にある再掲載は含めない。隠した記事も含めない。

## FindArticlesInput (検索の条件)

| 項目 | 型 | 規則 |
|---|---|---|
| `keywords` | string[] | 1〜10 個。各 50 字まで。空白でない語が 1 つもなければ誤り (スキーマの `refine`)。照合の前に前後の空白を除き、空になった語は落とす (`findArticles`) |
| `category` | `Category`? | 指定したらそのカテゴリだけ |
| `from` / `to` | ISO 日付? | `entryDate` がその範囲 (両端を含む)。`from > to` は誤り |
| `limit` | int? | 1〜50。省略したら 20 (`findArticles` で補う。`.default()` は JSON Schema で必須になるため使わない) |

スキーマは JSON Schema に書き出す (`registerTool` の `toJSONSchema`) ので、transform を使わない。

照合: タイトルを小文字にして、小文字にした語のどれかを含めば当たり (OR)。

## FindArticlesResult (検索の結果)

| 項目 | 型 | 内容 |
|---|---|---|
| `articles` | `ArticleHit[]` | 当たった語の数の多い順 → `entryDate` の新しい順。`limit` 件まで |
| `truncated` | boolean | 上限で切ったら true |

ツールの返事はこれを `JSON.stringify` した文字列。

## Recommendation (推薦)

| 項目 | 型 | 内容 |
|---|---|---|
| `article` | `ArticleHit` | 候補の中から選ばれた掲載 |
| `reason` | string | 1〜120 字 |

検証 (FR-019): モデルの `picks` を、候補の鍵にあるもの・最初に出た鍵だけ・先頭から 5 件に絞ってから作る。

## AskState (`/ask` の状態)

```text
checking ──► unavailable                       (LanguageModel がない / "unavailable")
         ├─► downloadable ──[準備ボタン]──► downloading(progress) ──► ready
         ├─► downloading ───[準備ボタン]──► downloading(progress) ──► ready
         └─► ready ──[送る]──► thinking ──► ready (答えを足す)
                                        └─► error ──[もう一度]──► thinking
downloading ──► error ──[もう一度]──► downloading
```

- `ready` には、まだセッションを作っていない (`available`) 場合と作った後の場合がある。作る前なら最初の送信の中で作る (この間を「準備中」と出す)。
- 送る操作を押せるのは `ready` だけ。Digest が 0 件ならどの状態でも押せない。
- やりとり (悩みの文と、答え = 推薦の並びか「見つからなかった」) は画面の state だけに持つ。

## Exchange (1 回のやりとり)

| 項目 | 型 |
|---|---|
| `question` | string (1〜500 字) |
| `answer` | `Recommendation[]` (0 件なら「近い記事は見つからなかったです」) |
