# Tasks: カテゴリの変更候補のテーブルと、保存・反映する API

**Input**: Design documents from `/specs/036-category-proposals/`

**Tests**: 含める (constitution V)。件数は plan.md の「テスト」のとおり

**範囲**: issue #421 (backend とロールの選択肢)。AI のツールは #437・#438、管理ページは #423 (Phase 6)

## Phase 1: Foundational

- [X] T001 `backend/db/migrations/000019_category_proposals.up.sql`・`.down.sql` に data-model.md のテーブル・ビュー・ロールの CHECK を書く
- [X] T002 `backend/api/openapi.yaml` に `editor`・`editorAuth` と contracts/api.md の 6 操作を足す
- [X] T003 `backend/db/queries/category_proposals.sql` を書き、`just be-gen` で生成する
- [X] T004 `backend/cmd/server/main.go` の `agentRoles` に `editorAuth` を、`backend/internal/auth/principal.go` の `AgentPrincipal` に登録の ID を足す

## Phase 2: User Story 1 - AI が記事を読み、候補を保存する (P1)

- [X] T005 [US1] `backend/internal/handler/category_proposals.go` に見直す記事の読み取りと候補の保存を書く
- [X] T006 [US1] `backend/internal/handler/category_proposals_test.go` に `skipReason` のテストを書く
- [X] T007 [P] [US1] `frontend/src/shared/api/schemas.ts` の `aiRole` に `editor` を足し、`frontend/src/pages/ai-agents/ui/ai-agents-view.tsx` に名前と説明を足す

## Phase 3: User Story 2・3 - 管理者が反映・見送りし、古い候補は断る (P1・P2)

- [X] T008 [US2] `backend/internal/handler/category_proposals.go` に一覧・反映・見送り・戻す操作を書く
- [X] T009 [US3] `backend/internal/handler/category_proposals_test.go` に `blockReason` のテストを書く

## Phase 4: User Story 4 - 許していない操作をさせない (P1)

- [X] T010 [US4] `backend/cmd/server/main_test.go` に、6 操作の 400 と 401、ロールごとの拒否のテストを書く

## Phase 5: 仕上げ

- [X] T011 [P] `backend/api/http/category-proposals.http`、`docs/tech-stack.md`、`adr/backend/0009-log-in-agents-with-one-time-tokens-in-one-row.md` のロールの一覧を直し、`just db-doc` で `docs/schema` を作り直す
- [X] T012 quality.md の完了の判定 (`just lint`・`just test`・`just fe-typecheck`・関係する e2e) を通す
- [X] T013 quickstart.md の全項目を e2e 用の DB で確かめる

## Phase 6: 管理ページ (#423)

- [X] T014 [US2] `frontend/src/shared/api/schemas.ts` に候補のスキーマを、`frontend/src/pages/category-proposals/ui/` に画面と Storybook を書く
- [X] T015 [US2] `frontend/src/pages/category-proposals/api/category-proposals.ts` に一覧・反映・見送り・見送りを戻すサーバー関数を書く
- [X] T016 [US2] `frontend/src/pages/category-proposals/model/search.ts` に URL の絞り込みの読み方とそのテストを書く
- [X] T017 [US2] `/admin/articles/categories` の route とサイドバーのタブを足す
- [X] T018 [US2] `frontend/e2e/category-proposals.spec.ts` に、反映と見送りが公開画面と開き直した一覧に出る e2e を 1 本書く

## Phase 7: AI が見直す記事を読むツール (#437)

- [X] T019 [US1] `frontend/src/shared/api/category-criteria.server.ts` に判定の基準を切り出し、登録時の推定と共有する (FR-007)
- [X] T020 [US1] `frontend/src/shared/auth/ai-session.server.ts` に AI のセッションで backend を呼ぶ `aiBackendFetch` を置き、`/ai/articles` に編集のロールだけの `list_articles_to_review` を足す

## Phase 8: AI が候補を保存するツール (#438)

- [X] T021 [US1] `frontend/src/pages/ai-category-proposals/` と `/ai/category-proposals` に、編集のロールだけの `save_category_proposals` を足す
- [X] T022 [US1] `frontend/e2e/category-proposals.spec.ts` の候補の用意を、backend の直接の呼び出しから、AI のログイン → 読む → 保存のツールに替える
- [X] T023 [P] `adr/frontend/0014`・`docs/agent-mcp.md`・skill `investigate-production` に、ツールを置く理由と手順を足す

## Phase 9: ID を指定した確認と直し (#443)

- [X] T024 [US5] 候補のページの各行に、ID をコピーするボタンと Storybook を足す
- [X] T025 [US5] `GET /category-proposals/lookup` を足し、`toLookup` のテストと router テストを書く
- [X] T026 [US5] `/ai/articles` に、編集のロールだけの `get_category_proposals` を足す
- [X] T027 [US5] `frontend/e2e/category-proposals.spec.ts` に、ID をコピー → 確かめる → 直して保存のつながりを足す
- [X] T028 [P] `adr/frontend/0014`・`docs/agent-mcp.md`・skill `investigate-production` に、ツールと手順を足す
