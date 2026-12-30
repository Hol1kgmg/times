# Implementation Plan: カテゴリの変更候補のテーブルと、保存・反映する API

**Branch**: `feat/recategorize-api` | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/036-category-proposals/spec.md`

## Summary

spec のうち backend (issue #421) を作る。AI のロールに `editor` を足し、変更候補を 1 記事 1 行で持つ `category_proposals` と、見直す記事の読み取り・候補の保存 (`editorAuth`)、一覧・反映・見送り・見送りを戻す (`bearerAuth`) の 6 つの操作を足す。「一緒に変わる子」の判定は DB のビュー 1 つに置き、どの操作も同じ定義を使う。

WebMCP のツールと判定の基準の共有 (FR-007) は #437・#438、管理ページ (FR-013・016・017・019・020・023 の画面) は #423 で作る。

## Technical Context

**Language/Version**: Go (backend/go.mod)、TypeScript strict (frontend)

**Primary Dependencies**: Gin + oapi-codegen strict server、sqlc + pgx v5。新しい依存はない

**Storage**: PostgreSQL 18。テーブル 1 つとビュー 1 つを足し、`ai_agents.role` の CHECK を広げる

**Testing**: go test (unit・router)。SQL は e2e 用の DB で API を呼んで確かめる ([quickstart.md](./quickstart.md))

**Target Platform**: Cloud Run (backend)、Cloudflare Workers (frontend)

**Project Type**: web-service (backend + frontend)

**Constraints**: `statement_timeout` 5 秒、本文 1 MiB。AI が保存できるのは候補だけ

**Scale/Scope**: 操作 6 つ、記事は数千件、未決の候補は多くて数百件

## Constitution Check

| 原則 | 判定 | 根拠 |
|---|---|---|
| I. 仕様駆動 | ✅ | spec → plan → tasks の順。承認は、ユーザーの「Claude だけで進める」という指示で済んでいる |
| II. 契約ファースト | ✅ | `openapi.yaml` と `db/queries/*.sql` から生成し、同じコミットに入れる。一覧は `{items}`、エラーは Problem Details |
| III. サーバー関数経由 | ✅ | ブラウザから呼ぶ口は足さない |
| IV. 最小実装 | ✅ | frontend のスキーマは使う側 (#423・#437・#438) で足す。1 回に返す件数の引数は作らない |
| V. テストとスキーマ | ⚠️ | 下の「テスト」のとおり。この PR には画面のつながりがないので e2e は足さない (Complexity Tracking) |

## Project Structure

```text
backend/
├── api/openapi.yaml, api/http/category-proposals.http
├── db/migrations/000019_category_proposals.{up,down}.sql
├── db/queries/category_proposals.sql
├── internal/{api,db}/                    # 生成
├── internal/auth/principal.go            # AgentPrincipal に ID
├── internal/handler/category_proposals.go (+ _test.go)
└── cmd/server/main.go (+ main_test.go)   # editorAuth

frontend/src/
├── shared/api/openapi.gen.ts             # 生成
├── shared/api/schemas.ts                 # aiRole に editor
└── pages/ai-agents/ui/ai-agents-view.tsx # ロールの名前と説明
```

**Structure Decision**: 既存の handler パッケージにファイルを 1 つ足す。

## 設計の要点

- 「一緒に変わる子」はビュー `category_followers` で決める (R1)
- 保存・反映・見送りは、Digest の保存と同じ advisory lock を取る (R2)
- 反映と見送りは、画面で見た変更後のカテゴリも受け取り、今の候補と違えば断る (R3)
- 反映は記事ごとに 1 トランザクション。想定外の失敗も記事ごとに返し、反映できた分の日付を失わない (R4)

## テスト

| 種類 | 対象 |
|---|---|
| go unit | `skipReason`: 対象外・今と同じ・見送ったものと同じ・保存してよい |
| go unit | `blockReason`: 親に従う・ほかで変わった・反映できる |
| go router | 6 操作の 400 と 401。編集以外のロールと管理者は保存できず、編集のロールは反映できない |
| 手動 (実 DB) | quickstart.md の全項目 |

## Complexity Tracking

| 違反 | 必要な理由 | 却下した代替案 |
|---|---|---|
| DB を通す経路の e2e を足さない (quality.md) | 画面とツールがまだなく、e2e で通すつながりがない。#438 が読む → 保存、#423 が反映・見送りの e2e を持つ | API だけを叩く Playwright: つながりを見ておらず、#438・#423 の e2e と重なる |
