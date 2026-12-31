# Implementation Plan: 期間を指定して AI のカテゴリ判定を今の分類と比べ、納得できる結果をまとめて反映する

**Branch**: `feat/category-check-ui` | **Date**: 2026-12-31 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/037-category-check/spec.md`

## Summary

Storybook で決めた画面 (`CategoryCheckView`、実装済み) を管理者用のルートに置き、サーバー関数 3 つ (期間の記事を読む・判定する・反映する) と CSV の保存につなぐ。backend の API は実装済み (9fbc23f、b4fbce1) で、変えない。登録時の推定と同じ関数で clef を呼び、しきい値で落とす前の答えを返す。

## Technical Context

**Language/Version**: TypeScript strict (frontend)。Go の変更はない

**Primary Dependencies**: TanStack Start + Router、Zod、React Aria Components、Workers AI の `@cf/cloudflare/clef`。新しい依存はない

**Storage**: 足さない。判定の結果は画面を開いている間だけ持つ

**Testing**: Vitest、Playwright。AI の判定はローカルにないので、本番で確かめる ([quickstart.md](./quickstart.md))

**Target Platform**: Cloudflare Workers (frontend)、Cloud Run (backend)

**Project Type**: web-service (backend + frontend)

**Performance Goals**: 判定は 1 分に 400 件まで ([R2](./research.md))

**Constraints**: clef は 1 分に 500 回まで。無料枠は 1 日 10,000 neurons で、ほかの AI 機能と共用

**Scale/Scope**: ルート 1 つ、サーバー関数 3 つ。1 か月分の記事を主に想定し、期間は 366 日まで

## Constitution Check

*GATE: 設計の前と後に確かめた。*

| 原則 | 判定 | 根拠 |
|---|---|---|
| I. 仕様駆動 | ✅ | spec → plan → tasks の順。実装はこの計画の承認の後 |
| II. 契約ファースト | ✅ | `openapi.yaml` は変えない。応答は生成型に縛った Zod スキーマで読む |
| III. サーバー関数経由 | ✅ | backend も AI もサーバー関数からだけ呼び、入力を Zod で検証する |
| IV. 最小実装 | ✅ | 依存・設定・テーブルを足さない。推定の呼び出しは既存の関数から切り出して共有する |
| V. テストとスキーマ | ⚠️ | 反映を画面から通す e2e を書けない (Complexity Tracking) |

## Project Structure

### Documentation (this feature)

```text
specs/037-category-check/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md
├── contracts/server-functions.md
└── tasks.md                                   # /speckit-tasks で作る
```

### Source Code (repository root)

```text
frontend/
├── src/app/routes/_shell/_admin/admin.articles.category-check.tsx  # 新規
├── src/app/routeTree.gen.ts                   # 生成
├── src/app/layout/sidebar.tsx                 # 管理者向けのメニューに 1 行
├── src/pages/category-check/
│   ├── index.ts                               # 新規
│   ├── api/category-check.ts                  # 新規: サーバー関数 3 つ
│   ├── model/csv.ts (+ csv.test.ts)           # 新規
│   ├── model/check.ts                         # 断られた理由の文言を ui から移す
│   └── ui/category-check-page.tsx             # 新規: View とサーバー関数をつなぐ
├── src/shared/api/
│   ├── schemas.ts                             # 応答と反映の入力のスキーマ
│   ├── category-answer.ts (+ test)            # しきい値で落とす前の答えのスキーマ
│   ├── category-suggestion.server.ts          # clef の呼び出しを切り出す
│   └── index.server.ts                        # 切り出した関数を出す
└── e2e/category-check.spec.ts                 # 新規

backend/api/http/                              # 2 操作の呼び出し例
```

**Structure Decision**: 使うページが 1 つなので、サーバー関数と CSV は `pages/category-check` に置く。clef の呼び出しだけは登録時の推定と共有するので `shared/api` に置く。

## 設計の要点

- URL は `/admin/articles/category-check`、メニューは「カテゴリの見直し」のすぐ下に「AI の判定とのズレ」で並べる (R6)
- 記事は 1 回のサーバー関数で 1 ページ (50 件) 読み、続きはブラウザから読む (R1)
- 判定は 10 件ずつ、1.5 秒に 1 回まで。反映も 10 件ずつ (R2・R4)
- 記事ごとの失敗は「判定できず」にする。無料枠が尽きたときは止めて、続きから判定できるようにする (R3)
- 反映したら、返ってきた日付のキャッシュを既存の関数で消す (R4)
- CSV はブラウザで作る (R5)
- 最初の期間は、日本時間の今日までの 1 か月 (R6)

## テスト

| 種類 | 対象 |
|---|---|
| Vitest | 答えのスキーマ: 7 カテゴリの確率がそろわない答えと、決まったカテゴリの外の答えを断る |
| Vitest | CSV: 引用符・改行・数式で始まるタイトル、しきい値に届かない記事は未分類、反映できなかった理由 |
| Vitest (実装済み) | 判定の結果の分け方、まとめの割合、並べ替え、期間の長さ |
| go test (実装済み) | 反映を断る条件、2 操作の 400 と 401 |
| Playwright | 登録した記事が、期間を選んだ判定の結果と CSV に出て、カテゴリは変わらない |
| 手動 | 反映 (API)、AI の判定と反映 (本番)。quickstart.md |

## Complexity Tracking

| 違反 | 必要な理由 | 却下した代替案 |
|---|---|---|
| 反映を画面から通す e2e を書かない | ローカルには AI がなく (adr/frontend/0011)、すべて「判定できず」になるので反映の対象が出ない。カテゴリを変える SQL とキャッシュの削除は変更候補の反映と同じ関数で、`category-proposals` の e2e が通る。残る API の口は、手動で実 DB に対して確かめる | 環境変数で偽の判定を返す: 本番のコードにテスト用の分岐が入る。サーバー関数の応答をブラウザで差し替える: TanStack Start の内部の応答の形に依存し、更新のたびに壊れる |
