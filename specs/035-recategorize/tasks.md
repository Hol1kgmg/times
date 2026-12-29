# Tasks: カテゴリの改名と「チーム・キャリア」の新設をアプリに反映する

**Input**: `/specs/035-recategorize/` の spec.md・plan.md・research.md・data-model.md・quickstart.md

**Tests**: 新しく書くのは読み替えの Vitest 1 件だけ。ほかは既存のテストの名前を直す。

- パスはリポジトリのルートから。文と値は plan.md「設計」と data-model.md のものをそのまま使う。

## 旧名の扱い

`git grep -nE 'IT系|UI系|AI系|CategoryIT'` で拾ったもの。

**直す**: 下のタスクにあるファイル。

**直さない**

| 箇所 | 理由 |
|---|---|
| `backend/db/migrations/000002_*`・`000006_*` | 適用済み |
| `specs/001`〜`018` | 当時の記録 |
| `adr/frontend/0011-*.md` | 当時の本番で確かめた記録 |
| `#ask` の履歴の読み込み (`pages/ask/model/history.ts`) | カテゴリを保存していない (research R4) |

生成物 (`backend/internal/api/gen.go`、`docs/schema/`、`frontend/src/shared/api/openapi.gen.ts`、`fixed-chars.txt`、`.woff2`) は手で直さず、コマンドで作り直す。

---

## Phase 1: Setup

なし。

## Phase 2: Foundational (値の定義)

- [X] T001 `just db-migrate-new recategorize` で `backend/db/migrations/000018_recategorize.{up,down}.sql` を作り、data-model.md の手順で書く
- [X] T002 `backend/api/openapi.yaml` の `Category` の enum を data-model.md の 7 つの値・順にし、`x-enum-varnames` を `[CategorySecurity, CategoryDev, CategoryUI, CategoryAI, CategoryTeam, CategoryTools, CategoryOther]`、コメントの「固定 6 カテゴリ」を「固定 7 カテゴリ」(根拠に specs/035 を足す) にして、`just be-gen` を実行する
- [X] T003 `backend/internal/handler/feed.go` の `categoryOrder` を enum と同じ順の 7 つにする
- [X] T004 `frontend/src/shared/api/schemas.ts` の `category` を 7 つの値・順にする

**Checkpoint**: `go build ./...` (backend) が通り、`just fe-typecheck` が T006〜T010 の箇所で落ちる。

---

## Phase 3: User Story 1 - 読み手が新しいカテゴリ名で読める (P1) 🎯 MVP

**Goal**: 旧名の DB でも新名の DB でも、公開画面が新しい名前で開く。

**Independent Test**: quickstart.md の「マイグレーション」と「手で確かめる」の 1・2。

- [X] T005 [US1] `frontend/src/shared/api/schemas.ts` に `storedCategory` を足し、plan.md「読み替え」に挙げた応答のスキーマだけを替える。`frontend/src/shared/api/schemas.test.ts` に 1 件足す: `article` は旧名 3 つを新名として読み、`newArticle` は旧名を断る
- [X] T006 [P] [US1] `frontend/src/shared/ui/category-icons.ts` のキーを改名し、`チーム・キャリア` に既存の `ChartLine` (`#/shared/ui/icons/chart-line`) を当てる (仮。新しいアイコンは作らない)
- [X] T007 [P] [US1] `frontend/src/pages/home/ui/about.tsx` の `categoryTexts` を plan.md「トップの説明」の文にする
- [X] T008 [P] [US1] `frontend/public/llms.txt` の 3 行目のカテゴリの列挙を、新しい 7 つの名前・順にする。「・」を含む名前が 2 つになり区切りと見分けにくいので、区切りを「・」から「、」に変える

---

## Phase 4: User Story 2 - 管理者が新しいカテゴリに登録できる (P1)

**Goal**: 7 つの箱に振り分けて保存でき、旧名は断られる。

**Independent Test**: quickstart.md の「手で確かめる」の 3 と e2e。

- [X] T009 [US2] `frontend/src/pages/digest-editor/model/board.ts` の `byBox` を 7 つのキー・順にする

---

## Phase 5: User Story 3 - 新しい線引きで自動で振り分けられる (P2)

