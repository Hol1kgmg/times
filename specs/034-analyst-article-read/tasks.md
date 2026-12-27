# Tasks: 解析のロールの AI が、登録済みの記事を期間で読み、検索・絞り込みする

**Input**: Design documents from `/specs/034-analyst-article-read/`

**Prerequisites**: plan.md、spec.md、research.md、data-model.md、contracts/api.md、quickstart.md

**Tests**: 含める (constitution V: 受け入れシナリオはテストが通ることで完了とする)。件数は plan.md の「テスト」の表のとおりで、増やさない

**Organization**: User Story ごと。US1 だけで、期間の掲載を全部読める状態になる

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、未完了のタスクに依存しない
- `openapi.yaml` に操作を足すと、handler を書くまで backend がビルドできない。T004〜T006 は続けて行い、生成物 (`backend/internal/api/gen.go`・`backend/internal/db/digests.sql.go`・`frontend/src/shared/api/openapi.gen.ts`) と同じコミットに入れる

## 既存コードを見て plan.md から変えた点

- **`toDigests` の呼び出し**: `handler.go` のほかに `feed.go` と `handler_test.go` にもある。どれも `true` を渡し、今の結果を変えない

## Phase 1: Setup

新しい依存も設定もない。

- [X] T001 `main` から作業ブランチ `034-analyst-article-read` を切る (今は `main` にいて、`specs/034-analyst-article-read/` が未コミット)

---

## Phase 2: Foundational

**Purpose**: 全状態の Digest を組み立てられるようにする。振る舞いは変えない

- [X] T002 `backend/internal/handler/handler.go` の `toDigests` と `publishedWithArticles` に引数 `public bool` を足し、`toDigest` へ渡す。公開以外も扱うので `publishedWithArticles` は `digestsWithArticles` に改名する。既存の呼び出し (`handler.go` の `ListPublishedDigests`・`ListRecentDigests`・`ListDigestIndex`、`backend/internal/handler/feed.go` の `toRSS`、`backend/internal/handler/handler_test.go` の `TestToDigestsKeepsArticlesWithTheirDigest`) はすべて `true` を渡す

**Checkpoint**: `just test` で既存の go test がすべて通る

---

## Phase 3: User Story 1 - 期間を決めて登録済みの記事をすべて読む (P1) 🎯 MVP

**Goal**: 解析のロールの AI が `/ai/articles` のツールに `after`・`before` を渡し、その間の全状態の掲載を印付きで受け取る

**Independent Test**: 下書きの Digest を登録し、解析のセッションでその日を挟む期間を読むと `status: draft` で返る。管理者のセッションでは 401 になる

### backend

- [X] T003 [P] [US1] 期間の判定 `checkRange(after, before time.Time) error` を `backend/internal/handler/range.go` に、表のテスト 1 件を `backend/internal/handler/range_test.go` に書く。`after < before` でなければ前後の順を、`before − after − 1 ≤ 366` 日でなければ期間の長さを直すよう書いた `detail` で `apperr.ValidationFailed` を返す。表の行: 同じ日 (断る)、前後が逆 (断る)、`2027-12-31`〜`2029-01-01` の間 366 日 (通る)、`2027-12-31`〜`2029-01-02` の間 367 日 (断る)。2 つの断りの `detail` が違うことも見る
- [X] T004 [US1] `backend/api/openapi.yaml` の `/digests/published` の後に `GET /digests/range` (`listDigestsInRange`) を contracts/api.md のとおり足す。`security` は `analystAuth` だけ、`after`・`before` は `required: true` の `format: date`、応答は 200 が既存の `DigestPage`、400 が `BadRequest`、401 が `Unauthorized`
- [X] T005 [US1] `backend/db/queries/digests.sql` に `ListDigestsInRange :many` を足し、`just be-gen` を実行する。条件は `entry_date > after AND entry_date < before` と、`ListPublishedDigests` と同じ管理者の `created_by`。`status` は見ない。`ORDER BY entry_date DESC, created_at DESC` (T004 の後)
- [X] T006 [US1] `backend/internal/handler/handler.go` に `ListDigestsInRange` を書く: `checkRange` → `s.q.ListDigestsInRange` → `digestsWithArticles(ctx, ds, false)`。期間に Digest がなければ `{digests: []}`。1 年分を一度に返す簡略化を `ponytail:` コメントに 1 行で残す (上限: 1 年分の Digest、拡張: 重くなったら検索と絞り込みを SQL に移す。research R6) (T002、T003、T005 の後)
- [X] T007 [US1] `backend/cmd/server/main_test.go` に router のテストを 1 件足す。`agentsByRole` と、どのトークンも管理者として通す lookup (`TestAiSessionAuth` と同じ) で `newRouter` を作り、`doAs` で `/digests/range` を呼ぶ: `analyst` で `before` 抜け → 400、`admin` → 401。運用・収集のロールは `TestAgentRoleMismatch` が押さえるので足さない (T006 の後)

