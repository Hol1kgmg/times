---
description: "Task list for 032-timeline-webmcp-explore"
---

# Tasks: タイムラインの WebMCP ツールで、読み込み済みの記事を判断・調査・探索できるようにする

**Input**: `/specs/032-timeline-webmcp-explore/` の spec.md・plan.md・research.md・data-model.md・contracts/timeline-tools.md・quickstart.md

**Tests**: plan の Constitution Check V で求めている分だけ書く (Vitest: `read-digests.test.ts` 2 件 + `find-articles.test.ts` 1 件、e2e: `webmcp.spec.ts` のタイムラインの 1 本を広げる)。テスト名は仕様の言葉で書く (.agents/rules/quality.md)。

**Paths**: frontend だけを変える。パスは `frontend/` 起点。backend・API・DB は変えない。

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [X] T001 `git mv frontend/src/pages/digest-timeline/model/search-articles-tool.ts frontend/src/pages/digest-timeline/model/timeline-tools.ts` で改名し、`useSearchArticlesTool` を `useTimelineTools` に改め、`frontend/src/pages/digest-timeline/ui/timeline-page.tsx` の import と呼び出しを合わせる (この時点では `search_articles` だけを登録したまま、research R6)

---

## Phase 2: Foundational

- [X] T002 `frontend/src/shared/lib/find-articles.ts` に概要を切る `shortDescription(description: string | undefined): string | undefined` を export する。「`description` が 100 字を超えたら、99 字 + 「…」にする」(data-model「共通: 概要の切り方」)。字数は `Array.from` で数え、サロゲートペアを割らない。US1・US2 の両方が使う

**Checkpoint**: `just fe-typecheck` が通る

---

## Phase 3: User Story 1 - 読み込み済みの Digest を眺めて判断できる (P1) 🎯 MVP

**Goal**: `read_digests` で、読み込み済みの Digest を日付ごとに親子・HOT・概要・再掲載の印を保って読める

**Independent Test**: `/timeline` で `read_digests` を `{}` で呼ぶと、新しい日から 7 日分が `loaded` 付きで返り、8 日以上あれば `next.to` が付く (quickstart 2・3)

- [X] T003 [US1] `frontend/src/pages/digest-timeline/model/read-digests.ts` を新規作成し、`readDigestsInput` (Zod) を定義する: `from` は `z.iso.date().optional()`、`to` は `z.iso.date().optional()`、`category` は `schemas.ts` の `category.optional()`、`.refine` で「`from` があれば `from <= to`」(誤りは `from は to より前の日付にしてください`、path `["from"]`)。各引数に `.describe()` を付ける。`registerTool` が `toJSONSchema` に通すので `transform` と `default` は使わない (`findArticlesInput` と同じ)
- [X] T004 [US1] 同ファイルに返り値の型 `ReadDigestsResult` / `ToolArticle` / `ToolChild` を data-model のとおりに定義する: `loaded: { from; to } | null`、`digests: { entryDate; articles: ToolArticle[] }[]`、`next: { to } | null`。見える親は `{ id, title, url, category, hot, repost, description?, children }`、非公開の場所は `{ concealed: true, category, children }`、子は `{ id, title, url, category, hot, description? }` (子に再掲載の印は付けない)
- [X] T005 [US1] 同ファイルに `readDigests(digests: Digest[], input): ReadDigestsResult` を実装する: 画面の `digests` は古い順なので `toReversed()` → `from`/`to` で日を絞る → `category` があればそのカテゴリの親だけ残す (子は親に付いたまま) → 記事が 0 件の日を落とす → 新しい日から 7 日分 (`TIMELINE_PAGE_SIZE` を使う) を返し、残りがあれば `next.to` に返した最も古い日の前日を入れる。親は `frontend/src/shared/lib/group-by-category.ts` の `groupByCategory` で並べる。印は `frontend/src/shared/ui/digest-post.tsx` と同じ式: `repost` は `firstPublishedOn !== undefined`、`hot` は `!article.repost && article.hot` (research R7、FR-004)。隠した記事 (`hidden`) は画面と同じ扱いにする。`description` は T002 の `shortDescription` を通す。`loaded` は読み込み済みの最も古い日と新しい日 (絞り込みに関わらず、Digest がなければ `null`、FR-007)
- [X] T006 [US1] `frontend/src/pages/digest-timeline/model/read-digests.test.ts` を新規作成し 2 件書く: (1) 8 日以上あると新しい日から 7 日だけ返し、`next.to` が返した最も古い日の前日になる (2) 画面と同じ印が付く: 再掲載の親は `repost: true` で HOT にならず、非公開の場所は中身を返さず `concealed` と子だけを返す
- [X] T007 [US1] `frontend/src/pages/digest-timeline/model/timeline-tools.ts` に `read_digests` を登録する: description は contracts/timeline-tools.md の文のまま、`input: readDigestsInput`、`annotations: { readOnlyHint: true, untrustedContentHint: true }`、`execute: (input) => JSON.stringify(readDigests(latest.current, input))`。`search_articles` と同じ effect・同じ `AbortController` で登録する (FR-018)

**Checkpoint**: `just test` で T006 が通る

---

## Phase 4: User Story 2 - 探した記事の重要度と話題のつながりを判断できる (P2)

**Goal**: `search_articles` の当たった記事に `hot`・`description`・`parentId` が付く。入力・当たり方・並び順・件数は変えない

**Independent Test**: 子の記事が当たる語で `search_articles` を呼ぶと、`parentId` と `hot` が付いて返る

