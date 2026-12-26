# Data Model: AI の登録の状態を、使ったかどうかで表す

specs/030 の [data-model](../030-ai-role-login/data-model.md) からの差分。

## DB (`backend/db/migrations/000016_ai_agents_revoked_flag.up.sql`)

### ai_agents の変更

| 列 | 型 | 制約 | 意味 |
|---|---|---|---|
| `logged_in_at` | timestamptz | (変わらない) | 今のトークンでログインした日時。**再発行で NULL に戻し**、無効にしても残す |
| `revoked` | boolean | NOT NULL DEFAULT false | 無効にしたか。無効化で true、再発行で false。**新設** |
| ~~`revoked_at`~~ | | | 消す。値は `revoked` に移す |

- CHECK `ai_agents_revoked_check` を作り直す: `NOT revoked OR (login_token_hash IS NULL AND session_token_hash IS NULL)`
- トークンとセッションのハッシュと期限は照合にだけ使う。状態の判定には使わない

### up の手順

1. `ADD COLUMN revoked boolean NOT NULL DEFAULT false`
2. `UPDATE ai_agents SET revoked = revoked_at IS NOT NULL`
3. `DROP CONSTRAINT ai_agents_revoked_check`、`DROP COLUMN revoked_at`
4. `ADD CONSTRAINT ai_agents_revoked_check CHECK (...)`

down はこの逆。`revoked_at` は `CASE WHEN revoked THEN now() END` で戻す。

### sqlc クエリ (`backend/db/queries/ai_agents.sql`)

| name | 種別 | 変更 |
|---|---|---|
| `ReissueAiAgentToken` | :one | `revoked_at = NULL` を `revoked = false, logged_in_at = NULL` に |
| `RevokeAiAgent` | :execrows | `revoked_at = coalesce(...)` を `revoked = true` に。`logged_in_at` は残す |
| `DeleteAiAgent` | :execrows | **新設**。`DELETE FROM ai_agents WHERE id = $1` |

ほかのクエリは変えない。

## 状態 (画面で事実から導く)

`frontend/src/pages/ai-agents/model/agent-state.ts` の `agentState(agent, now)`。上から順に当てはめる。期限は API が返さないので画面で足す (トークンは `issuedAt` + 10 分、ログイン状態は `loggedInAt` + `sessionHours`)。

| 状態 | 表示 | 条件 | 残り |
|---|---|---|---|
| `revoked` | 無効 | `revoked` | -- |
| `ended` | 終了 | `loggedOut`、または期限 ≤ 今 | -- |
| `active` | ログイン中 | `loggedInAt` がある | ログイン状態の期限まで |
| `waiting` | 未ログイン | それ以外 | トークンの期限まで |

`loggedOut` は列に持たず、handler が `loggedInAt` あり・無効でない・セッションのハッシュが NULL から返す。この組み合わせになるのはログアウトだけ。

```text
登録 ─▶ 未ログイン ─ログイン─▶ ログイン中 ─ログアウト・期限─▶ 終了
          └ 期限 ─▶ 終了
どの状態からも: 無効化 ─▶ 無効 (使った日時は残る) / 再発行 ─▶ 未ログイン (使った日時は消える) / 削除 ─▶ 行ごと消える
```
