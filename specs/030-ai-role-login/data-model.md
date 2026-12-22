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
| `logged_in_at` | timestamptz | | 今のトークンでログインした日時。再発行で NULL に戻し、無効にしても残す (specs/031) |
| `revoked` | boolean | NOT NULL DEFAULT false | 無効にしたか。再発行で false に戻す (000016 で `revoked_at` から替えた、specs/031) |

- CHECK: トークンとセッションのハッシュは同時に持たない。無効なら両方 NULL
- down は `DROP TABLE ai_agents`

### 状態 (列に持たず導く)

画面で事実から決める。表と図は [specs/031 の data-model](../031-ai-agent-usage-state/data-model.md#状態-画面で事実から導く)。期限は照合にだけ使い、状態の判定には使わない。

### sqlc クエリ (`backend/db/queries/ai_agents.sql`)

| name | 種別 | 内容 |
|---|---|---|
| `ListAiAgents` | :many | `issued_at DESC` |
| `CreateAiAgent` | :one | INSERT。名前の重複は 23505 |
| `ReissueAiAgentToken` | :one | 新しいトークンと有効時間を入れ、セッションと `logged_in_at` を NULL に、`revoked` を false にする |
| `RevokeAiAgent` | :execrows | トークンとセッションを NULL にし、`revoked = true` |
| `DeleteAiAgent` | :execrows | 行を消す (specs/031) |
| `LogInAiAgent` | :one | R2 の UPDATE |
| `GetAiAgentBySession` | :one | `session_token_hash = $1 AND session_expires_at > now()` |
| `LogOutAiAgent` | :exec | `session_token_hash = $1` の行のセッションを NULL にする |

## トークン

ログイン用トークンもセッションも、既存の `auth.NewToken` (32 バイトの乱数) と `auth.Hash` を使う。

## Cookie (frontend)

| 名前 | 内容 | 寿命 |
|---|---|---|
| `times_ai` | backend が発行したセッションの識別子。HttpOnly、Secure、SameSite=Lax、Path=/ | `session_expires_at` まで |