- [X] T008 [US2] `frontend/src/shared/lib/find-articles.ts` の `ArticleHit` に `hot: boolean`・`description?: string`・`parentId?: ArticleId` を足し、`listedArticles` で子を平らにするときに親の ID を持たせる (非公開の場所の子には `parentId` を入れない)。`description` は `shortDescription` を通す。`hot` はその記事の `hot`。並び順・当たり方・`limit`・`truncated` は変えない (FR-010)
- [X] T009 [US2] `frontend/src/shared/lib/find-articles.test.ts` に 1 件足す: 子の記事が当たると親の ID と HOT が付く。既存のテストがそのまま通ることで並び順が変わらないことを確かめる (SC-003)
- [X] T010 [US2] `/ask` が足した項目をモデルにも保存にも渡していないことを確かめる: `picksPrompt` が `title` だけ、`storedPick` が ID と日付だけを使っているかを読み、`ArticleHit` を丸ごと渡している箇所があれば項目を絞る (FR-011。`grep -rn "listedArticles\|findArticles\|ArticleHit" frontend/src`)

**Checkpoint**: `just test` で find-articles の全件が通る

---

## Phase 5: User Story 3 - 見つけた記事を人の画面で示せる (P3)

**Goal**: `show_article({ id, entryDate })` で、その記事の行を画面の中ほどまでスクロールしてフォーカスする

**Independent Test**: 読み込み済みの記事の ID と日付を渡すと、その行が画面の中ほどに来てフォーカスされる (quickstart 5)

- [X] T011 [US3] `frontend/src/pages/digest-timeline/model/read-digests.ts` に `showArticleInput` (Zod) を定義する: `id` は `z.uuid()` (ブランド型は付けない)、`entryDate` は `z.iso.date()`、どちらも必須で `.describe()` 付き。同ファイルに `findShown(digests, { id, entryDate }): TitleHit | undefined` を実装する: `entryDate` の日の見える親とすべての子から、隠していない記事を `id` で探す (`TitleHit` は `frontend/src/pages/digest-timeline/model/timeline.ts`)
- [X] T012 [US3] `frontend/src/pages/digest-timeline/model/timeline-tools.ts` の `useTimelineTools(digests, show: (hit: TitleHit) => void)` で `show` も ref に入れ、`show_article` を登録する: description は contracts のまま、annotations なし (research R5)。見つかれば `show(hit)` を呼んで `記事を表示しました` を返し、なければ `isError: true` で `読み込み済みの {entryDate} の Digest に、この id の記事はありません。read_digests か search_articles で id と entryDate を確かめてください` を返す (`registerTool` の誤りの返し方は `frontend/src/shared/lib/webmcp` を見て合わせる)
- [X] T013 [US3] `frontend/src/pages/digest-timeline/ui/timeline-page.tsx` で `show` を作って `useTimelineTools(digests, show)` に渡す: `flushSync(() => { setSearching(false); })` の後に `moveTo(hit)` (research R4、既存の `onClose` と同じ順)。`picked` / `searched` / `unopened` の ref には入れない (research R2、FR-014)

**Checkpoint**: `just fe-typecheck` が通る

---

## Phase 6: Polish & Cross-Cutting

- [X] T014 [P] `frontend/e2e/webmcp.spec.ts` のタイムラインの 1 本 (`search_articles` で語を並べて呼ぶ test) を広げる: `search_articles` の期待に `hot`・`parentId` を足し、同じ記事を `read_digests` で読めることと、`show_article` でその記事のリンクにフォーカスが移ること (`toBeFocused`) を続けて確かめる。新しい spec は作らない
- [X] T015 [P] `adr/frontend/0014-use-webmcp-for-site-defined-page-operations.md` に、タイムラインの `search_articles` / `read_digests` / `show_article` の節を足し、Non-goal「画面に出していない公開データを読むツール」に、概要は記事カードに出る画面の状態で、読むのは読み込み済みの範囲だけ (サーバーへ取りに行かない) と注記する (FR-019)
- [X] T016 完了の判定を回す: `just lint && just test`、`just fe-typecheck`、e2e は .agents/rules/quality.md の手順 (`just be-dev-e2e` をバックグラウンドで起動 → `http://localhost:8081/health` を待つ → `just fe-test-e2e webmcp` → `docker compose stop api-e2e`)。落ちたら出力を添えて報告する
- [X] T017 quickstart.md の「手で確かめること」1〜5・7〜9 を kitesurf (`list_webmcp_tools` / `execute_webmcp_tool`) でローカルの `/timeline` に対して確かめる。6 (本番の返り値の大きさ) はデプロイ後に investigate-production skill で測る

---

## Dependencies & Execution Order

- **Phase 1 (T001)** → **Phase 2 (T002)** → US1・US2・US3
- **US1 (T003–T007)**: T002 に依存。T003 → T004 → T005 → T006・T007
- **US2 (T008–T010)**: T002 に依存。US1 とは独立 (同じファイルを触らない) なので US1 と並行できる
- **US3 (T011–T013)**: T011 は T003 と同じファイル (`read-digests.ts`)、T012 は T007 と同じファイル (`timeline-tools.ts`) なので US1 の後
- **Polish**: T014 は US1〜US3 の後。T015 はいつでも可。T016・T017 は最後

## Parallel Opportunities

- US1 (T003–T007) と US2 (T008–T010) は別ファイルなので並行できる
- T014 (e2e) と T015 (ADR) は並行できる

## Implementation Strategy

- **MVP**: Phase 1 + 2 + US1 (`read_digests`)。語なしで全体を読めることが、いちばん欠けている役割 (spec US1 の Why)
- 次に US2 (返り値の追加だけ)、最後に US3 (画面の操作)
- 各 Story の Checkpoint で止めて確かめられる。e2e は 3 つそろってから T014 で 1 本にまとめる
