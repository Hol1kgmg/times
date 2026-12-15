---

description: "Task list for /ask のチャットの履歴 (specs/025)"
---

# Tasks: /ask のチャットの履歴をブラウザに残して後から見る (issue #343)

**Input**: Design documents from `specs/025-ask-chat-history/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ask-history-storage.md, quickstart.md

**進め方**: ユーザーの指示で Storybook を先に作る。Phase 1 で全部の見た目の状態を story に並べ (この時点では今の画面のまま描かれる)、Phase 2 以降で story が意図どおりに描かれるまで作る。見た目は Phase 3〜6 の各 Checkpoint で Storybook (`just fe-storybook`) を開いてユーザーに確かめてもらう。

**Tests**: plan.md のテスト表どおり Vitest を 1 ファイルだけ書く (constitution V)。e2e は書かない。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別のファイルで、終わっていないタスクに依存しない
- **[Story]**: spec.md のユーザーストーリー (US1〜US4)

---

## Phase 1: Storybook (見た目の状態を先に並べる)

**Purpose**: 履歴の見た目の状態を story として先に固定し、以降の実装の到達点にする。

- [X] T001 `frontend/src/pages/ask/ui/ask-page.stories.tsx` に、localStorage に履歴と設定を書いてから描き、描き終えたら元に戻す `beforeEach` の部品 `seedHistory(history, { dropOldest })` を足す。書く鍵と値の形は contracts/ask-history-storage.md のとおり (`times.ask.history` は `StoredExchange[]` の JSON、`times.ask.dropOldest` は ON のときだけ `"true"`)。戻すときは story の前にあった値に戻す (なければ鍵を消す)。今の `fakeAi` と組み合わせられるよう、複数の `beforeEach` を配列で渡す形にする。`AskView` に履歴を渡す props は足さない (quality.md: テストのための export をしない)
- [X] T002 T001 と同じファイルに、履歴の見本を作る。既存の `digests` (2026-11-20 の 3 記事) を使い、(a) 推薦 2 件のやりとり、(b) 推薦 0 件 (「近い記事は見つからなかった」) のやりとり、(c) 推薦 2 件のうち 1 件の `entryDate` が読み込んだ範囲にない (例: `2020-01-01`) やりとり、の 3 件を古い順に並べる。`id` は固定の UUID、`askedAt` は固定の ISO 日時、`question` は 1〜500 字、`reason` は 1〜120 字
- [X] T003 T001 と同じファイルに story を足す。`WithHistory` (T002 の 3 件・AI 使える)、`HistoryFull` (T002 の (a) を `id` を変えて 30 件・設定 OFF・AI 使える)、`HistoryFullDropOldest` (同じ 30 件・設定 ON)、`HistoryUnavailableAi` (T002 の 3 件・`fakeAi("unavailable")`)、`StorageBlocked` (`localStorage` の `getItem` / `setItem` / `removeItem` が `SecurityError` の `DOMException` を投げるよう差し替え、描き終えたら戻す)。既存の 5 つの story は残す

**Checkpoint**: `just fe-storybook` で新しい story が開ける (この時点では履歴は出ない)

---

## Phase 2: Foundational (履歴の規則)

**Purpose**: どのストーリーも使う、残す形・上限・突き合わせの規則。UI はこれだけを通して localStorage に触る。

- [X] T004 `frontend/src/pages/ask/model/history.ts` を新しく作り、Zod のスキーマを置く。`storedPick` = `{ articleId: articleId (shared/api のブランド型), entryDate: "YYYY-MM-DD" の文字列, reason: 1〜120 字 }`、`storedExchange` = `{ id: UUID, askedAt: ISO 8601 の日時, question: specs/024 の `question` スキーマ (pages/ask/model/ask.ts、前後の空白を除いて 1〜500 字), picks: storedPick の 0〜5 件 }`。型は `z.infer` で導出する。`HISTORY_MAX = 30`。タイトル・URL・カテゴリは持たない (FR-002)
- [X] T005 T004 と同じファイルに `parseHistory(raw: unknown): StoredExchange[]` を書く。配列でなければ空、要素ごとに `safeParse` して通らない要素だけ捨てる (FR-007)
- [X] T006 T004 と同じファイルに `addExchange(history, exchange, dropOldest): { history, saved }` を書く。30 件未満なら末尾に足して `saved: true`、30 件で `dropOldest` が false なら変えずに `saved: false`、30 件で true なら先頭を落として末尾に足して `saved: true` (data-model.md の表)
- [X] T007 T004 と同じファイルに `resolvePicks(picks, digests)` を書く。`listedArticles(digests)` (shared/lib/find-articles) を `${id}/${entryDate}` の Map にし、`picks` を順に引いて `{ entryDate, article: ArticleHit | undefined, reason }` を返す。件数と順は `picks` のまま (FR-010)
- [X] T008 T004 と同じファイルに localStorage の読み書きを書く。`loadHistory()` は `{ history, dropOldest, persisted }` を返し、`times.ask.history` を `JSON.parse` → `parseHistory` (JSON として読めなければ空)、`times.ask.dropOldest` は `"true"` のときだけ true。`saveHistory(history)` は 0 件なら鍵を消し、それ以外は書き直す。`saveDropOldest(on)` は ON なら `"true"`、OFF なら鍵を消す。どれも `localStorage` が投げたら `persisted: false` / `false` を返して例外を外へ出さない。catch には「保存を止めたブラウザではページの中だけで持つ (specs/025 FR-017)」の 1 行コメントを残す (typescript-app.md の無視してよいエラー)。別タブとの上書きの上限を `ponytail:` コメントで残す (plan.md の残すリスク)
- [X] T009 [P] `frontend/src/pages/ask/model/history.test.ts` を書く (テスト名は仕様の言葉で)。(1) 形の合わない要素だけ捨て、ほかの履歴は残る (2) 30 件で設定が OFF なら新しいやりとりを残さず、既存は 1 件も変わらない (3) 30 件で設定が ON ならいちばん古い 1 件が消えて新しいものが残る (4) 読み込んだ範囲にない掲載は欠けた推薦になり、件数と順は変わらない

**Checkpoint**: `pnpm -C frontend vitest run src/pages/ask/model/history.test.ts` が通る

---

## Phase 3: User Story 1 - 前に聞いた悩みと推薦を、後から見直せる (P1) 🎯 MVP

**Goal**: 答えが出たやりとりが残り、開き直すと同じ並びで戻る。

**Independent Test**: Storybook の `WithHistory` で、3 件のやりとりが古い順に日時付きで並び、新しい順に並び、行を押すと推薦が残した順に出る。`Ready` で送ると答えが足され、story を開き直すと残っている。

- [X] T010 [US1] `frontend/src/pages/ask/ui/ask-page.tsx` の `Exchange` を `StoredExchange & { saved: boolean }` に置き換える。マウント後の effect で `loadHistory()` を呼び、`exchanges` (`saved: true`)・`dropOldest`・`persist` (`"loading" | "storage" | "memory"`) を設定する (SSR では読まない)。履歴を読み込んだときはスレッドを自動で開かない
- [X] T011 [US1] 同じファイルの `send` で、答えが出たら `Recommendation[]` を `picks` (`{ articleId: article.id, entryDate: article.entryDate, reason }`) に写し、`id`・`askedAt` (今の ISO 日時)・`question` と合わせて `addExchange` に渡す。`persist` が `"storage"` なら `saveHistory` し、false が返ったら `persist` を `"memory"` にする。画面の `exchanges` には `saved` を付けて足す。止めた・失敗したやりとりは今の早期 return のまま残さない (FR-004)
- [X] T012 [US1] 同じファイルの `AnswerView` / `Thread` / `ArticleRow` を `resolvePicks(exchange.picks, digests)` の結果で描くようにする。新しい答えも履歴から戻した答えも同じ経路にする。`threadSummary` の件数は `picks.length`
- [X] T013 [US1] 同じファイルの「あなた」の投稿に `askedAt` を `12月10日 14:05` の形 (日本時間、`Intl.DateTimeFormat`、`.t-meta`) で出す。CSS は `frontend/src/pages/ask/ui/ask-page.module.css`

**Checkpoint**: Storybook の `WithHistory` と `Ready` をユーザーに確かめてもらう

---

## Phase 4: User Story 2 - 今は見られない記事は、そうと分かる形で残る (P1)

**Goal**: 範囲にない掲載を、行を消さずに「いまは公開してない記事です」で出す。

**Independent Test**: Storybook の `WithHistory` の 3 件目のスレッドで、1 行だけが押せない「いまは公開してない記事です」になり、件数と順は変わらない。

- [X] T014 [US2] `frontend/src/pages/ask/ui/ask-page.tsx` に、`article` が `undefined` の推薦の行を足す。日付 (`formatEntryDate(entryDate)`) → 無地の印 (favicon と同じ大きさ、`--color-fill-subtle` の地、`--radius-card`) + 「いまは公開してない記事です」(リンクにしない) → 理由。記事カードは出さない
- [X] T015 [P] [US2] `frontend/src/pages/ask/ui/ask-page.module.css` に T014 の行の見た目を足す。文字は `--color-text-faint`、`cursor: not-allowed`。生の値を書かずトークンで指定する

**Checkpoint**: Storybook の `WithHistory` の 3 件目のスレッドをユーザーに確かめてもらう

---

## Phase 5: User Story 3 - 残していることが分かり、自分で消せる (P1)

**Goal**: 帯で残していることと件数を示し、1 件・全部を消せて、上限での扱いを設定で選べる。

**Independent Test**: Storybook の `WithHistory` で帯に「履歴 3/30」が出て、1 件消すと 2/30、全部消すとモーダルで確かめてから 0/30。`HistoryFull` で送ると「履歴がいっぱいなので残してません」が出て 30/30 のまま、`HistoryFullDropOldest` で送るといちばん古い 1 件が消える。

- [X] T016 [US3] `frontend/src/pages/ask/ui/ask-page.tsx` の見出しの下・ログの上に帯を足す。左に「やりとりはこのブラウザだけに残してます」、右に「履歴 n/30」(`HISTORY_MAX`)・React Aria Components の `Checkbox`「上限に達したら古いものから消す」・「全部消す」ボタン (0 件なら押せない)。`persist` が `"loading"` の間は件数と操作を出さないが、帯の高さは普段から取る (押す先を動かさない)
- [X] T017 [US3] 同じファイルで、`Checkbox` の変更で `dropOldest` を変え、`persist` が `"storage"` なら `saveDropOldest` を呼ぶ (false なら `"memory"` にする)
- [X] T018 [US3] 同じファイルで、「全部消す」を押すと `shared/ui/modal` の `ModalDialog` で「履歴を全部消しますか」と確かめ、「消す」で `exchanges` を空にして `saveHistory([])`、開いているスレッドを閉じる。設定は消さない (FR-022)。「やめる」・Esc・外側のクリックで閉じる (ModalDialog の既定)
- [X] T019 [US3] 同じファイルの「あなた」の投稿に、1 件消すアイコンボタン (`aria-label="このやりとりを消す"`、tabler の trash の線のパスを `LineIcon` で、送るボタンと同じく出典を 1 行コメントで残す) を足す。押すと確かめずに消して `saveHistory`、開いているスレッドがそのやりとりなら閉じる
- [X] T020 [US3] 同じファイルで、`saved: false` のやりとりの投稿に「履歴がいっぱいなので残してません」を `.t-meta` で添える
- [X] T021 [P] [US3] `frontend/src/pages/ask/ui/ask-page.module.css` に帯 (`.t-meta` の muted、狭い画面 `--narrow` では 2 行に折り返す)・チェックボックス (`[data-selected]` / `[data-hovered]` / `[data-focus-visible]` に見た目、選択中は `--color-accent`)・全部消すボタン (ボタンの型、押せないときは `--color-surface` の地で影なし、`--color-text-faint`、`not-allowed`)・1 件消すアイコンボタン (`global.css` の `.icon-button` を `composes`) を足す

**Checkpoint**: Storybook の `WithHistory`・`HistoryFull`・`HistoryFullDropOldest` をユーザーに確かめてもらう

---

## Phase 6: User Story 4 - 残せない環境でも使える (P2)

**Goal**: 保存できないときはページの中だけで持ち、そのことだけを伝える。

**Independent Test**: Storybook の `StorageBlocked` で帯が「この環境では履歴を残せないので、ページを離れると消えます」になり、送ると答えはページの中に並ぶ。

- [X] T022 [US4] `frontend/src/pages/ask/ui/ask-page.tsx` の帯の文を、`persist` が `"memory"` のとき「この環境では履歴を残せないので、ページを離れると消えます」にする。ブラウザの設定の手順は書かない (FR-017)。`"memory"` の間は `saveHistory` / `saveDropOldest` を呼ばない

**Checkpoint**: Storybook の `StorageBlocked` と `HistoryUnavailableAi` (AI が使えなくても履歴を見られて消せる、FR-012) をユーザーに確かめてもらう

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T023 [P] `frontend/src/pages/site-info/ui/site-info-pages.tsx` のプライバシーポリシーの「ブラウザに保存するもの」に段落を足す: `/ask` で送った悩みの文・推薦した記事の ID と理由・日時と、上限に達したら古いものから消すかの設定を、このブラウザ (localStorage) に残すこと / 外へは送らないこと / `/ask` から 1 件ずつ・全部消せること / 保存を止めたブラウザではページを開いている間だけ持つこと (FR-019)。文言は話し言葉
- [X] T024 `ask-page.tsx` の `GUIDE` の「ここでの会話はサーバーで保存されず」が履歴と矛盾しないか確かめ、必要なら「サーバーには保存されず」の形に直す (`frontend/src/pages/ask/ui/ask-page.tsx`)
- [X] T025 完了の判定 (quality.md) を回す: `just lint && just test`、`just fe-typecheck`。e2e は回さない (サーバー関数・backend・SQL・Cookie に触れない)
- [ ] T026 quickstart.md の手の確認 1〜7 を、Prompt API が使えるデスクトップの Chrome で行う

---

## Phase 8: Revision 1 (一覧と詳細の 2 画面)

- [X] T027 `ask-home` / `session-list` / `session-detail` / `composer` / `chat` に画面を分け、それぞれに story を置く
- [X] T028 `frontend/src/pages/ask/model/history.ts` に `askSearch` (`session` の search param) を置き、`frontend/src/app/routes/_shell/ask.tsx` の `validateSearch` に渡す
- [X] T029 `frontend/src/pages/ask/ui/ask-page.tsx` の `AskView` を、`session` がなければ一覧 (`AskHome`)、あればやりとりの画面 (`SessionDetail` / `SessionMissing`) にする。送るとその ID の画面へ移り、止めたら一覧へ戻す。使わなくなった `Thread` と `ask-page.module.css` を消す
- [X] T030 `ask-page.stories.tsx` で search param の代わりに story の中で `session` を持ち、`OpenedSession` と `MissingSession` を足す
- [X] T031 やりとりの画面に移ったら悩みの文へ、一覧に戻ったら見ていた行へフォーカスを移す
- [X] T032 やりとりの画面の下端に、押せない `Composer` (「ask AI には返信できません」) と「新しく探す」ボタンを置く。押すと一覧へ戻り、入力欄にフォーカスする

---

## Dependencies & Execution Order

- **Phase 1 (Storybook)**: 依存なし。最初にやる
- **Phase 2 (Foundational)**: Phase 1 の後 (story が書く形を `history.ts` のスキーマと合わせる)。US1〜US4 をすべて止める
- **US1 (Phase 3)**: Phase 2 の後。US2〜US4 の土台 (`exchanges` の形と読み込み)
- **US2 (Phase 4)**: US1 の T012 の後
- **US3 (Phase 5)**: US1 の T010・T011 の後。US2 とは独立
- **US4 (Phase 6)**: US3 の T016 の後 (帯の文を切り替えるため)
- **Polish (Phase 7)**: すべての後

### 同じファイルの並び

`ask-page.tsx` は T010 → T011 → T012 → T013 → T014 → T016 → T017 → T018 → T019 → T020 → T022 → T024 の順に 1 本で進める。`ask-page.module.css` (T015・T021) と `site-info-pages.tsx` (T023)、`history.test.ts` (T009) は並べられる。

### Parallel Example

```text
# Phase 2 で history.ts の関数を書いている間に
T009 history.test.ts を書く

# Phase 4・5 で ask-page.tsx を進めている間に
T015 / T021 ask-page.module.css
T023 site-info-pages.tsx
```

---

## Implementation Strategy

### MVP (US1 だけ)

1. Phase 1: Storybook の状態を並べる
2. Phase 2: 履歴の規則とテスト
3. Phase 3: 残して戻す
4. **止めて確かめる**: Storybook の `WithHistory` と `Ready`

ただし US3 (消す操作と残していることの表示) は共有の PC で悩みの文を読まれないための前提なので、US1 だけでは出さない。US1〜US3 をそろえてから PR にする。

### Incremental Delivery

Storybook → 規則 → US1 → US2 → US3 → US4 → Polish。各 Checkpoint でユーザーに Storybook を見てもらい、見た目の直しはその Phase の中で済ませる。
