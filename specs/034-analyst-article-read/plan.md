# Implementation Plan: 解析のロールの AI が、登録済みの記事を期間で読み、検索・絞り込みする

**Branch**: `034-analyst-article-read` | **Date**: 2026-12-27 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/034-analyst-article-read/spec.md`

## Summary

解析のロール (specs/030) の AI に、期間 (`after`・`before`、両端を含まず間は 366 日以内) の Digest を全状態で読む backend の操作 `GET /digests/range` を開ける。AI は新しいページ `/ai/articles` の WebMCP ツール `find_registered_articles` から呼び、受け取った Digest を掲載の行に平らにして、検索語 (タイトル・URL)・カテゴリ・Digest の状態・HOT・`hidden`・ドメインでブラウザの中で絞る (research R1・R5)。DB のスキーマは変えない。

## Technical Context

**Language/Version**: Go (backend/go.mod)、TypeScript strict (frontend)

**Primary Dependencies**: Gin + oapi-codegen strict server、sqlc + pgx v5、TanStack Start、Zod、`shared/lib/webmcp.ts` (webmcp-types)。新しい依存はない

**Storage**: PostgreSQL 18。既存の `digests`・`articles`・`digest_articles` を読むだけ

**Testing**: go test (unit・router)、Vitest、Playwright (WebMCP は `--enable-features=WebMCP`)

**Target Platform**: Cloud Run (backend)、Cloudflare Workers (frontend)

**Project Type**: web-service (backend + frontend)

**Performance Goals**: 1 年分の Digest を 1 回の呼び出しで返す。重くなったら絞り込みを SQL に移す (R6、ponytail)

**Constraints**: backend はサーバー関数からだけ呼ぶ。AI のトークンは HttpOnly Cookie にだけ置く。ツールの返り値に人や AI の登録を指す識別子を入れない

**Scale/Scope**: backend の操作 1 つ、SQL 1 つ、ページ 1 つ、ツール 1 つ

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
|---|---|---|
| I. 仕様駆動 | ✅ | spec → plan の順。実装は承認後 |
| II. 契約ファースト | ⚠️ | `openapi.yaml` に操作を足し、strict server を実装する。SQL は `digests.sql` に足して sqlc で生成し、生成物を同じコミットに入れる。エラーは Problem Details。一覧は `{items}` ではなく既存の `DigestPage` (`{digests}`) で返す (Complexity Tracking) |
| III. サーバー関数経由 | ✅ | ツール → サーバー関数 (zod) → backend。ブラウザから backend を直接呼ばない |
| IV. 最小実装 | ✅ | 応答のスキーマは既存の `DigestPage` を使い回す。`toDigests` に `public` の引数を足すだけで既存の組み立てを使う。絞り込みは純粋な関数 1 組。1 年分を一度に受け取る簡略化は ponytail コメントに残す |
| V. テストとスキーマ | ✅ | 期間の規則は OpenAPI (必須・date) + handler の判定 + zod。テストは下の「テスト」のとおり |

**ADR**: adr/frontend/0014 Decision 1 (サーバー関数を包むだけのツールは作らない) の例外になる。`/ai/login` と同じ理由 (ヘッドレスの AI には HttpOnly Cookie の外に読む手段がなく、読むのは HTML にも RSS にも出ない非公開のデータ) で、ADR 0014 に節を足す (research R4)。

## Project Structure

### Documentation (this feature)

```text
specs/034-analyst-article-read/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/api.md
└── tasks.md             # /speckit-tasks で作る
```

### Source Code (repository root)

```text
backend/
├── api/openapi.yaml                       # GET /digests/range (analystAuth)
├── db/queries/digests.sql                 # ListDigestsInRange
├── internal/
│   ├── api/gen.go                         # 生成
│   ├── db/digests.sql.go                  # 生成
│   └── handler/
│       ├── handler.go                     # ListDigestsInRange、toDigests に public を足す
│       └── range.go (+ range_test.go)     # 期間の判定
└── cmd/server/main_test.go                # router: 抜けで 400、管理者で 401

