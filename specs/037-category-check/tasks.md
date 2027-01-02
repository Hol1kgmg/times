# Tasks: 期間を指定して AI のカテゴリ判定を今の分類と比べ、納得できる結果をまとめて反映する

**Input**: Design documents from `/specs/037-category-check/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/server-functions.md, quickstart.md

**Tests**: 含める (constitution V)。件数は plan.md の「テスト」のとおり

**範囲**: issue #451。backend の API と画面 (View) は実装済みなので、残りは両者をつなぐ frontend のサーバー関数・CSV・ルート・e2e

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 並行してできる (別のファイルで、終わっていないタスクに依存しない)
- **[Story]**: spec.md の User Story の番号
- `[X]` は、このブランチにコミット済みのもの

---

## Phase 1: Setup

足す依存・設定・テーブルはないので、タスクはない。

---

## Phase 2: Foundational (全 User Story の前提)

- [X] T001 `backend/api/openapi.yaml` に `listArticlesForCategoryCheck` と `recategorizeArticles` を足し、`backend/internal/handler/recategorize.go` とそのテスト、`backend/cmd/server/main_test.go` の 400・401 のテストを書く (9fbc23f、b4fbce1)
- [X] T002 `frontend/src/pages/category-check/ui/category-check-view.tsx` に画面と Storybook を、`frontend/src/pages/category-check/model/check.ts` に判定の結果の分け方・並べ替え・期間の長さとテストを書く (5da7cf1、47a17d7、2948cf0)
- [X] T003 `frontend/src/shared/api/schemas.ts` に、`openapi.gen.ts` の生成型へ `satisfies z.ZodType<Schemas[...]>` で縛ったスキーマを足す
  - `categoryCheckPage`: `items` は `{ id: articleId, title, url, category }` の配列、`next` は `articleId` で省略可
  - `categoryChanges`: `{ articleId, from: category, category }` の配列。1〜100 件 (openapi.yaml の `minItems: 1`・`maxItems: 100`)
  - `recategorizedArticles`: `entryDates` は `z.iso.date()` の配列、`failed` は `{ articleId, reason }` の配列。`reason` は `not-reviewable` / `category-changed` / `same-category` / `unexpected`

**Checkpoint**: backend の応答と反映の入力を型で読める

---

## Phase 3: User Story 1 - 期間を選んで判定させ、記事ごとのズレを見る (P1) 🎯 MVP

**Goal**: 管理者が期間を選ぶと、その期間に初めて載った記事がすべて判定され、記事ごとのズレが出る

**Independent Test**: 記事のある期間で判定し、対象の記事がすべて結果に出ることと、記事のカテゴリが変わっていないことを確かめる。AI のないローカルでは、すべて「判定できず」で出る

- [X] T004 [US1] `frontend/src/shared/api/category-answer.ts` に、しきい値で落とす前の答えのスキーマを足す。`choice` は `category`、`probabilities` は 7 カテゴリすべてをキーに持つ 0〜1 の数 (`z.record(category, ...)`)。登録時の推定の `choiceAnswer` と `categoryFromAnswer` の振る舞いは変えない
- [X] T005 [US1] `frontend/src/shared/api/category-answer.test.ts` に、確率が 1 カテゴリでも欠けた答えと、決まったカテゴリの外の `choice` を断るテストを足す
- [X] T006 [US1] `frontend/src/shared/api/category-suggestion.server.ts` から、clef を呼んで `choiceAnswer` を返すところを関数に切り出し (AI がなければ `null`)、`suggestCategoryWithAi` もそれを使う形にする。モデル・`categoryCriteria`・渡す項目 (URL とタイトル) は 1 か所に置く (FR-004、R7)。`console.log` は `suggestCategoryWithAi` に残す。切り出した関数を `frontend/src/shared/api/index.server.ts` から出す
- [X] T007 [US1] `frontend/src/pages/category-check/api/category-check.ts` に `loadCheckPage` (GET) を書く
  - 入力 `{ from, to, cursor? }` を Zod で検証する。`from <= to`、366 日以内 (`model/check.ts` の `isTooLong` を使う)
  - `requireAdminToken()` を渡して `GET /articles/category-check` を呼ぶ。API の `after`・`before` は両端を含まないので、`after` は `from` の前日、`before` は `to` の翌日にする (R1)
  - 応答は `categoryCheckPage` の `parse` を通し、`{ items, next? }` を返す
- [X] T008 [US1] `frontend/src/pages/category-check/api/category-check.ts` に `judgeArticles` (POST) を書く
  - 入力 `{ articles: { url, title }[] }`、1〜10 件。先頭で `requireAdminToken()` を呼ぶ
  - T006 の関数を並行して呼び、T004 のスキーマを通して、入力と同じ順・同じ件数の `(Answer | "failed")[]` を返す
  - AI がないとき・AI のエラー・答えの形の違いは、その記事だけ `failed` にする。メッセージに `3036` (無料枠切れ) を含む例外だけは投げ直し、全体を失敗させる (R3)
  - 記事・Digest・キャッシュに触れない (FR-005)
- [X] T009 [US1] `frontend/src/pages/category-check/ui/category-check-page.tsx` を作り、`CategoryCheckView` の `onLoad` と `onJudge` をつなぐ
  - `onLoad`: `loadCheckPage` を `next` がなくなるまで続けて呼び、全件を返す
  - `onJudge`: `judgeArticles` と 1.5 秒の待ちを `Promise.all` で同時に始め、両方が終わってから結果を返す。clef は 1 分に 500 回までなので、送る間隔を 1.5 秒以上にするため (R2)。送る前に待つ形にしない。待つ間に画面を離れても 1 回分を送ってしまうため (FR-008)
  - `initialPeriod` はルートの loader の値を渡す
- [X] T010 [US1] `frontend/src/pages/category-check/index.ts` と `frontend/src/app/routes/_shell/_admin/admin.articles.category-check.tsx` を作る。loader で `Temporal.Now.plainDateISO("Asia/Tokyo")` から今日までの 1 か月を決めて返す (R6)。`frontend/src/app/routeTree.gen.ts` は生成する
- [X] T011 [US1] `frontend/src/app/layout/sidebar.tsx` の「カテゴリの見直し」のすぐ下に「AI の判定とのズレ」(`/admin/articles/category-check`) を足す。WebMCP の移動先にもなる `adminChannels` には入れない (adr/frontend/0014)

**Checkpoint**: 画面を開いて判定でき、記事は変わらない。`onApply` と `onDownload` は View の必須の props なので、型チェックは T015 と T018 まで通らない

---

## Phase 4: User Story 2 - まとめの数字から、直す基準としきい値を決める (P1)

**Goal**: しきい値ごとの見込みと、カテゴリごとの一致が分かる

**Independent Test**: 今のカテゴリと AI の判定が分かっている記事の組で、まとめの割合と件数が手計算と合うことを確かめる

- [X] T012 [US2] `frontend/src/pages/category-check/model/report.ts` に `thresholdReport` と `categoryReport`、`report.test.ts` にそのテスト、`frontend/src/pages/category-check/ui/report.tsx` に表を書く (5da7cf1)

**Checkpoint**: Phase 3 の判定の結果がそのまま入るので、つなぐ作業はない

---

## Phase 5: User Story 3 - 納得できる結果をまとめて反映する (P2)

**Goal**: しきい値以上でズレた記事と、一緒に変わる子のカテゴリだけが変わり、公開画面にもすぐ出る

**Independent Test**: しきい値以上・未満・一致の記事を反映し、しきい値以上の記事だけが公開画面でも変わることを確かめる。ローカルでは反映の対象が出ないので、API は実 DB、画面からは本番で確かめる (quickstart.md)

- [X] T013 [US3] `frontend/src/pages/category-check/api/category-check.ts` に `recategorizeArticles` (POST) を書く。入力 `{ items }` は `categoryChanges` で検証し、`requireAdminToken()` を渡して `POST /articles/recategorize` を呼ぶ。応答は `recategorizedArticles` の `parse` を通し、`entryDates` が空でなければ `purgeDigestCaches` に渡してから `failed` を返す (R4)
- [X] T014 [P] [US3] `backend/api/http/category-check.http` に、`listArticlesForCategoryCheck` (続きの `cursor` を含む) と `recategorizeArticles` の呼び出し例を書く。token の取り方は `category-proposals.http` に合わせる
- [X] T015 [US3] `frontend/src/pages/category-check/ui/category-check-page.tsx` の `onApply` に `recategorizeArticles` をつなぐ。10 件ずつ分けて前の応答を待つのは View が済ませている

**Checkpoint**: 反映した記事が公開画面に出る

---

## Phase 6: User Story 4 - 結果を手元に残して分析する (P2)

**Goal**: 判定したすべての記事を、1 件 1 行の CSV で保存できる

**Independent Test**: CSV だけで、しきい値を変えたときの結果を画面と同じ値で計算できることを確かめる

- [X] T016 [US4] `frontend/src/pages/category-check/ui/category-check-view.tsx` の `rejectLabels` を `frontend/src/pages/category-check/model/check.ts` へ移して export し、CSV と画面で同じ文言を使う
- [X] T017 [US4] `frontend/src/pages/category-check/model/csv.ts` に、`CheckRow[]` としきい値から CSV の文字列を作る関数を書く
  - 1 行目は見出し。列は data-model.md の順: URL、タイトル、判定したときのカテゴリ、AI の判定、しきい値を通した後のカテゴリ (届かなければ `未分類`)、7 カテゴリの確率 (丸めない)、判定 (`できた` / `できず`)、反映 (`済み` / `できず` / 空)、反映できなかった理由。判定できなければ、AI の判定・しきい値を通した後のカテゴリ・確率は空
  - 先頭に BOM、改行は CRLF、すべての値を引用符で囲み、値の中の `"` は `""` にする
  - `=` `+` `-` `@` タブ 復帰 で始まるタイトルには、先頭に `'` を付ける (R5)
  - `csv.test.ts` に、引用符・改行・数式で始まるタイトル、しきい値ちょうどと届かない記事、判定できなかった記事、反映できなかった理由のテストを書く
