# Contract: POST /open (specs/014 の契約への追加)

Request と Client の契約は specs/014 `contracts/open.md` のまま。Response の表に次の行を足す。

| 条件 | status | GA4 へ |
|---|---|---|
| 形が合う + 有効な AI セッションの Cookie (`times_ai` を `GET /auth/ai-sessions/current` で照合して 200) | 204 | 送らない |
| 形が合う + `times_ai` を照合して 401 (期限切れ・失効・偽の値) | 204 | 送る |
| 形が合う + `times_ai` の照合で backend がそれ以外の失敗 | 500 | 送らない |

- AI セッションかどうか・送ったかどうかを応答で区別しない。
- `times_ai` がないリクエストでは照合しない。

## Client

- 有効な AI セッションで開いた画面 (root の context の `viewer.aiSession` がある) では、ブラウザは `/open` を送らない。
