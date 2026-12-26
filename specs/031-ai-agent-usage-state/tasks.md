# Tasks: AI の登録の状態を、使ったかどうかで表す

**Input**: Design documents from `/specs/031-ai-agent-usage-state/`

**Prerequisites**: plan.md、spec.md、research.md、data-model.md、contracts/、quickstart.md

**Tests**: 含める (constitution V: 受け入れシナリオはテストが通ることで完了とする)

**Organization**: User Story ごと。US1 (P1) の後に US2 (P2)

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しない
- `openapi.yaml` に操作を足すと、handler を書くまで backend がビルドできない。削除の操作は US2 で足す

## Phase 1: Setup

新しい依存も設定もないので、タスクなし。

## Phase 2: Foundational

US1 と US2 が同じ `ai_agents` と `AiAgent` を使うので、記録の形を先に変える。

- [X] T001 migration を作る: `just db-migrate-new ai_agents_revoked_flag` で `backend/db/migrations/000016_ai_agents_revoked_flag.{up,down}.sql`。up は data-model.md の手順どおり (`ADD COLUMN revoked boolean NOT NULL DEFAULT false` → `UPDATE ai_agents SET revoked = revoked_at IS NOT NULL` → `DROP CONSTRAINT ai_agents_revoked_check`・`DROP COLUMN revoked_at` → `ADD CONSTRAINT ai_agents_revoked_check CHECK (NOT revoked OR (login_token_hash IS NULL AND session_token_hash IS NULL))`)。down は逆順で、`revoked_at = CASE WHEN revoked THEN now() END` で戻す。`logged_in_at` は up でも down でも触らない (research R5)
- [X] T002 `backend/db/queries/ai_agents.sql` を直す: `ReissueAiAgentToken` の `revoked_at = NULL` を `revoked = false, logged_in_at = NULL` に、`RevokeAiAgent` の `revoked_at = coalesce(revoked_at, now())` を `revoked = true` に。`RevokeAiAgent` は `logged_in_at` に触らない (T001 の後)
- [X] T003 `backend/api/openapi.yaml` の `AiAgent` から `state` と `expiresAt` を消し、`revoked` (boolean、required) を足す。`AiAgentState` を消す。`loggedInAt` の説明を「今のトークンでログインした日時。再発行で消え、無効にしても残る」に、再発行の説明に「使った日時と無効を消す」を、無効化の説明に「使った日時は残す」を足す。`just be-gen` を実行する (T002 の後)
- [X] T004 `backend/internal/handler/ai_agents.go` の `toAiAgent` を、`now` を取らず事実を写すだけ (`Revoked: r.Revoked`、`LoggedInAt: r.LoggedInAt`) にし、呼び出し 3 か所の `time.Now()` を外す。`backend/internal/handler/ai_agents_test.go` の `TestAiAgentState` を消す (分岐がなくなり型が保証する、research R6)。`TestAiAgentError` は残す (T003 の後)
- [X] T005 [P] `frontend/src/shared/api/schemas.ts` の `aiAgent` から `state` と `expiresAt` を消し、`revoked: z.boolean()` を足す (T003 の後)

**Checkpoint**: `just lint && just test` が通る。frontend の型エラーは US1 で直す

## Phase 3: User Story 1 - 使われたかを一覧で確かめる (P1) 🎯 MVP

**Goal**: 一覧の状態を「未使用」「使用済み」「無効」で事実から出し、期限の代わりに有効時間を出す

**Independent Test**: 発行直後は「未使用」、ログイン後は「使用済み」と日時、停止後は「無効」

- [X] T006 [P] [US1] `frontend/src/pages/ai-agents/model/agent-state.ts` に `agentState({ revoked, loggedInAt }: Pick<AiAgent, "revoked" | "loggedInAt">): "unused" | "used" | "revoked"` を書く。`revoked` → `"revoked"`、`loggedInAt !== undefined` → `"used"`、ほか → `"unused"`。`agent-state.test.ts` に 1 件: 使った日時があっても無効なら無効、日時だけなら使用済み、どちらもなければ未使用 (T005 の後)
- [X] T007 [US1] `frontend/src/pages/ai-agents/ui/ai-agents-view.tsx` を直す: `stateLabels` を `Record<ReturnType<typeof agentState>, string>` で `unused: "未使用"`・`used: "使用済み"`・`revoked: "無効"` に (作業ツリーの「AI はログアウトせずに…」のコメントは消す。分ける状態がもうないため)。`isUsable` を `!agent.revoked` に替え、停止のボタンと再発行の注意書きを無効でない行すべてに出す。`data-state` に `agentState(agent)` を渡す。「期限」の列見出しを「有効時間」に、値を `` `${agent.sessionHours} 時間` `` に替える (列の class `styles.medium` はそのまま) (T006 の後)
- [X] T008 [P] [US1] `frontend/src/pages/ai-agents/ui/ai-agents-view.module.css` の `.state` の `[data-state="unused"]` (作業ツリーで直したもの) が新しい値と合っているか確かめる。`used` と `revoked` は既定の見た目のまま
- [X] T009 [P] [US1] `frontend/src/pages/ai-agents/ui/ai-agents-view.stories.tsx` の行を `state`・`expiresAt` から `revoked`・`loggedInAt` の組み合わせに直す (未使用・使用済み・使用済みで無効・未使用で無効)
- [X] T010 [US1] `frontend/e2e/ai-login.spec.ts`: 発行直後の「未使用」(作業ツリーで直したもの) に加え、`login_with_token` の後に一覧を読み直して「使用済み」が出ること、再発行の後に「未使用」に戻ることを足す。停止の後の「無効」はそのまま (T007 の後)

