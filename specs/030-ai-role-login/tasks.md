# Tasks: AI 用のロールとログイン

**Input**: Design documents from `/specs/030-ai-role-login/`

**Prerequisites**: plan.md、spec.md、research.md、data-model.md、contracts/、quickstart.md

**Tests**: 含める (constitution V: 受け入れシナリオはテストが通ることで完了とする)

**Organization**: User Story ごと。US1 と US2 はどちらも P1 で、公開は 2 つそろってから

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しない
- `openapi.yaml` に操作を足すと、handler を書くまで backend がビルドできない。操作はそれを使う Story で足す

## Phase 1: Setup

新しい依存も設定もないので、タスクなし。

## Phase 2: Foundational (どの Story にも要る)

- [X] T001 `ai_agents` を作る: `backend/db/migrations/000015_create_ai_agents.up.sql` と `.down.sql`。列と制約は data-model.md のとおり (`name` は NOT NULL UNIQUE で空白だけを断る、`role` は `operator` / `collector` / `analyst`、`session_hours` は 1 / 8 / 24、トークンとセッションのハッシュは UNIQUE で同時に持たない、`revoked_at` があるなら両方 NULL)
- [X] T002 `backend/db/queries/ai_agents.sql` に data-model.md の 7 つのクエリを書き、`just be-gen` を実行する (T001 の後)
- [X] T003 [P] 複数の認証方式を OR で試せるように直す: `backend/cmd/server/main.go`。`AuthenticationFunc` は失敗を gin の context に残すだけにし、`ErrorHandler` で書く。`*apperr.Error` でない失敗 (DB の失敗) を優先して 500 にする。既存の `TestBearerAuth` がそのまま通ること (research R3)
- [X] T004 [P] `AgentPrincipal` (ID・名前・ロール・期限・ハッシュ) と context の出し入れを `backend/internal/auth/principal.go` に足す。管理者の `Principal` と別の型と key にする

**Checkpoint**: 既存の go test が全部通る

## Phase 3: User Story 1 - 発行してログインする (P1) 🎯

**Goal**: 管理者が名前・ロール・有効時間を決めて発行し、AI が `/ai/login` でログインして、ロールと期限を確かめ、ログアウトできる

**Independent Test**: 発行したトークンを別のブラウザで使うと、選んだロールと期限が返る

### backend

- [X] T005 [US1] `backend/api/openapi.yaml` に security scheme 3 つと、`listAiAgents`・`createAiAgent`・`createAiSession`・`getCurrentAiSession`・`deleteCurrentAiSession`、contracts/api.md のスキーマを足す。`name` は 1〜50 字で pattern `\S`。`Problem.type` に `/problems/ai-agent-name-taken` を足し、`just be-gen` を実行する
- [X] T006 [US1] `AiAgentNameTaken` (400) を `backend/internal/apperr/apperr.go` の `Types` と関数に足す (T005 の後。`TestProblemTypesMatchSpec` で一致を見る)
- [X] T007 [US1] 状態を導く純粋関数のテストを `backend/internal/handler/ai_agents_test.go` に書く: 無効・ログイン中・未使用・終了と、期限ちょうどの境界。23505 を `ai-agent-name-taken` に写すことも見る
- [X] T008 [US1] `backend/internal/handler/ai_agents.go` に 5 つの操作を書く。ログインは `LogInAiAgent` の 1 文だけで行い、0 行なら理由を問わず同じ `detail` の 401 (T006、T007 の後)
- [X] T009 [US1] `backend/cmd/server/main.go` に AI の照合を足す: scheme 名からロールを決め、`GetAiAgentBySession` の行とロールが一致したら `AgentPrincipal` を載せる。一致しなければ 401 (T003、T004、T008 の後)

### frontend

- [X] T010 [P] [US1] `frontend/src/shared/api/schemas.ts` に `aiRole`・`aiSessionHours`・`aiAgentId` (ブランド型)・`aiAgent`・`issuedAiAgent`・`aiSession` を足し、生成型に `satisfies` で縛る (T005 の後)
- [X] T011 [US1] `AiToken` ブランド型と Cookie `times_ai` の読み書き・削除を `frontend/src/shared/auth/ai-session.server.ts` に書き、`frontend/src/shared/api/backend.server.ts` の `Auth` が `AdminToken` か `AiToken` を受けるようにする。`requireAdminToken` は変えない
- [X] T012 [P] [US1] `execute` の想定内の失敗を `isError` で返せるように `frontend/src/shared/lib/webmcp.ts` を広げ、`webmcp.test.ts` に 1 件足す。既存のツールの書き方は変えない
- [X] T013 [US1] `loginAsAi`・`getAiSession`・`logoutAi` を `frontend/src/pages/ai-login/api/` に書く。返り値に識別子を入れない。Vitest で、401 は失敗の値になり Cookie を付けないこと、切れたセッションでは Cookie を消して `null` を返すことを見る (T010、T011 の後)
- [X] T014 [US1] ツール `login_with_token`・`get_ai_session`・`logout` を `frontend/src/pages/ai-login/model/` に、説明文の画面を `ui/` に、ルートを `frontend/src/app/routes/_shell/ai.login.tsx` に書く (T012、T013 の後)
- [X] T015 [US1] `listAiAgents`・`createAiAgent` のサーバー関数を `frontend/src/pages/ai-agents/api/` に書く。`requireAdminToken` と Zod の入力検証を通し、名前の重複だけを区別して返す (T010 の後)
- [X] T016 [US1] 管理画面を `frontend/src/pages/ai-agents/ui/` と `frontend/src/app/routes/_shell/_admin/admin.ai-agents.tsx` に書く: 登録のフォーム、トークンを 1 回だけ出すモーダル (`closeOnOutside={false}`)、登録ごとの枠の一覧 (T015 の後)
- [X] T017 [US1] サイドバーの `AdminTabs` に「AI のログイン」を足す: `frontend/src/app/layout/sidebar.tsx`。`adminChannels` には入れない (research R7)
- [X] T018 [US1] e2e `frontend/e2e/ai-login.spec.ts` に、登録 → 別のコンテキストで `login_with_token` → ロールと期限が返る → `times_ai` が HttpOnly、までを書く (T014、T016 の後)

