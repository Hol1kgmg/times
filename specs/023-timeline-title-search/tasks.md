# タスク: タイムラインの読み込み済みの記事をタイトルで探す (issue #313)

**入力**: `specs/023-timeline-title-search/` の spec.md・plan.md・quickstart.md (research・data-model・contracts は作らない)

**テスト**: plan.md の「テスト」に従い、Vitest を `timeline.test.ts` と `timeline-search.test.tsx` に書く。e2e は足さない (UI だけの変更)。

パスは `frontend/src/` からの相対。

## Phase 1: 基盤 (検索モーダルの共通化)

- [x] T001 `shared/ui/search-modal.tsx` に `SearchModal` を置く。`pages/digest-editor/ui/repost-picker.tsx` の `ModalDialog` から結果の件数表示 (`<output>`) までをそのまま移す (sr-only の見出し、閉じるボタン、入力欄、件数)。候補の一覧は `children` に `close` を渡して呼び出し側が描く。`onSubmit` と `searching` を渡すと今と同じく検索ボタン・`required`・`pattern`・`maxLength` を付け、`onInput` だけを渡すと検索ボタンと入力の検証を付けず打つたびに `onInput` を呼ぶ (FR-002・FR-005)
- [x] T002 `pages/digest-editor/ui/repost-picker.module.css` から共通部分 (`modal`・`body`・`form`・`input`・`button`・`back`・`message`・`list`・`item`・`titleLine`・`title`・`meta`・`ellipsis`・`metaRest`・`srOnly`) を `shared/ui/search-modal.module.css` に移す。`blocked` は `.item[data-blocked]` にして共通側に置く。`parent`・`parentFavicon`・`dot` は `repost-picker.module.css` に残す
- [x] T003 `pages/digest-editor/ui/repost-picker.tsx` を `SearchModal` (送信式) を使うように書き換える。行は `shared/ui/search-modal.module.css` のクラスを読み込んで描き、選べない行は `data-blocked` を付ける。文言・並び・判定は変えない (FR-010)

**チェックポイント**: `just fe-typecheck` が通り、Storybook の `pages/digest-editor/ui/repost-picker.stories.tsx` の見た目が変わらない

## Phase 2: US1 タイトルの一部から記事を探して、その場所へ移動する (P1) 🎯 MVP

**目標**: 読み込み済みの記事を、タイトルの一部を打って候補を 1 回選ぶだけでその場所へ移動できる (SC-001)

**独立したテスト**: 最初に表示された Digest の記事を大文字・小文字を変えたタイトルの一部で探して選ぶと、記事が画面の中ほどに見えてフォーカスが移る (quickstart 2・4)

- [x] T004 [US1] `pages/digest-timeline/model/timeline.ts` に `TitleHit = { entryDate, url, title, category }` と `findByTitle(digests: Digest[], q: string): TitleHit[]` を足す。`q.trim()` が空なら `[]`、親と子の両方を見て `concealed` の親は飛ばし (子は見る)、`title.toLowerCase().includes(q.trim().toLowerCase())` で当て、`digests` は古い順なので新しい日付の順に返す (FR-003・FR-004・FR-007)。ponytail のコメントは付けない
- [x] T005 [US1] `pages/digest-timeline/model/timeline.test.ts` に `findByTitle` の Vitest を足す: 大文字と小文字の違いを無視して部分一致で当たる / 子の記事も当たり非公開の親は当たらない / 空白だけの語では何も返さない / 新しい日付の順に返る
- [x] T006 [P] [US1] `shared/ui/icons/search.ts` に tabler の search アイコンを足す (形は `shared/ui/icons/calendar.ts` にそろえ、`LineIcon` で描ける形にする)
- [x] T007 [US1] `pages/digest-timeline/ui/timeline-search.tsx` に `TimelineSearch({ digests, onPick })` を置く。`SearchModal` を `onInput` で開き、`findByTitle` の結果を `ListBox` に並べる。行はタイトル (favicon 付き)・URL・`カテゴリ · 日付`。件数は `shared/lib/result-text.ts` の `resultText` で出す。サーバー関数は受け取らない (FR-006)。選ぶと `onPick(hit)` を呼んで `close()` する
- [x] T008 [US1] `pages/digest-timeline/ui/timeline-page.tsx` の `TimelineView` の `.page` の先頭に開くボタンを置き、`TimelineSearch` に `timeline.digests` だけを渡す (`fetchPage` は渡さない)。開くボタンは高さを取らない `position: sticky` の箱に入れ、`top: calc(var(--header-offset) + var(--space-2))` で右端に止め、止まったピルと同じ透かして浮かせる面に `LineIcon` の search を載せる (FR-001)。CSS は `pages/digest-timeline/ui/timeline-page.module.css`
- [x] T009 [US1] `pages/digest-timeline/ui/timeline-page.tsx` で、`onPick` の候補を state に置き、モーダルが外れたあとの `useEffect` で `#date-<entryDate>` の中の `a[href="<url>"]` (`CSS.escape`) を探し、`focus({ preventScroll: true })` と `scrollIntoView({ block: "center" })` を呼んで state を空に戻す (FR-008)。候補を選ばずに閉じたときは何もしない (FR-009)。実装は useEffect ではなく、`onClose` で `flushSync` してから移す形にした (lint の set-state-in-effect を避けるため)
- [x] T010 [US1] ブラウザで、候補を Enter とクリックのそれぞれで選び、記事が中ほどに見えてフォーカスがリンクにあり、開くボタンの位置へ引き戻されないことを確かめる (quickstart 4)。引き戻されるなら T009 の移す時機を直す

