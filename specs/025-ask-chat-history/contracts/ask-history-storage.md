# Contract: /ask の履歴の保存の形 (localStorage)

読み書きするのは `pages/ask/model/history.ts` だけ。既存の鍵 `times.cid` (匿名 ID) と同じ `times.` の接頭辞にする。

## `times.ask.history`

`StoredExchange[]` の JSON ([data-model.md](../data-model.md#storedexchange-履歴の-1-件))。

```json
[
  {
    "id": "0b6c…",
    "askedAt": "2026-12-10T05:05:00.000Z",
    "question": "React の状態管理で迷ってる",
    "picks": [
      { "articleId": "7f1e…", "entryDate": "2026-12-01", "reason": "状態の置き場所の選び方をまとめてるからです" }
    ]
  }
]
```

- 読む: JSON として読めなければ空の履歴。配列でなければ空。要素は 1 件ずつ検証し、通らないものだけ捨てる。
- 書く: 答えを足したとき・1 件消したときに配列全体を書き直す。全部消したときは鍵を消す。
- 30 件を超えて書かない。

## `times.ask.dropOldest`

`"true"` のときだけ ON。それ以外 (なし・別の値) は OFF (既定)。OFF にしたら鍵を消す。全部消す操作では消さない。

## 失敗

- `getItem` / `setItem` / `removeItem` が投げたら、そのページの間はメモリだけで持ち、以後は書かない。画面に「この環境では履歴を残せないので、ページを離れると消えます」を出す。
- ブラウザの外へは送らない (計測・サーバー関数にも渡さない)。