- [X] T018 [US4] `frontend/src/pages/category-check/ui/category-check-page.tsx` の `onDownload` で、T017 の文字列を `Blob` と `<a download>` で保存する

**Checkpoint**: すべての User Story が画面から動く

---

## Phase 7: 仕上げ

- [X] T019 `frontend/e2e/category-check.spec.ts` に e2e を 1 本書く。`loggedInState` で記事を 1 件登録し、サイドバーから画面を開き、その日だけの期間で判定すると、記事が「判定できず」で「記事ごと」と CSV に出て、`/timeline?date=` のカテゴリは変わらない。日付はほかの spec が使っていない 1000 年台の帯 (`Date.UTC(1000, 0, 2)` から) を、`category-proposals.spec.ts` と同じく実行ごとにずらす
- [X] T020 [P] `adr/frontend/0011-suggest-category-with-workers-ai-clef.md` の Affected paths に `frontend/src/pages/category-check/` を足す
- [X] T021 完了の判定を通す: `just lint`・`just test`・`just fe-typecheck`・`just fe-build`、e2e は `category-check` と、推定の切り出しが登録に触れるので `digest-new`
- [X] T022 quickstart.md の「反映の API (実 DB)」の 4 項目を、e2e 用の backend と T014 の例で確かめる
- [X] T024 `frontend/e2e/vite.config.ts` で `cloudflare:workers` を偽の AI (`frontend/e2e/cloudflare-workers.ts`) に差し替え、T019 の e2e を、反映して公開画面のカテゴリが変わるところまで延ばす
- [ ] T023 デプロイの後に、quickstart.md の「本番」の 5 項目を確かめ、1 日に判定できる件数を `specs/037-category-check/research.md` の R3 に書く

