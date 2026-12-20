# Data Model: AI 用のロールとログイン

## DB (`backend/db/migrations/000015_create_ai_agents.up.sql`)

### ai_agents (AI の登録)

| 列 | 型 | 制約 | 意味 |
|---|---|---|---|
| `id` | uuid | PK DEFAULT gen_random_uuid() | 登録の識別子。frontend では `AiAgentId` ブランド型 |
| `name` | text | NOT NULL UNIQUE、空白だけを断る CHECK | 管理者が見分ける名前 |
| `role` | text | NOT NULL CHECK (`operator` / `collector` / `analyst`) | 変えない (FR-001) |
| `created_by` | bigint | NOT NULL REFERENCES users (id) | 登録した管理者 |
| `created_at` | timestamptz | NOT NULL DEFAULT now() | 登録日時 |
| `session_hours` | integer | NOT NULL CHECK (1 / 8 / 24) | ログインの有効時間。再発行で選び直す |
| `login_token_hash` | bytea | UNIQUE | `sha256(トークン)`。使うか無効にしたら NULL |
| `login_token_expires_at` | timestamptz | ハッシュと同時に NULL | 発行 + 10 分 |
| `session_token_hash` | bytea | UNIQUE | `sha256(セッション)`。未ログインなら NULL |
| `session_expires_at` | timestamptz | ハッシュと同時に NULL | ログイン + `session_hours`。延長しない |
| `issued_at` | timestamptz | NOT NULL DEFAULT now() | 最後に発行した日時 |
| `logged_in_at` | timestamptz | | 最後にログインした日時。再発行しても残す |
| `revoked_at` | timestamptz | | 無効にした日時。再発行で NULL に戻す |

- CHECK: トークンとセッションのハッシュは同時に持たない。無効なら両方 NULL
- down は `DROP TABLE ai_agents`

### 状態 (列に持たず導く)

上から順に当てはめる。handler の純粋関数にし、go test で境界を見る。

| 状態 | 条件 |
|---|---|
| `revoked` (無効) | `revoked_at` がある |
| `active` (ログイン中) | セッションがあり、期限内 |
| `unused` (未使用) | トークンがあり、期限内 |
| `ended` (終了) | それ以外 (期限切れ・ログアウト) |

```text
登録 ─▶ unused ─ログイン─▶ active ─ログアウト・期限切れ─▶ ended
          │ └─10 分─▶ ended    │
          └───── 無効化 ───────┴─▶ revoked
どの状態からも: 再発行 ─▶ unused (前のトークンとセッションは消える)
```

### sqlc クエリ (`backend/db/queries/ai_agents.sql`)

| name | 種別 | 内容 |
|---|---|---|
| `ListAiAgents` | :many | `issued_at DESC` |
| `CreateAiAgent` | :one | INSERT。名前の重複は 23505 |
| `ReissueAiAgentToken` | :one | 新しいトークンと有効時間を入れ、セッションと `revoked_at` を NULL にする |
| `RevokeAiAgent` | :execrows | トークンとセッションを NULL にし、`revoked_at = coalesce(revoked_at, now())` |
| `LogInAiAgent` | :one | R2 の UPDATE |
| `GetAiAgentBySession` | :one | `session_token_hash = $1 AND session_expires_at > now()` |
| `LogOutAiAgent` | :exec | `session_token_hash = $1` の行のセッションを NULL にする |

## トークン

ログイン用トークンもセッションも、既存の `auth.NewToken` (32 バイトの乱数) と `auth.Hash` を使う。

## Cookie (frontend)

| 名前 | 内容 | 寿命 |
|---|---|---|
| `times_ai` | backend が発行したセッションの識別子。HttpOnly、Secure、SameSite=Lax、Path=/ | `session_expires_at` まで |
