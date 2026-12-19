---

description: "Task list for 029-title-candidate-switch"
---

# Tasks: 記事タイトルの候補の切り替え

**Input**: Design documents from `/specs/029-title-candidate-switch/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui.md, quickstart.md

**Tests**: plan.md / quickstart.md が Vitest を求めている (`parse-link-preview.test.ts`・`board.test.ts`)。e2e は足さない (画面の中の分岐で、DB・セッション・保存の経路を変えない)。テスト名は仕様の言葉で書く (`.agents/rules/quality.md`)。

**Organization**: ユーザーストーリーごとに分ける。パスは `frontend/src/` からの相対。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別ファイルで、未完了のタスクに依存しない
- **[Story]**: US1 / US2 / US3

---

## Phase 1: Setup

なし (依存の追加・新しい slice はない。plan.md Constitution IV)。

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: プレビューが `altTitle` を返し、下書きが候補 `alternate` を持てるようにする。全ストーリーの前提。

- [X] T001 `shared/lib/parse-link-preview.ts` の `linkPreview` スキーマに `altTitle: z.string().nullable()` を足し、`parseLinkPreview` が返す。値は「`og:title` があり、`<title>` から末尾の `/\s*[-|–—:]\s*<og:site_name>\s*$/` を取り除いて前後の空白を除いたものが、空でなく `og:title` (trim 後) と違うときだけその文字列、それ以外は `null`」(research R1)。`og:site_name` がないときは `<title>` を取り除かずに比べる。site_name は正規表現にエスケープして埋め込む。`parseOEmbed` の返り値の型 (`Pick<…>`) は変えない
- [X] T002 `shared/lib/parse-link-preview.test.ts` に境界を足す: og:title「キーボード」・`<title>`「キーボード Advent Calendar 2026 - Adventar」・site_name「Adventar」で `altTitle` が「キーボード Advent Calendar 2026」/「記事名 - サイト名」の形で `null` / 区切りの前後の空白だけ違うと `null` / `<title>` がサイト名だけで `null` / og:title がないと `null` / site_name がないと `<title>` のまま。既存のテストの期待値に `altTitle` を足す
- [X] T003 `shared/api/link-preview.server.ts` のキャッシュキーを `preview/v4/` → `preview/v5/` にし、コメントの理由を「`altTitle` を持たない旧キャッシュを読まないため」に書き換える。`loadYouTube` は `altTitle: null` を返す (research R2, R3)
- [X] T004 [P] `LinkPreview` の型に `altTitle` が増えて落ちるフィクスチャに `altTitle: null` を足す: `shared/ui/preview-card.stories.tsx`・`shared/ui/digest-post.stories.tsx`・`shared/ui/preview-card.tsx`・`shared/lib/memo-link-preview.test.ts`・`pages/digest-editor/model/board.test.ts` (`just fe-typecheck` で漏れを確かめる)
- [X] T005 `pages/digest-editor/model/board.ts` の `Link` に `alternate?: { title: string; translation: string | null }` を足し、「保存しない」理由の 1 行コメントを付ける。`addDraft` と `fillTitle` は引数で候補 (`Link["alternate"]`) を受け取り、あれば載せる。`asChild` も `alternate` を写す (data-model.md)。`toNewDigest` など保存の写しに `alternate` が入らないことを確かめる (FR-009)

**Checkpoint**: `just fe-typecheck` と `just test` が通る。画面はまだ変わらない。

---

## Phase 3: User Story 1 - もう 1 つのタイトルに切り替える (Priority: P1) 🎯 MVP

**Goal**: 候補を持つ記事の行にボタンを出し、押すとタイトルが縦に回って入れ替わり、その文が保存される。

**Independent Test**: quickstart.md 手での確認 1〜3・6 (Adventar の URL でボタンが出る・押すと入れ替わる・戻る・保存される、「記事名 - サイト名」では出ない)。

### Tests for User Story 1

- [X] T006 [US1] `pages/digest-editor/model/board.test.ts` に `swapTitle` のテストを足す: 1 回で title / `initial.title` / `translated` / `alternate` が data-model.md の swapTitle の表どおりに入れ替わる、2 回で元に戻る

### Implementation for User Story 1

- [X] T007 [US1] `pages/digest-editor/model/board.ts` に `export const swapTitle = (board: Board, id: string): Board` を足す。`alternate` がなければ何もしない。後の値は data-model.md の表のとおり: `title = alternate.translation ?? alternate.title`、`initial.title = alternate.title` (`initial.url` は変えない)、`translated = alternate.translation !== null`、`alternate = { title: 旧 initial.title, translation: 旧 translated ? 旧 title : null }`。`mapLink` を使い、親・子どちらの行にも効かせる
- [X] T008 [US1] `pages/digest-editor/model/add-url.ts` の `Loaded` に `alternate: Link["alternate"]` を足し、`load` で `altTitle` があれば `{ title: altTitle, translation: null }` を返す (YouTube は `draftTitle` の経路で `altTitle: null` なので出ない)。`add` は `addDraft` に候補を渡す
- [X] T009 [US1] `pages/digest-editor/model/article-tools.ts` の WebMCP の追加で、`orExpired` の fallback に `alternate: undefined` を足し、`fillTitle` に候補を渡す。ツールの入出力 (返す行の文) は変えない
- [X] T010 [P] [US1] `shared/ui/icons/refresh-cw.tsx` を新規に作る。animate-ui の `refresh-cw` (2 つの矢印が円を描く形) を `shared/ui/icons/repeat.tsx` と同じ作り (`motion.svg` + `getVariants` + `IconWrapper`) で写し、`default` の動きは 1 回だけ回す (0.3s ease-out、contracts/ui.md)
- [X] T011 [US1] `pages/digest-editor/ui/digest-editor-page.tsx` の行の操作 (`actions`) に `swap: (id) => setBoard(swapTitle(board, id))` を足し、`startTransition` + `addTransitionType("title-switch")` で包む (research R8)。`draft-card.tsx` の `actions` の型にも足す
- [X] T012 [US1] `pages/digest-editor/ui/draft-card.tsx` の行 (親・子とも) で、`link.alternate` があるときだけ、タイトルの列 (`styles.text`) の後ろ・`action` とメニューの前に React Aria Components の `Button` を置く。`aria-label="もう 1 つのタイトルに切り替え"`、アイコンは `refresh-cw` (飾り、読み上げない)、押すたびにアイコンを 1 回回す。保存中など押せないときは `isDisabled`。細い再掲載の行 (保存済み) には出さない (contracts/ui.md)
- [X] T013 [US1] `pages/digest-editor/ui/draft-card.tsx` でタイトルの文字を `<ViewTransition key={title}>` で包み、`title-switch` の型のときだけ動かす (research R8)。ほかの更新 (手直し・並べ替え) では動かさない
- [X] T014 [US1] `pages/digest-editor/ui/draft-card.module.css` に切り替えボタンの見た目を足す: `composes: icon-button from global;`、押せないときは `--color-text-faint` + `cursor: not-allowed`、`[data-pressed]` の小さな拡大 (0.1s)。縦の入れ替えの view transition: 旧は上へ抜け、新は下から入る (0.3s ease-out)、`::view-transition-image-pair()` に `overflow: clip` で面の外にはみ出させない、動いている間はカーソル `not-allowed`・`user-select: none`。`prefers-reduced-motion: reduce` で拡大・回転・view transition を止める。生の値は書かずトークンで指定する
- [X] T015 [US1] research R8 の要確認: 入れ替えで折り返しの行数が変わるときも `image-pair` の `overflow: clip` で文字が面の外に出ないかブラウザで確かめる。出るなら Chrome は `view-transition-group: contain` を足し、ほかは高さの補間だけにする (MDN BCD を `get-compat` で確かめ、版をコメントに添える)

**Checkpoint**: Adventar の URL でボタンが出て、押すと縦に回って入れ替わり、保存されたタイトルが選んだ方になる。

---

## Phase 4: User Story 2 - 訳したタイトルでも待たずに切り替える (Priority: P2)

**Goal**: 候補も追加時に並べて訳し、切り替えで訳がすぐ出る。

**Independent Test**: quickstart.md 手での確認 4 (英語の 2 つのタイトルのページで、押すと待たずに訳が出る)。

### Implementation for User Story 2

- [X] T016 [US2] `pages/digest-editor/model/translate-titles.test.ts` を新規に作る: 候補の翻訳だけが失敗すると、タイトルの訳は残り、候補は `translation: null` になる / 候補がないと翻訳を 1 回だけ呼ぶ。翻訳関数は引数で渡す (外部 I/O の差し替え、quality.md「モックは外部 I/O だけ」)
- [X] T016a [US2] `pages/digest-editor/model/translate-titles.ts` を新規に作り、`translateTitles(title, altTitle, translate)` で、タイトルと候補の翻訳を `Promise.all` で並べて `{ translation, alternate }` を返す (research R11)。どちらの失敗も `rethrowSessionExpired` を通してから握り、セッション切れは再送出する (FR-007)。`add-url.ts` の `load` はこれを呼び、今の翻訳の try/catch (#105 のコメント) をこちらへ移す。訳さない判定 (日本語なら呼ばない、など) は `autoTranslateTitle` に任せ、ここで増やさない

**Checkpoint**: 英語のタイトルで切り替えると訳が出る。候補の訳の失敗では原文の候補が出る。

---

## Phase 5: User Story 3 - 選び終えたら切り替えを片付ける (Priority: P2)

**Goal**: 手でタイトルや URL を直したら候補を捨て、ボタンをフェードで消す。保存の成功では画面を移るので state ごと消える (research R6、追加の実装なし)。

**Independent Test**: quickstart.md 手での確認 5 (編集でタイトルを直して確定するとボタンがフェードで消える)。

### Tests for User Story 3

- [X] T017 [US3] `pages/digest-editor/model/board.test.ts` に足す: `editLink` でタイトルを直すと `alternate` が消える / タイトルも URL も変わらなければ残る / `updateDraft` でタイトルを渡すと消える / `revert` では残る

### Implementation for User Story 3

- [X] T018 [US3] `pages/digest-editor/model/board.ts` の `editLink` で、タイトルか URL (`stripTracking` 後) が変わったら `alternate` を外す。`updateDraft` もタイトルを渡されたら外す。`revert` は変えない (research R5、FR-008)
- [X] T019 [US3] `pages/digest-editor/ui/draft-card.tsx` で、ボタンを出していた行が `alternate` を失ったら、`data-leaving` を付けて 0.2s ease-out でフェードし、`onAnimationEnd` で外す (research R9)。フェード中は押せない。`prefers-reduced-motion: reduce` ではすぐ外す。フェードの CSS を `pages/digest-editor/ui/draft-card.module.css` に足し、reduce で止める指定も同じファイルに書く

**Checkpoint**: 手直しの確定でボタンがフェードで消え、保存の失敗ではボタンが残る (state が変わらないので追加の実装なし)。

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T020 [P] `pages/digest-editor/ui/draft-card.stories.tsx` に候補を持つ行 (`alternate` あり) の story を 1 つ足す
- [X] T021 公開ページ (トップ・タイムライン) の記事行とプレビューカードが変わっていないことを確かめる (FR-012)。`shared/ui/digest-post.tsx`・`preview-card.tsx` に `altTitle` を使う変更が入っていないこと
- [X] T022 `just lint && just test` と `just fe-typecheck` を通す。e2e は回さない (quality.md の完了の判定、quickstart.md)
- [ ] T023 quickstart.md の手での確認 1〜7 を `just be-dev` + `just fe-dev` で行う (7 は OS の「視差効果を減らす」で動かずに差し替わること)

---

## Dependencies & Execution Order

- **Foundational (T001〜T005)**: T001 → T002・T003。T004 は T001 の後、ほかと並べられる。T005 は独立 (board.ts)
- **US1 (T006〜T015)**: Foundational の後。T006 → T007 (TDD)。T008・T009 は T005 の後。T010 はいつでも並べられる。T011 → T012 → T013 → T014 → T015
- **US2 (T016, T016a)**: T008 の後 (同じ `load` を書き換える)。T016 → T016a (TDD)
- **US3 (T017〜T019)**: T005 の後なら US1 と並べられる。T019 は T012 の後 (同じボタン)
- **Polish**: すべての後

### Story 間の依存

- US1 は Foundational だけに依存する (MVP)
- US2 は US1 の `add-url.ts` の変更に乗る
- US3 のモデル (T017・T018) は独立。UI のフェード (T019) は US1 のボタンに乗る

## Parallel Example

```text
# Foundational
T004 (フィクスチャ) と T005 (board.ts の型)

# US1
T010 (icons/refresh-cw.tsx) と T006→T007 (board.ts / board.test.ts)

# US1 と US3 のモデル
T017→T018 (board.ts の editLink / updateDraft) は T011 以降の UI と並べられる
```

## Implementation Strategy

### MVP (US1 だけ)

1. Foundational (T001〜T005)
2. US1 (T006〜T015)
3. Adventar の URL で押して入れ替わり、保存されることを確かめて止める。日本語のサイトではこれだけで価値がある

### 段階的に足す

1. US2: 候補を並べて訳す (テストと切り出しの 2 タスク)
2. US3: 手直しで候補を捨て、ボタンをフェードで消す
3. Polish: story・回帰の確認・完了の判定