### frontend

- [X] T008 [P] [US1] `frontend/src/shared/api/schemas.ts` の `digestStatus` を `export` する。`shared/api/index.ts` は `export *` なので変えない
- [X] T009 [US1] `frontend/src/pages/ai-articles/model/placements.ts` に次を書く (T008 の後)
  - `rangeInput`: `after`・`before` は必須の `z.iso.date()`。`after < before` と、間に入る日付 (`before − after − 1`) が 366 日以内であることを別々の `refine` で見て、それぞれ何を直すかを `error` に書く
  - `findRegisteredInput`: `rangeInput` に `limit` (int、1〜50、省略可。省略時 20) を足す。`refine` の付いた object なので `.safeExtend()` を使う。`registerTool` が `toJSONSchema` に通すので `transform` と `default` は使わず、各項目に `.describe()` を付ける (`after`・`before` は「この日を含まない」と「間は 366 日以内」を書く)
  - `Placement` 型と `toPlacements(digests: Digest[]): Placement[]`: 項目は data-model.md の表のとおり (`id`・`title`・`url`・`category`・`description`・`entryDate`・`status`・`hot`・`hidden`・`repost`・`parentId`)。`description` は `#/shared/lib/find-articles` の `shortDescription` で 100 字に切り、ないときは省く。`listed=false` の親は行にせず、その子の `parentId` には入れる。隠した記事と再掲載は除かない。並びは受け取った Digest の順で、親 → その子。項目は 1 つずつ書き出し、スプレッドで `originalStatus`・`firstPublishedOn` などを混ぜない (FR-006)
  - `findPlacements(placements, input): { articles: Placement[]; truncated: boolean }`: ここでは `limit` で切り、超えたら `truncated: true`
- [X] T010 [US1] `frontend/src/pages/ai-articles/model/placements.test.ts` に 2 件書く (T009 の後)
  - `toPlacements`: 下書き・非公開・公開の Digest、隠した記事、再掲載、HOT、子を印付きの行にし、`listed=false` の親は行にならず子の `parentId` に残る
  - `rangeInput`: 間 366 日は通り、367 日・同じ日・前後逆・片方だけは断る
