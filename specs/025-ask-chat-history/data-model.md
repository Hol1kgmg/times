# Data Model: /ask のチャットの履歴 (specs/025)

DB と OpenAPI は変えない。どれもブラウザの中だけの形で、`pages/ask/model/history.ts` の Zod のスキーマとして持つ。保存の鍵と値の形は [contracts/ask-history-storage.md](contracts/ask-history-storage.md)。

## StoredPick (残す推薦)

| 項目 | 型 | 規則 |
|---|---|---|
| `articleId` | `ArticleId` (`shared/api` の `articleId`、UUID のブランド型) | 必須 |
| `entryDate` | string (`YYYY-MM-DD`) | 必須。掲載の鍵の片方 |
| `reason` | string | 1〜120 字 (specs/024 の推薦の理由と同じ) |

タイトル・URL・カテゴリは持たない (FR-002)。

## StoredExchange (履歴の 1 件)

| 項目 | 型 | 規則 |
|---|---|---|
| `id` | string (UUID) | 消すときの鍵 |
| `askedAt` | string (ISO 8601 の日時) | 答えが出た日時 |
| `question` | string | specs/024 の `question` と同じ (前後の空白を除いて 1〜500 字) |
| `picks` | `StoredPick[]` | 0〜5 件。0 件は「近い記事は見つからなかった」 |

- 並びは配列の順 = 古い順。表示は逆の順 (上が新しい、FR-008)。
- 読むときは要素ごとに `safeParse` し、通らない要素は捨てる (FR-007)。

## History (履歴)

`StoredExchange[]`、30 件まで (`HISTORY_MAX`)。

### addExchange(history, exchange, dropOldest) → { history, saved }

| 前の件数 | dropOldest | 結果 |
|---|---|---|
| 30 未満 | どちらでも | 末尾に足す。`saved: true` |
| 30 | false (既定) | 変えない。`saved: false` |
| 30 | true | 先頭を落として末尾に足す。`saved: true` |

## ResolvedRecommendation (表示用の推薦)

`resolvePicks(picks, digests)` の結果。

| 項目 | 型 | 内容 |
|---|---|---|
| `entryDate` | string | `StoredPick.entryDate` |
| `article` | `ArticleHit \| undefined` | `listedArticles(digests)` に (`articleId`, `entryDate`) があれば今の情報、なければ `undefined` (「いまは公開してない記事です」) |
| `reason` | string | `StoredPick.reason` |

件数と順は `picks` のまま (FR-010)。

## 画面の state (`AskView`)

| state | 型 | 内容 |
|---|---|---|
| `exchanges` | `(StoredExchange & { saved: boolean })[]` | 並べるやりとり。履歴から戻したものは `saved: true`。新しい答えは `addExchange` の `saved` |
| `dropOldest` | boolean | 設定。既定 false |
| `persist` | `"loading" \| "storage" \| "memory"` | 読み込む前 / localStorage に残せる / 残せない |

`AskState` (specs/024) は変えない。
