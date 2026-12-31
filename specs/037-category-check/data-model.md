# Data Model: AI のカテゴリ判定との比較とまとめて反映

DB は変えない。どれも画面を開いている間だけ持つ。型の定義は `frontend/src/pages/category-check/model/check.ts` が正。

## 判定の結果 (`CheckRow`)

| 項目 | 内容 |
|---|---|
| `id` / `title` / `url` | 記事 |
| `category` | 判定したときのカテゴリ。反映した後も変えない (FR-018) |
| `answer` | `choice` (AI の判定) と `probabilities` (7 カテゴリの確率)、または `failed` |
| `applied` | なし・`sending`・`applied`・断られた理由 |

反映の状態は次のように進む。

```text
なし → sending → applied
              → 断られた理由 (not-reviewable / category-changed / same-category / unexpected)
              → なし (通信の失敗。もう一度反映の対象になる)
```

「しきい値以上」などの判定の結果は持たず、しきい値から毎回計算する (FR-011)。

## カテゴリの変更

`{ articleId, from, category }`。`from` は判定したときのカテゴリで、今と違えば backend が断る。すでに `category` になっていれば成功にする。

## CSV

1 行目は見出し。判定したすべての記事を、判定した順に入れる。

| 列 | 値 |
|---|---|
| URL | |
| タイトル | 数式で始まるものは先頭に `'` |
| 判定したときのカテゴリ | |
| AI の判定 | 判定できなければ空 |
| しきい値を通した後のカテゴリ | 届かなければ `未分類`。判定できなければ空 |
| カテゴリごとに 1 列 (7 列) | 確率。丸めない。判定できなければ空 |
| 判定 | `できた` / `できず` |
| 反映 | `済み` / `できず` / 空 |
| 反映できなかった理由 | 画面と同じ文言 |