frontend/
├── src/
│   ├── shared/api/
│   │   ├── openapi.gen.ts                 # 生成
│   │   └── schemas.ts                     # digestStatus を export
│   ├── app/routes/_shell/ai.articles.tsx  # context.viewer.aiSession のロールをページに渡す
│   └── pages/ai-articles/
│       ├── index.ts
│       ├── api/
│       │   ├── registered-digests.ts      # サーバー関数 listRegisteredDigests
│       │   └── registered-digests.server.ts (+ registered-digests.test.ts)  # runListRegisteredDigests
│       ├── model/
│       │   ├── placements.ts (+ .test.ts) # 期間の規則、平らにする、絞る
│       │   └── article-tools.ts           # find_registered_articles の登録
│       └── ui/ai-articles-page.tsx (+ .module.css)
└── e2e/ai-articles.spec.ts

adr/frontend/0014-use-webmcp-for-site-defined-page-operations.md  # 例外の節を足す
docs/agent-mcp.md                                                # 解析のロールで使うページとツールを書く
```

**Structure Decision**: FSD のページスライス `pages/ai-articles` に閉じる。`/ai/login` の `pages/ai-login` と同じ形。ほかのページから使わないので `shared` には出さない (`shortDescription` と `category` などの既存のものだけ `shared` から使う)。

## 設計の要点

1. **backend**
   - `ListDigestsInRange`: `entry_date > after AND entry_date < before`、管理者の Digest、`ORDER BY entry_date DESC`。
   - handler: 期間の判定 → SQL → `ListArticlesByDigests` → `toDigests(ds, rows, false)`。`publishedWithArticles` に `public` を足して使い回す。
   - 期間の判定 `checkRange(after, before)`: `after < before` と `before − after − 1 ≤ 366` 日。外れたら `apperr.ValidationFailed` で、前後の順か期間の長さかが分かる `detail` を付ける。
2. **frontend**
   - `placements.ts`: `rangeInput` (zod、期間の `refine`)、`findRegisteredInput` (`rangeInput` に検索語・条件・`limit` を足す)、`toPlacements(digests)`、`findPlacements(placements, input)`。
   - サーバー関数 `listRegisteredDigests`: `rangeInput` で検証し、`readAiToken()` で backend を呼んで `digestPage.parse` する。トークンがない・`SessionExpiredError` は `undefined`。
   - `__root.tsx` の `beforeLoad` が照合した `context.viewer.aiSession` を読み、ロールが `analyst` のときだけページが `useArticleTools` で登録する。ほかのロール・未ログインには、`/ai/login` で解析のロールでログインすることと、ログイン済みならページを開き直すことを書いた文だけを出す。
   - ツール `find_registered_articles`: 入力を `safeParse` → サーバー関数 → `findPlacements` → JSON。`undefined` なら `{ error: "解析のロールでログインし直してください" }`。
3. **見た目**: `/ai/login` と同じ、見出しと文だけのページ。CSS は `ai-login-page.module.css` と同じトークンの指定にする。

## テスト

| 種類 | 対象 | 件数 |
|---|---|---|
| go unit | `checkRange`: 同じ日・逆・間 366 日 (通る)・367 日 (断る) を表で | 1 |
| go router | `/digests/range`: 解析で `before` 抜け → 400、管理者 → 401 | 1 |
| Vitest | `toPlacements`: 全状態・`hidden`・再掲載・子を行にし、`listed=false` の親を除く | 1 |
| Vitest | `findPlacements`: 検索語 (タイトル・URL)、各条件、ドメインのサブドメイン、`truncated` | 表で 1 |
| Vitest | `rangeInput`: 366 日は通り 367 日と前後逆は断る | 1 |
| Vitest | `runListRegisteredDigests`: 401 は `undefined` で Cookie を残し、500 は例外 | 1 |
| Playwright | `ai-articles`: 管理者が下書きの Digest を登録 → 解析の AI がログイン → ツールで `status: draft` の記事が返り、Digest のない期間は空で返る | 1 |

ほかのロールで断る (401) ことは、既存の `TestAgentRoleMismatch` が全 scheme で押さえる。

## Complexity Tracking

| 違反 | 必要な理由 | 却下した代替案 |
|---|---|---|
| 一覧応答を `{items: [...]}` で包まない (原則 II) | Digest の一覧を返す既存の操作はどれも `{digests}` で、同じ `DigestPage` と `digestPage` の parse を使い回せる | `items` の新しいスキーマ: 中身が同じ型が 2 つになり、Digest の一覧の中でこの操作だけ形が変わる |