**チェックポイント**: US1 の受け入れシナリオ 1〜4 が画面で通る

## Phase 3: US2 上下に読み足した記事も探せる (P1)

**目標**: 上下の端で読み足した Digest の記事も、次に打った語から候補に入る

**独立したテスト**: Vitest で `prependOlder`・`appendNewer` で足した Digest の記事が `findByTitle` で当たる

- [x] T011 [US2] `pages/digest-timeline/model/timeline.test.ts` に「`prependOlder`・`appendNewer` で足した Digest の記事も当たり、足していない Digest の記事は当たらない」を足す (実装は T004・T008 で足りる)

**チェックポイント**: quickstart 5 が画面で通る

## Phase 4: US3 空の入力・当たりなし・閉じる操作で迷わない (P2)

**目標**: 空・0 件の状態が分かり、選ばずに閉じてもタイムラインが変わらない (SC-003)

**独立したテスト**: `timeline-search.test.tsx` の Vitest と quickstart 6

- [x] T012 [US3] `pages/digest-timeline/ui/timeline-search.test.tsx` に testing-library の Vitest を足す: 開いた直後と入力を空にしたときは件数も候補も出ない / 当たらない語では「見つからなかったです」と出る / 閉じるボタンでモーダルが消える / 候補を選ぶと `onPick` が呼ばれる。jsdom にない `getAnimations` はテストの中で空の配列を返すようにする

**チェックポイント**: US3 の受け入れシナリオ 1〜3 が画面で通る

## Phase 5: 仕上げ

- [x] T013 [P] `packages/project/.apm/instructions/frontend-ui-design.instructions.md` の「透かして浮かせる面」の使いどころにタイムラインの検索ボタンを足し、タイムラインの節に検索ボタンを日付のピルと同じ高さで右端に止めることを足して `just apm` する
- [x] T014 `just fe-test && just fe-typecheck && just fe-lint`
- [x] T015 quality.md の手順で backend を e2e 用に切り替え、`just fe-test-e2e digest-repost` を回す (FR-010・SC-004。終わったら `docker compose stop api` と開発用の起動し直し)
- [ ] T016 quickstart.md のブラウザの手順 1〜7 を通す (SC-002 のネットワーク、狭い画面の配置を含む)

## 依存と順序

- T001 → T002 → T003 (外枠を移してから再掲載を載せ替える)
- T001 + T002 → T007 (共通のモーダルとクラスを使う)
- T004 → T005、T004 → T007 → T008 → T009 → T010
- T006 → T008
- T011 は T004 の後ならいつでも。T012 は T007 の後
- T013〜T016 は全部の後

## 並行できるもの

- T004/T005 (model) と T001〜T003 (外枠) は別ファイルなので並行できる
- T006 (アイコン) と T013 (UI ルール) はほかと別ファイルなのでいつでも
- T005 と T011 は同じファイルなので並行しない

## 実装の進め方

1. Phase 1 で外枠を共通化し、再掲載の検索が今のまま動くことを確かめる
2. US1 (T004〜T010) で MVP。この時点で探す → 選ぶ → 移動がつながり、読み足しの分も実装上は対象に入る
3. US2 (T011)・US3 (T012) はテストで押さえるだけ
4. T014〜T016 で完了を判定する
