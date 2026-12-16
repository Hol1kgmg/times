# Data Model: /ask から離れても ask AI を続けて動かす

ブラウザに保存するもの (`times.ask.history`・`times.ask.dropOldest`) は specs/025 のまま変えない。ここではタブの中だけで持つストアの形を決める。

## AskStore (タブに 1 つ、保存しない)

| 項目 | 型 | 意味 |
|---|---|---|
| `state` | `AskState` (specs/024 のまま) | ask AI の状態。`thinking` が「待っている問いがある」 |
| `pending` | `{ id, question } \| undefined` | いちばん最近送った問い。答えが出ても残るが、`state` が待つ・失敗でなければ使わない (specs/025 のまま) |
| `exchanges` | `Exchange[]` | やりとりの並び (保存しなかった分を含む)。specs/025 のまま |
| `persist` | `"loading" \| "storage" \| "memory"` | 履歴を読んだか・保存できるか |
| `dropOldest` | `boolean` | 上限に達したら古いものから消すか |

ストアの外 (同じモジュールの変数) に持つもの: base の `PromptSession`・作りかけの `Promise`・止めるための `AbortController`・`/ask` を見ている数・`beforeunload` のリスナー。描画に使わないので、購読者に知らせない。

## 状態の移り変わり (待っている問い)

```text
ready ──send──▶ thinking(preparing) ──▶ thinking ──答え──▶ ready   (履歴に足す。見ていなければ成功のトースト)
                     │                     ├──失敗──▶ error(ask) (見ていなければ失敗のトースト)
                     └─────────────────────┴──stop──▶ ready      (トーストなし)
```

- `thinking` に入ったら `beforeunload` を付け、出たら外す。
- 出たときに `/ask` を見ていなければ base の `PromptSession` を片付ける (research R5)。
