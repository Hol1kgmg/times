# Data Model: カテゴリの変更候補

## `category_proposals` (000019)

| 列 | 型 | 制約 | 意味 |
|---|---|---|---|
| `article_id` | uuid | PK、`articles` を参照、`ON DELETE CASCADE` | 1 記事 1 行。記事と一緒に消える (FR-018) |
| `from_category` | text | NOT NULL、固定の 7 つ | 保存したときの記事のカテゴリ |
| `to_category` | text | NOT NULL、固定の 7 つ、`from_category` と違う | 候補 |
| `reason` | text | NOT NULL、空白だけを断る | AI が書いた理由。200 字までは OpenAPI で見る |
| `agent_id` | uuid | NOT NULL、外部キーなし (R7) | 保存した AI の登録 |
| `agent_name` | text | NOT NULL | 保存したときの登録の名前 |
| `status` | text | `pending` / `applied` / `dismissed` | 未決・反映した・見送った |
| `proposed_at` | timestamptz | NOT NULL DEFAULT now() | |
| `decided_at` | timestamptz | `pending` のときだけ NULL | |

`ai_agents.role` の CHECK に `editor` を足す。down は編集のロールの登録を消してから CHECK を戻す。

## ビュー `category_followers`

`article_id` (一緒に変わる子)、`parent_id`、`entry_date` (親子の元の掲載の日付)。定義は R1。

## 状態

```mermaid
stateDiagram-v2
  [*] --> pending: 保存
  pending --> pending: 保存 (置き換え)
  pending --> applied: 反映
  pending --> dismissed: 見送り
  dismissed --> pending: 管理者が戻す / 変更前後が違う候補の保存
  applied --> pending: 新しい候補の保存
```

表示の状態 (`ready`・`blocked`・`applied`・`dismissed`) は読むたびに決める。`pending` のうち次のどちらかなら `blocked`、ほかは `ready`。両方に当たれば上を返す。

1. `follows-parent`: `category_followers` にある
2. `category-changed`: 記事の今のカテゴリが `from_category` と違う

## 保存しない理由

上から順に判定する。

| 理由 | 条件 |
|---|---|
| `not-reviewable` | 記事がない、管理者の記事でない、下書きにしか載っていない、一緒に変わる子 |
| `same-category` | 今のカテゴリと同じ。未決の候補があれば、取り下げた判定を反映できないよう行を消す。決めた候補は残す |
| `dismissed` | 見送った候補と、変更前 (= 今のカテゴリ) と変更後が同じ |
