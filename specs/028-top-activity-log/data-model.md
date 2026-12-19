# Data Model: トップの公開 Digest 活動ログ

DB と OpenAPI は変えない。入力は既存の索引 (`DigestIndex`、`shared/api/schemas.ts` の `digestIndex`)。

## 入力: DigestIndex (既存)

| 項目 | 型 | 説明 |
|---|---|---|
| `digests[]` | `{ id, entryDate (YYYY-MM-DD), articleCount (0 以上) }` | 公開の Digest を新しい順に全件 |
| `since` | `YYYY-MM-DD` \| 省略 | 未ログインのタイムラインの範囲の始まり。公開が 0 件なら省略 |

## 出力: ActivityCell (表示側で作る)

| 項目 | 型 | 規則 |
|---|---|---|
| `date` | `YYYY-MM-DD` | 表示範囲の 1 日。範囲は「今日の週の日曜 − (週数 − 1) × 7 日」から今日まで (FR-002, FR-010) |
| `count` | 0 以上の整数 | 索引にその日があれば `articleCount`、なければ 0 |
| `level` | 0〜4 | `count = 0` なら 0、それ以外は `ceil(count / max × 4)` (max は表示範囲の最大 `count`)。1 件以上は必ず 1 以上 (FR-004) |
| `inRange` | boolean | `since` があり `since <= date <= 最新の公開日` (`digests[0].entryDate`)。枠で囲み、外なら読み上げに「公開範囲の外」を足す (FR-006, FR-007) |

並び: 列 = 週 (古い順)、列の中は日曜 → 土曜。今日より後の日は作らない。

## 合計 (FR-009)

1 年分 (53 週) の `count > 0` の日数と `count` の和。狭い画面で週を減らしても変えない。
