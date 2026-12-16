# Data Model: /ask と timeline の検索の効果を測る

保存するデータはない。ブラウザから `/open` へ送るイベントと、タブのメモリに持つ判定用の集合だけ。

## 列挙 (`shared/api/metrics.ts`)

| 名前 | 値 |
|---|---|
| `articlePlacements` | `top` / `timeline` / `timeline_search` / `ask` / `ask_history` |
| `askAiPlacements` | `top` / `timeline` / `timeline_search` |
| `durationBands` | `lt5s` / `5to15s` / `15to30s` / `30to60s` / `60s_plus` |

`ask_search` の終わり方 (`answered` / `failed` / `stopped` / `left`) は、終わり方ごとに付ける値が違うので、`report.ts` の `AskSearch` 型と `open.server.ts` の zod の `discriminatedUnion("outcome", ...)` で表す。

## イベント

形は [contracts/open-events.md](./contracts/open-events.md)。

## タブのメモリ (`ask-store.ts`)

| 名前 | 中身 | 足すとき | 使うとき |
|---|---|---|---|
| `answeredHere` | そのタブで答えが出たやりとりの ID | `send` で答えが出たとき | 推薦のクリックの `ask` / `ask_history`、表示を送るか |
| `clicked` | 推薦のクリックを送ったやりとりの ID | 推薦のクリックを送ったとき | そのやりとりの 2 回目からのクリックを `ask_history` にする |
| `viewed` | 表示を送ったやりとりの ID | `ask_answer_view` を送ったとき | 同じ答えで 2 回送らない |
| `startedAt` | 問いを送った時刻 (`performance.now()`) | `send` の始め | `ask_search` の時間の帯 |

## 問いの終わり方の遷移

```
send ─┬─ 答え ─────────────── answered (away = /ask の外にいたか, recommended_count)
      ├─ 失敗 ─────────────── failed   (away)
      ├─ 止めるボタン ─────── stopped
      └─ pagehide (待つ間) ── left
```

どの道でも 1 つの問いにつき 1 回だけ送る。