---

## Dependencies & Execution Order

```text
T003 ─┬─ T007 ─────────┐
      │ T004 → T005    │
      │ T004・T006 → T008 → T009 → T010 → T011   (US1)
      │                             ├─ T013 → T015 (US3)
      └─ T013                       └─ T016 → T017 → T018 (US4)
T014 はいつでもよい
US1・US3・US4 → T019 → T021 → T022 → デプロイ → T023
```

- **US1**: T003 の後に始められる。ほかの User Story に依存しない
- **US2**: 実装済み。画面で見るには US1 の判定の結果が要る
- **US3・US4**: 互いに依存しないが、どちらも US1 のページにつなぐ
- `api/category-check.ts` は T007・T008・T013、`category-check-page.tsx` は T009・T015・T018 が同じファイルを触るので、順に進める

## Parallel Opportunities

- US1: T004 と T007 は別のファイルなので並行できる (T007 は T003 の後)
- US3・US4: US1 の後なら、T013・T014 と、T016 → T017 を並行できる。ページへの配線 (T015・T018) だけは順に行う
- 仕上げ: T020 はほかと並行できる

## Implementation Strategy

- **MVP**: Phase 2 と Phase 3。US2 は実装済みなので、判定とまとめまで同時にそろい、「基準としきい値を数字で決める」目的を果たせる
- View が反映と CSV の props も必須にしているので、公開の単位は US1〜US4 をまとめて 1 つにする。MVP だけを先に出すためのダミーの props は作らない
- 順に進めるなら T003 → US1 → US4 → US3 → 仕上げ。反映は元に戻せず、控えの CSV を先に使える形にしておくため
- 反映を画面から通す確認は本番だけになる (plan.md の Complexity Tracking)。T023 の反映は、しきい値を上げて数件に絞って行う
