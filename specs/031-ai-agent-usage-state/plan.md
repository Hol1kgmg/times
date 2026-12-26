# Implementation Plan: AI の登録の状態を、使ったかどうかで表す

**Branch**: `031-ai-agent-state-label` | **Date**: 2026-12-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/031-ai-agent-usage-state/spec.md`

## Summary

`ai_agents` の `revoked_at` を `revoked boolean` に替え、再発行で `logged_in_at` を NULL に戻す。API の `AiAgent` は `state` と `expiresAt` をやめて事実 (`revoked`・`loggedInAt`) だけを返し、状態 (未使用・使用済み・無効) は画面で事実から決める。期限の列は有効時間に替える。登録の物理削除 `DELETE /ai-agents/{id}` を足す。specs/030 の文書を合わせて直す。

## Technical Context

**Language/Version**: Go (backend) / TypeScript strict・React 19 (frontend)

**Primary Dependencies**: Gin + oapi-codegen strict server、sqlc + pgx、TanStack Start、react-aria-components、Zod (いずれも導入済み。新しい依存なし)

**Storage**: PostgreSQL。`ai_agents` を変える migration `000016` を足す

**Testing**: go test (router 1 件)、Vitest (状態の決め方)、Playwright (既存の `ai-login` を直して削除まで伸ばす)

**Target Platform**: Cloud Run + Cloudflare Workers

**Project Type**: Web アプリ (backend + frontend)

**Performance Goals**: 変わらない。一覧の問い合わせは 1 本のまま

**Constraints**: AI のログイン状態では削除を含む管理者の操作を断る (`bearerAuth` だけ)。backend を呼ぶのはサーバー関数だけ

**Scale/Scope**: 管理者 1 人、登録は十数件まで

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | メモ |
|---|---|---|
| I. 仕様駆動 | ✅ | spec → plan の順。実装は tasks の後 |
| II. 契約ファースト | ✅ | `openapi.yaml` と `ai_agents.sql` を直して `just be-gen`。削除は 204、失敗は Problem Details |
| III. サーバー関数経由 | ✅ | 削除もサーバー関数 `deleteAiAgent` から呼ぶ |
| IV. 最小実装 | ✅ | 列を 1 つ替えて 1 つ消すだけ。状態の enum とその導出を消す。新しい依存なし |
| V. テストとスキーマ | ✅ | `revoked` は NOT NULL と CHECK で縛る。状態の決め方は Vitest 1 件、DB を通す削除は e2e に足す |

Phase 1 後の再確認: 違反なし。Complexity Tracking は空。

## Project Structure

### Documentation (this feature)

```text
specs/031-ai-agent-usage-state/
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
├── api/openapi.yaml                       # AiAgent を事実だけに。DELETE /ai-agents/{id}
├── db/migrations/000016_ai_agents_revoked_flag.{up,down}.sql
├── db/queries/ai_agents.sql               # Revoke・Reissue を直し、DeleteAiAgent を足す
├── cmd/server/main_test.go                # 削除の router テスト 1 件
└── internal/handler/ai_agents.go, ai_agents_test.go   # toAiAgent は写すだけ。TestAiAgentState を消す

frontend/
├── e2e/ai-login.spec.ts                   # 使用済みの表示と、削除で一覧から消えるまで
├── src/shared/api/schemas.ts              # aiAgent から state・expiresAt を消し revoked を足す
├── src/shared/ui/icons/trash.ts           # 削除のアイコン
└── src/pages/ai-agents/
    ├── api/ai-agents.ts                   # deleteAiAgent
    ├── model/agent-state.ts, agent-state.test.ts   # 事実から状態を決める
    └── ui/ai-agents-view.tsx, .module.css, .stories.tsx, ai-agents-page.tsx

specs/030-ai-role-login/                   # spec・data-model・contracts を今の形に直す
docs/schema/public.ai_agents.md            # db-doc の生成物
```

**Structure Decision**: 既存の `pages/ai-agents` に `model` を足し、状態の決め方を純粋関数で置く。画面の部品から切り出すのは Vitest で押さえるため (テストのための export をしないルール)。

## Complexity Tracking

なし。
