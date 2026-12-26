# Contract: backend API

正は `backend/api/openapi.yaml`。specs/030 の [api](../../030-ai-role-login/contracts/api.md) からの差分。

## 操作

| 操作 | operationId | security | 成功 | 失敗 |
|---|---|---|---|---|
| `DELETE /ai-agents/{id}` | `deleteAiAgent` | bearerAuth | 204 | 400 (id が uuid でない)、401、404 (その登録がない) |

ほかの操作は変えない。`DELETE /ai-agents/{id}/token` (無効化) の説明だけ「使った日時は残す」を足す。`POST /ai-agents/{id}/token` (再発行) の説明に「使った日時と無効を消す」を足す。

## スキーマ

- `AiAgent`: `id`、`name`、`role`、`revoked` (**必須、新設**)、`loggedOut` (**必須、新設**。今のトークンでログインした後にログアウトした。無効なら false)、`sessionHours`、`issuedAt`、`loggedInAt?`、`createdBy`
  - `state` と `expiresAt` を消す
  - `loggedInAt` の説明: 今のトークンでログインした日時。再発行で消え、無効にしても残る
- `AiAgentState`: 消す