- [X] T011 [US1] サーバー関数 `listRegisteredDigests` を `frontend/src/pages/ai-articles/api/registered-digests.ts` に書く。`method: "GET"`、`.validator(rangeInput)`、`readAiToken()` のトークンで `backendFetch("/digests/range?…", undefined, { token })` を呼び、`digestPage.parse(…).digests` を返す。トークンがない・`SessionExpiredError` は `undefined`、ほかの失敗は `unwrapBackend` で投げる。401 はロール違いでも返るので、ここで Cookie を消さない。中身は `api/registered-digests.server.ts` の `runListRegisteredDigests` に分け、`api/registered-digests.test.ts` に Vitest を 1 件書く: `/problems/unauthorized` の 401 では `undefined` を返して Cookie `times_ai` を残し、500 では例外になる。`fetch` と Cookie の差し替えは `pages/ai-login/api/ai-session.test.ts` に倣う (T004、T009 の後)
- [X] T012 [US1] `frontend/src/pages/ai-articles/model/article-tools.ts` に `useArticleTools(enabled: boolean)` を書く。`enabled` のときだけ、`pages/ai-login/model/session-tools.ts` と同じ形 (effect で `registerTool`、`AbortController` で外す) で `find_registered_articles` を 1 つ登録する。`annotations: { readOnlyHint: true, untrustedContentHint: true }`。`execute` は `listRegisteredDigests` (渡すのは `after` と `before` だけ) → `toPlacements` → `findPlacements` → `JSON.stringify`。`undefined` なら `{ error: "解析のロールでログインし直してください" }`。説明には、下書き・非公開・隠した記事も返ることと、`truncated` なら期間を狭めて呼び直すことを書く (T009、T011 の後)
- [X] T013 [US1] 画面とルートを作る: `frontend/src/pages/ai-articles/ui/ai-articles-page.tsx`・`ui/ai-articles-page.module.css`・`index.ts`、`frontend/src/app/routes/_shell/ai.articles.tsx`。ルートの component が `Route.useRouteContext()` の `viewer.aiSession?.role === "analyst"` を真偽値で `AiArticlesPage` に渡し、ページが `useArticleTools` に渡す。見た目は `pages/ai-login/ui` と同じ見出しと文だけで、CSS も同じトークンの指定にする。解析のロールでなければ、`/ai/login` で解析のロールでログインすることと、ログイン済みならページを開き直すことを書いた文だけを出す (`getCurrentAdmin` は照合の一時的な失敗でも `aiSession` を空にするため)。サイドバーと `shared/config/channels.ts` には足さない (T012 の後)
- [X] T014 [US1] `frontend/e2e/ai-articles.spec.ts` を 1 本書く: 管理者 (`loggedInState`) が下書きの Digest を登録し、`/admin/ai-agents` で解析のロールの AI を発行 → 別のコンテキストの AI が `/ai/login` の `login_with_token` でログイン → `/ai/articles` で `find_registered_articles` が登録されるのを待ち、その日の前日と翌日を `after`・`before` に渡すと、その記事が `status: "draft"` で返る。続けて `after` にその日、`before` に翌日を渡すと、失敗にならず `articles` が空で返る。先頭に `test.use({ launchOptions: { args: ["--enable-features=WebMCP"] } })`。日付はほかの spec が使っていない 1200 年台の帯にする (1300〜1900 年台は使用済み)。記事の登録は `e2e/webmcp.spec.ts` の `add_articles` / `update_articles`、発行は `e2e/ai-login.spec.ts` の流れに倣う (T007、T013 の後)

**Checkpoint**: `just be-dev-e2e` を起動して `just fe-test-e2e ai-articles` が通る。ここまでで公開できる

---

## Phase 4: User Story 2 - 検索語と条件で絞る (P2)

**Goal**: 期間に加えて検索語・カテゴリ・Digest の状態・HOT・隠したか・ドメインを渡し、当てはまる記事だけを受け取る

**Independent Test**: 同じ掲載の行に条件を 1 つずつ渡し、当てはまる行だけが返る

- [X] T015 [US2] `frontend/src/pages/ai-articles/model/placements.ts` を広げる
  - `findRegisteredInput` に省略できる項目を足す: `keywords` (1〜10 個、各 50 字以内、空白でない語を 1 つ以上。`shared/lib/find-articles.ts` の `findArticlesInput` と同じ制約と文言)、`category`、`status` (`digestStatus`)、`hot`・`hidden` (boolean)、`domain` (1〜253 字)
  - `findPlacements` を、渡した条件すべてに当てはまる行だけに絞る。`hot: false`・`hidden: false` も条件として扱う (省略とは `undefined` で見分ける)。検索語は前後の空白を除いて小文字にし、タイトルか URL にどれか 1 つを含めば当たる。`domain` は小文字にし、URL のホストが同じか `.${domain}` で終われば当たる
  - 検索語があるときは当たった語の数の多い順に並べ、同点は元の並びのまま (`toSorted` は安定)。絞った後に `limit` で切る