**Checkpoint**: `just fe-typecheck` が通る。quickstart の手で見ること 1〜4

## Phase 4: User Story 2 - 要らなくなった登録を消す (P2)

**Goal**: 管理者が確かめたうえで登録を物理削除し、そのトークンとログイン状態を次の要求から断る

**Independent Test**: 削除すると一覧から消え、ログイン中の AI は「ログインしていません」になり、同じ名前で登録し直せる

### backend

- [X] T011 [US2] `backend/db/queries/ai_agents.sql` に `-- name: DeleteAiAgent :execrows` (`DELETE FROM ai_agents WHERE id = $1;`) を足す。`backend/api/openapi.yaml` に新しいパス `/ai-agents/{id}` (`/ai-agents/{id}/token` と同じ `id` の path parameter、`format: uuid`) を足し、その `delete` (operationId `deleteAiAgent`、`bearerAuth`、204、400、401、404 は「その登録がない」の Problem) を足す。`just be-gen` を実行する
- [X] T012 [US2] `backend/internal/handler/ai_agents.go` に `DeleteAiAgent` を書く: `RevokeAiAgentToken` と同じく、0 行なら `aiAgentError(pgx.ErrNoRows)` で 404、ほかは 204 (T011 の後)
- [X] T013 [P] [US2] `backend/cmd/server/main_test.go` に router テストを 1 件: 管理者の Bearer で `DELETE /ai-agents/not-a-uuid` が 400。直前に「id は uuid だけを受ける」の 1 行コメント (T012 の後)

### frontend

- [X] T014 [P] [US2] `frontend/src/shared/ui/icons/trash.ts` に lucide の trash-2 のパスを、`ban.ts` と同じ形 (`LineIcon` の `d`) で書く
- [X] T015 [US2] `frontend/src/pages/ai-agents/api/ai-agents.ts` に `deleteAiAgent` (POST、`.validator(z.object({ id: aiAgentId }))`、`requireAdminToken()` で `DELETE /ai-agents/${id}` を呼び `unwrapBackend`) を足す。`frontend/src/pages/ai-agents/ui/ai-agents-page.tsx` で `onDelete` に渡す (T011 の後)
- [X] T016 [US2] `frontend/src/pages/ai-agents/ui/ai-agents-view.tsx` に削除を足す: `ViewProps` に `onDelete`、`AgentRow` の操作の最後に `ActionButton` (label `` `${name} を削除する` ``、tip「削除する」、`trashIcon`)、`Opened` に `{ kind: "delete"; agent }`、`ConfirmDialog` (title `` `「${name}」を削除する` ``、action「削除する」、本文「登録ごと消え、元に戻せません。ログイン中の AI もすぐに切れます。」)。成功で `router.invalidate()` と `toast.success("削除しました")`、失敗で `toast.error("削除できませんでした。時間をおいてもう一度試してください")` (contracts/ui.md) (T014、T015 の後)
- [X] T017 [US2] `frontend/src/pages/ai-agents/ui/ai-agents-view.stories.tsx` に `onDelete` を渡す (T016 の後)
- [X] T018 [US2] `frontend/e2e/ai-login.spec.ts` の最後 (停止の後) に、同じ名前で再発行して `login_with_token` でログインし直し、削除のモーダルで「削除する」→ 行が消える → `get_ai_session` が「ログインしていません」を足す (T016 の後)

**Checkpoint**: quickstart の手で見ること 5

## Phase 5: Polish

- [X] T019 [P] `specs/030-ai-role-login/` を今の形に直す: `data-model.md` (`revoked_at` → `revoked`、`logged_in_at` は再発行で消える、状態の表と図を 031 の data-model に寄せる、`DeleteAiAgent`)、`contracts/api.md` (`AiAgent` の項目、`DELETE /ai-agents/{id}`)、`contracts/ui.md` (状態の文言、有効時間の列、停止を無効でない行すべてに、削除)、`spec.md` (US3-1 の状態と期限、US3-3〜5 の「未使用またはログイン中」「終了または無効」を「無効でない」「無効」に、FR-012 の期限を有効時間に、Assumptions の「登録の削除は作らない」を消して 031 への参照に)。作業ツリーの未コミット分 (spec.md・contracts/ui.md) はこの書き換えに含める
- [X] T020 [P] `adr/backend/0009-log-in-agents-with-one-time-tokens-in-one-row.md` に状態や `revoked_at` の記述がないか確かめ、あれば直す
- [X] T021 `just db-doc` で `docs/schema/public.ai_agents.md` を生成し直す (Docker が要る) (T001 の後)
- [X] T022 完了の判定: `just be-gen` の差分なし → `just lint && just test` → `just fe-typecheck` → `just fe-test-e2e ai-login` (8081 の e2e 用 backend を起動し、終わったら `docker compose stop api-e2e`)

## Dependencies & Execution Order

- Phase 2 (T001 → T002 → T003 → T004、T005) が US1 と US2 の前提
- US1 (T006 → T007 → T010、T008・T009 は並行) と US2 の backend (T011 → T012 → T013) は並行できる
- US2 の frontend (T016) は US1 の T007 の後 (同じファイル)
- e2e の T010 と T018 は同じファイルなので順に
- Polish は全 Story の後。T021 は T001 の後ならいつでも

## Parallel Example

```text
Phase 2 の後:
  T006 agent-state.ts           | T011 → T012 → T013 (backend の削除)
  T009 stories (状態)           | T014 trash.ts
```

## Implementation Strategy

1. Phase 2 → US1 で MVP。状態が事実から出て、期限の列が有効時間になる (issue #385 の主目的)
2. US2 で削除を足す
3. Polish で specs/030 と生成物を合わせ、完了の判定を回す