**Goal**: 推定の基準が #412 の線引きと優先の順になる。

**Independent Test**: 本番で plan.md の手順 6 (ローカルでは動かない)。

- [X] T010 [US3] `frontend/src/shared/api/category-suggestion.server.ts` の `criteria` と `instructions` を plan.md「自動推定の基準」の文にする。0.5 のしきい値 (`category-answer.ts`) は変えない

---

## Phase 6: 残りの旧名とまとめ

IT系 → 開発技術、UI系 → UIデザイン、AI系 → AI に置き換える。テストの意味は変えない。`AI系` を `AI` にすると部分一致が広がるので、`indexOf`・正規表現・`toContain` で探しているところは誤って通らないかを見る。

- [X] T011 [P] backend のテスト: `backend/internal/handler/handler_test.go`、`backend/cmd/server/main_test.go`、`backend/cmd/seed/main_test.go` (`api.CategoryIT` は `api.CategoryDev`)
- [X] T012 [P] `backend/api/http/digests.http` と `backend/db/seed.md` (plan.md「シード」。記事を 1 件「チーム・キャリア」へ移す)
- [X] T013 [P] `frontend/src/pages/digest-editor/` のテストと stories: `model/board.test.ts`、`api/rejection-of.test.ts`、`ui/draft-card.stories.tsx`、`ui/repost-picker.stories.tsx`
- [X] T014 [P] `frontend/src/pages/` のほかのテストと stories: `ai-articles/model/placements.test.ts`、`article-search/ui/article-search-page.stories.tsx`、`ask/model/ask.test.ts`、`ask/model/history.test.ts`、`ask/ui/ask.fixtures.ts`、`digest-timeline/model/read-digests.test.ts`、`digest-timeline/model/timeline.test.ts`、`digest-timeline/ui/timeline-page.stories.tsx`、`digest-timeline/ui/timeline-search.test.tsx`、`home/model/digest-markdown.test.ts`
- [X] T015 [P] `frontend/src/shared/` のテストと stories: `api/category-answer.test.ts`、`lib/find-articles.test.ts`、`ui/digest-post.stories.tsx`。stories は `z.input` の型が緩み、旧名が残っても型エラーにならないので検索で確かめる
- [X] T016 [P] e2e: `frontend/e2e/digest-repost.spec.ts`、`frontend/e2e/webmcp.spec.ts`
- [X] T017 `just fe-font-subset` で `frontend/src/app/styles/fonts/` を作り直す (T004〜T007 で文言が決まった後。フォントをネットワークから取る)
- [X] T018 `just db-doc` で `docs/schema/` を作り直す (Docker が要る)
- [X] T019 `git grep -nE 'IT系|UI系|AI系|CategoryIT'` の残りが、上の「直さない」、`000018`、`schemas.ts` の読み替えとそのテストだけであることを確かめる
- [X] T020 quickstart.md の「自動」と「マイグレーション」を行い、すべて通ることを確かめる
- [X] T021 quickstart.md の「手で確かめる」を行う
- [ ] T022 PR を作る。本文に plan.md の「マージの後に人が行う手順」と「戻し方」を写し、#413 は `Refs` にして閉じない (アイコンが残るため)

## この PR ではやらない (後の専用 PR)

- [X] T023 「チーム・キャリア」のアイコンを `users-round` に選び直す。読み替えは消さない (本番の `000018` より先にマージすると公開画面が落ちるため)。#413 は `Refs` にする
- [X] T024 本番の `000018` の適用の後に、`schemas.ts` の `storedCategory` と T005 のテストを消して `category` に戻す。その PR で #413 を閉じる

---

## Dependencies & Execution Order

- T001・T002 → T003・T004 → T005〜T010 → T011〜T016 → T017〜T019 → T020 → T021 → T022
- T005 は T004 と同じファイルなので続けて行う。T006〜T010 は別のファイルなので並べられる。T011〜T016 も並べられる
- T001〜T018 は 1 つの PR に入れる。途中のコミットだけでは型検査が通らない

## Implementation Strategy

MVP は US1 だが、値の定義が全画面で 1 つなので分けて出さない。US1〜US3 を 1 本の PR で出す。