- [X] T016 [US2] `frontend/src/pages/ai-articles/model/placements.test.ts` に `findPlacements` の表のテストを 1 件足す: 検索語 (タイトルだけ・URL だけに含む、大文字小文字の違い、当たった数の順)、各条件を 1 つずつ、`hidden: false`、複数の条件、ドメイン (サブドメインは当たり、`notexample.com` は `example.com` に当たらない)、条件なしで全件、`limit` を超えて `truncated: true` (T015 の後)
- [X] T017 [US2] `frontend/src/pages/ai-articles/model/article-tools.ts` のツールの説明に、検索語と条件で絞れること、`truncated` なら条件でも狭められることを足す (T015 の後)

**Checkpoint**: `just test` と `just fe-typecheck` が通る。サーバー関数と SQL は変えないので e2e は足さない

---

## Phase 5: Polish & Cross-Cutting Concerns

- [X] T018 [P] `adr/frontend/0014-use-webmcp-for-site-defined-page-operations.md` の「AI のログイン」の後に、`/ai/articles` の `find_registered_articles` の節を足す。Decision 1 の例外にする理由 (下書き・非公開・隠した記事は HTML にも RSS にも出ず、AI のセッションは HttpOnly Cookie にしかないので、ヘッドレスの AI が読む手段はツールだけ)、認可は backend の `analystAuth` が行いツールの出し分けは認可ではないこと、書き込みのツールがある `/ai/login` に置かない理由を書く (research R4)
- [X] T019 [P] `docs/agent-mcp.md` の「kitesurf」にある「ロールごとの操作はまだなく、ログインしても見られるものは増えない」を直し、解析のロールなら `/ai/articles` の `find_registered_articles` で下書き・非公開・隠した記事も読めると書く
- [X] T020 [P] `packages/project/.apm/skills/investigate-production/SKILL.md` の「今は見られるものが増えない」を直し、画面とツールの表に `/ai/articles` の行を足す。`just apm` で配置し直し、変わった生成物と `apm.lock.yaml` も同じコミットに入れる (`.claude/skills` などの配置先は直接編集しない)
- [X] T021 `just be-gen` で差分が出ないこと、`just lint && just test`、`just fe-typecheck`、`just fe-test-e2e ai-articles ai-login` が通ることを確かめる。e2e の前に `just be-dev-e2e` を起動し、終わったら結果に関わらず `docker compose stop api-e2e` で止める
- [X] T022 quickstart.md の「手で確かめる」のうち自動テストにない所を確かめる: 間が 367 日の期間と前後が逆の期間で `isError` と直し方が返る (手順 6)、運用のロールではツールが出ない (手順 7)

---

## Dependencies & Execution Order

- T001 → T002 → US1 → US2 → Polish
- US1 の backend: T003 は T002 と並べられる。T004 → T005 → T006 → T007
- US1 の frontend: T008 → T009 → T010。T011 は T004 の生成型と T009、T012 は T011、T013 は T012、T014 は T007 と T013 の後
- US2 は US1 の `placements.ts` と `article-tools.ts` を広げるので、US1 の後。T015 → T016・T017
- T018〜T020 は別のファイルなので並べられる。内容が決まる US2 の後に行う

### 要件とタスクの対応

| 要件 | タスク |
|---|---|
| FR-001 | T002、T005、T006、T014 |
| FR-002・FR-003 | T003、T004、T009、T010 |
| FR-004 | T004、T007 (運用・収集は既存の `TestAgentRoleMismatch`) |
| FR-005・FR-006 | T009、T010 |
| FR-007 | T015、T016 |
| FR-008 | T009、T016 |
| FR-009 | T005 (日付順)、T009 (Digest の中の順)、T015 (当たった語の数) |
| FR-010 | T012、T013 |

### Parallel Example

```text
US1:    T003 (range.go) と T008 (schemas.ts)
        T007 (main_test.go) と T010 (placements.test.ts)
US2:    T016 (placements.test.ts) と T017 (article-tools.ts)
Polish: T018、T019、T020
```

## Implementation Strategy

1. **MVP**: Phase 2 と US1。期間の掲載を 1 回に 50 件まで読める。50 件を超える期間は、AI が期間を狭めて読み直す
2. US2 を足す。変えるのはブラウザの中の純粋な関数とツールの説明だけで、backend には触れない
3. Polish で ADR・docs・skill を実際の動きにそろえる。PR は US2 と Polish まで含めた 1 本にする
