# Implementation Plan: AI 用のロールとログイン

**Branch**: `030-ai-role-login` | **Date**: 2026-12-20 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/030-ai-role-login/spec.md`

## Summary

管理者が名前とロールを付けて AI を登録し、1 回だけ使えるログイン用トークンを発行する。AI は公開ページ `/ai/login` の WebMCP ツールでトークンを渡し、ロール付きのセッションを HttpOnly Cookie で得る。登録・トークン・セッションは `ai_agents` の 1 行にまとめ、再発行で上書きする。認可は backend の security scheme をロールごとに分けて行い、管理者の操作には `bearerAuth` だけを付けたままにする。

## Technical Context

**Language/Version**: Go (backend) / TypeScript strict・React 19 (frontend)

**Primary Dependencies**: Gin + oapi-codegen strict server、sqlc + pgx、TanStack Start、react-aria-components、Zod、webmcp-types (いずれも導入済み。新しい依存なし)

**Storage**: PostgreSQL。`ai_agents` を足す (000015)。既存のテーブルは変えない

**Testing**: go test (認証の router テスト、状態の導出)、Vitest (サーバー関数)、Playwright 1 本 (登録からログイン、再発行、無効化まで)

**Target Platform**: Cloud Run + Cloudflare Workers。AI 側は kitesurf + chrome-devtools-mcp

**Project Type**: Web アプリ (backend + frontend)

**Performance Goals**: 公開ページと管理者の要求に DB の問い合わせを増やさない。`times_ai` は AI 用のサーバー関数だけが読む

**Constraints**: トークンを URL・ログに出さない。セッションの識別子をページの JS とツールの返り値に出さない。backend を呼ぶのはサーバー関数だけ (adr/backend/0003)

**Scale/Scope**: 管理者 1 人、登録は十数件まで。一覧のページ分けはしない

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | メモ |
|---|---|---|
| I. 仕様駆動 | ✅ | spec → plan の順。実装は tasks の後 |
| II. 契約ファースト | ✅ | `openapi.yaml` と `ai_agents.sql` から生成する。一覧は `{items}`、失敗は Problem Details |
| III. サーバー関数経由 | ✅ | AI も frontend のサーバー関数を通る。backend を直接呼ばせない |
| IV. 最小実装 | ✅ | 1 テーブル。履歴・削除・入力フォーム・掃除の処理を作らない。新しい依存なし |
| V. テストとスキーマ | ✅ | ロールと有効時間は OpenAPI の enum と DB の CHECK の両方で縛る。DB を通す確認は e2e 1 本 |

Phase 1 後の再確認: 違反なし。Complexity Tracking は空。

## Project Structure

### Documentation (this feature)

```text
specs/030-ai-role-login/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/api.md
├── contracts/ui.md
└── tasks.md             # /speckit-tasks で作る
```

### Source Code (repository root)

```text
backend/
├── api/openapi.yaml                        # 操作 7 つ、security scheme 3 つ
├── db/migrations/000015_create_ai_agents.{up,down}.sql
├── db/queries/ai_agents.sql
├── cmd/server/main.go                      # scheme ごとの照合。401 は全部失敗してから書く
├── cmd/server/main_test.go
└── internal/
    ├── auth/principal.go                   # AgentPrincipal (管理者の Principal と別の型)
    └── handler/ai_agents.go, ai_agents_test.go

frontend/
├── src/app/routes/_shell/_admin/admin.ai-agents.tsx
├── src/app/routes/_shell/ai.login.tsx
├── src/app/layout/sidebar.tsx              # 管理者向けタブに 1 行
├── src/pages/ai-agents/{index.ts,api,ui}   # 管理画面
├── src/pages/ai-login/{index.ts,api,model,ui}  # ツール 3 つと説明文
├── src/shared/auth/ai-session.server.ts    # AiToken と Cookie times_ai
├── src/shared/api/schemas.ts               # aiRole ほか
├── src/shared/api/backend.server.ts        # Auth に AiToken を足す
└── e2e/ai-login.spec.ts

adr/backend/0009-*.md、adr/frontend/0014 (例外の追記)
packages/project/.apm/skills/investigate-production/SKILL.md、docs/agent-mcp.md
```

**Structure Decision**: 既存の backend / frontend の構成に従う。管理画面と AI のログインは利用者が違うので、`pages` の別のスライスにする。

## Complexity Tracking

なし。