**Checkpoint**: 手元で発行からログインまで通る。まだ公開しない

## Phase 4: User Story 2 - 断る (P1)

**Goal**: 使えないトークンと、ロールの外の操作を断る

**Independent Test**: 各状態のトークンと、AI のセッションでの管理者の操作が断られる

- [X] T019 [US2] `backend/cmd/server/main_test.go` に表駆動のテストを足す: `openapi.yaml` で `bearerAuth` を宣言した操作をすべて列挙し、AI のセッションでは 401 になる。3 つのロールのどれでも `getCurrentAiSession` が通る。DB の失敗は 500
- [X] T020 [US2] ロール違いを断るテストを `backend/cmd/server/main_test.go` に足す。ロールを 1 つに絞った操作がまだないので、照合の関数を scheme 名とロールの組で直接試す
- [X] T021 [US2] `frontend/e2e/ai-login.spec.ts` に、使ったトークンの再使用が断られて先のログインが残ること、AI のコンテキストで `/admin/digests` が 404 になることを足す

**Checkpoint**: US1 と US2 がそろい、公開できる

## Phase 5: User Story 3 - 再発行する・止める (P1)

**Goal**: 同じ名前のまま再発行し、前のトークンとセッションを切る。無効にもできる

**Independent Test**: 再発行と無効化の後、前のセッションが次の要求から断られ、一覧の件数が変わらない

- [X] T022 [US3] `backend/api/openapi.yaml` に `reissueAiAgentToken` と `revokeAiAgentToken` を足し、`just be-gen` の後、`backend/internal/handler/ai_agents.go` に書く。ない ID は 404、無効化は重ねても 204。`main_test.go` に router テストを 1 件ずつ足す
- [X] T023 [US3] `reissueAiAgentToken`・`revokeAiAgent` のサーバー関数を `frontend/src/pages/ai-agents/api/` に足す (T022 の後)
- [X] T024 [US3] 再発行 (有効時間の選択、使えるものがあるときの注意) と無効化の確認のモーダルを `frontend/src/pages/ai-agents/ui/` に足す。無効の登録には無効化を出さない (T023 の後)
- [X] T025 [US3] `frontend/e2e/ai-login.spec.ts` に、再発行で前のセッションが切れて件数が変わらないこと、新しいトークンでログインでき、無効にすると切れることを足す (T024 の後)

**Checkpoint**: すべての Story が通る

## Phase 6: Polish

- [X] T026 [P] ADR を `adr/backend/0009-*.md` に書き (1 行にまとめた理由、ロールごとの scheme、OR の照合)、`adr/backend/README.md` の表に足す
- [X] T027 [P] `adr/frontend/0014-*.md` に、AI 自身のログイン・ログアウトの例外と理由を追記する (research R5)
- [X] T028 [P] `packages/project/.apm/skills/investigate-production/SKILL.md` と `docs/agent-mcp.md` に、トークンの発行 → `/ai/login` → 調査 → `logout` の手順を足し、`just apm` で配置する。ログインしても今は見られるものが増えないことを書く
- [X] T029 DB の資料を更新する (`db-doc`。pre-commit が差分を確かめる)
- [X] T030 quickstart.md の自動の確認をすべて実行する。e2e は `ai-login`・`admin-login`・`webmcp`
- [X] T031 管理画面を広い画面・狭い画面・ダークモード・キーボードで見て、`.agents/rules/frontend-ui-design.md` と照らす

## Phase 7: ロールで使えるページの案内 (issue #446)

- [X] T032 `frontend/src/shared/lib/ai-navigate-tool.ts` にロールごとの行き先と `navigate` を書き、AI 用の 3 ページに登録する。Vitest で行き先を確かめる
- [X] T033 `login_with_token` と `get_ai_session` の応答に `pages` を足し、ログインとログアウトの後に行き先を読み直す
- [X] T034 skill にしかない手順を、ツールの説明へ移す
- [X] T035 `category-proposals.spec.ts` の AI の移動を `navigate` にする

本番の確認 (quickstart.md の最後の節) はデプロイの後に行う。#280 の本文の修正は、ユーザーに確認してから行う。

## Dependencies & Execution Order

- Phase 2 → US1 → US2・US3 → Polish。US2 と US3 は互いに依存しないが、`main_test.go` と `ai-login.spec.ts` を両方が触るので順に行う
- US1 の中: backend (T005〜T009) → T010・T011 → AI の入り口 (T012〜T014) と管理画面 (T015〜T017) → T018

### Parallel Example

```text
Phase 2: T003 (main.go) と T004 (principal.go)
US1:     T012 (webmcp.ts) は backend の作業と並べられる
         T013〜T014 (pages/ai-login) と T015〜T016 (pages/ai-agents) は別のスライス
Polish:  T026、T027、T028
```

## Implementation Strategy

1. Phase 2 と US1 で、発行からログインまでを手元で通す
2. US2 で断ることを確かめる。ここまでが公開できる最小の範囲 (MVP)
3. US3 を足す。有効時間が過ぎた後に同じ名前で使い続けるには US3 が要るので、PR は US3 まで含めた 1 本にする
