# Contract: backend API

正は `backend/api/openapi.yaml`。ここは足す操作の一覧。

| 操作 | operationId | security | 成功 | 失敗 |
|---|---|---|---|---|
| `GET /ai-agents` | `listAiAgents` | bearerAuth | 200 `{items: AiAgent[]}` | 401 |
| `POST /ai-agents` | `createAiAgent` | bearerAuth | 201 `IssuedAiAgent` | 400、401 |
| `POST /ai-agents/{id}/token` | `reissueAiAgentToken` | bearerAuth | 201 `IssuedAiAgent` | 400、401、404 |
| `DELETE /ai-agents/{id}/token` | `revokeAiAgentToken` | bearerAuth | 204 (無効でも同じ) | 401、404 |
| `POST /auth/ai-sessions` | `createAiSession` | なし | 201 `{token, session: AiSession}` | 400、401 |
| `GET /auth/ai-sessions/current` | `getCurrentAiSession` | AI の 3 つのどれか | 200 `AiSession` | 401 |
| `DELETE /auth/ai-sessions/current` | `deleteCurrentAiSession` | AI の 3 つのどれか | 204 | 401 |

## スキーマ

- `AiRole`: `operator` / `collector` / `analyst`
- `AiSessionHours`: 1 / 8 / 24
- `NewAiAgent`: `name` (1〜50 字、空白だけは不可)、`role`、`sessionHours`
- `ReissueAiAgentToken`: `sessionHours`
- `AiAgent`: `id`、`name`、`role`、`state`、`sessionHours`、`issuedAt`、`loggedInAt?`、`expiresAt?` (未使用ならトークン、ログイン中ならセッションの期限)、`createdBy` (GitHub のユーザー名)
- `IssuedAiAgent`: `agent` と `token`。平文はこの応答にだけ現れる
- `NewAiSession`: `token` (1〜200 字)
- `AiSession`: `name`、`role`、`expiresAt`

## 失敗

- 名前の重複: 400 `/problems/ai-agent-name-taken` (新設。`apperr.Types` と `Problem.type` の enum に足す)
- ログインの失敗: 理由を問わず 401 `/problems/unauthorized`、同じ `detail`
- 認証の失敗・ロール違い・管理者の操作を AI が要求: 401 `/problems/unauthorized`
- 照合中の DB の失敗: 500 (401 にしない)
