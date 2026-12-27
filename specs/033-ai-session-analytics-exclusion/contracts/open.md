# Contract: POST /open (specs/014 の契約への追加)

Request と Client の契約は specs/014 `contracts/open.md` のまま。Response の表に次の行を足す。

| 条件 | status | GA4 へ |
|---|---|---|
| 形が合う + 署名と期限の通る `times_ai_mute` (research R4) | 204 | 送らない |
| 形が合う + `times_ai_mute` がない・期限切れ・署名が合わない・`AI_MUTE_KEY` が空 | 204 | 送る |

- AI セッションかどうか・送ったかどうかを応答で区別しない。
- 受付は backend を呼ばない。`times_ai_mute` は BFF が `times_ai` の照合に通ったときだけ付ける。

## Client

- 有効な AI セッションで開いた画面 (root の context の `viewer.aiSession` がある) では、ブラウザは `/open` を送らない。
