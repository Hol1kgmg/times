---

description: "Task list for 028-top-activity-log"
---

# Tasks: トップの公開 Digest 活動ログ

**Input**: Design documents from `/specs/028-top-activity-log/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui.md, quickstart.md

**Tests**: spec の Assumptions と plan の「テスト」節で求められているので含める (Vitest `activity-cells.test.ts`・e2e 1 本)。quality.md の「1 ロジック 1 テスト」に従い、正常 1 件と境界 1 件で足りるならそれ以上書かない。

**Organization**: plan の「進め方」に従い、Storybook のデザインデモ → ユーザーのレビュー (ゲート) → ユーザーストーリーごとの配線の順に並べる。backend・DB・OpenAPI は変えない (frontend のみ)。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別ファイルで、未完了のタスクに依存しない
- パスは特記がなければ `frontend/` 起点

---

## Phase 1: Setup

なし (新しい依存なし。react-aria-components の `GridList`・temporal-polyfill・Zod は導入済み)。

---

## Phase 2: Foundational (全フェーズの前提)

**Purpose**: デモと配線の両方が使う土台

- [X] T001 [P] ~~`digestDestination` を `src/shared/lib/` へ移す~~ → 2026-12-18 のレビューで押す操作をなくしたので、元の `src/pages/digest-share/model/destination.ts` に戻した (差分なし)
- [X] T002 [P] `src/app/styles/global.css` に `--color-activity-0`〜`--color-activity-4` を足す: 0 は `var(--color-fill-faint)`、1〜4 は `color-mix(in srgb, var(--color-brand) 25% / 50% / 75% / 100%, var(--color-bg))`。ライトの `:root` に置けば、ダークは `--color-bg` / `--color-fill-faint` の差し替えに追従するので重複定義しない (research R7、FR-005)。使う前に MDN MCP で `color-mix()` の互換性を確かめる (official-docs.md)

**Checkpoint**: `just fe-typecheck` が通り、トップの表示は変わらない

---

## Phase 3: デザインデモ (Storybook) → レビュー 🎨 ゲート

**Goal**: トップにつなぐ前に、活動ログの見た目を Storybook で見せてユーザーの承認を得る。ここで作るモデルと部品はそのまま実装で使い、使い捨てのコードは書かない

**Independent Test**: `just fe-storybook` で各 story を開き、レビュー観点 (T007) を満たしている

- [X] T003 [P] `src/pages/home/model/activity-cells.test.ts` を作り、仕様の言葉で次を書く (T004 の前に落ちることを確かめる):
  - 今日が水曜のとき、右端の列は日〜水の 4 マスで終わり、今日より後の日は作らない (FR-002)
  - 週数 N のとき、最初のマスは「今日の週の日曜 − (N − 1) × 7 日」(FR-002, FR-010)
  - 表示範囲より古い索引の日は含めない (US1-3)
  - 記事数から段へ: 0 件は 0、最小の 1 件 (max が大きくても) は 1、最大は 4 (FR-004: `count = 0` なら 0、それ以外は `ceil(count / max × 4)`、1 件以上は必ず 1 以上)
  - Digest のない日は `unavailable: "empty"` で `to` なし / `date < since` の日は記事数どおりの `level` のまま `unavailable: "outOfRange"` で `to` なし / 最新の公開日は `to: "/"` / 範囲内の過去の日は `to: "/timeline?date=…"` (FR-006, FR-007)
  - 合計は `count > 0` の日数と `count` の和 (FR-009)
  - マスの文は「12月17日(木) 12 件」、押せないときは「、公開範囲の外」「、Digest なし」が付く (FR-007, US3-1。下の欄と読み上げで同じ文を使う)
- [X] T004 `src/pages/home/model/activity-cells.ts` を新規作成し T003 を通す: `activityCells(index: DigestIndex, today: string, weeks: number)` が `{ cells: ActivityCell[]; total: { days: number; articles: number } }` を返す純粋関数。`ActivityCell` は data-model.md どおり `{ date: YYYY-MM-DD; count: number (0 以上); level: 0|1|2|3|4; to?: string; unavailable?: "outOfRange" | "empty" }`。並びは列 = 週 (古い順)、列の中は日曜 → 土曜。日付計算は `Temporal.PlainDate` (`temporal-polyfill/implementation`、`src/shared/lib/month-days.ts` と同じ入口)。`count = 0` を `empty`、`index.since === undefined || date < since` を `outOfRange` に先に振り分け、残りを `digestDestination(date, index.digests.map((d) => d.entryDate), index.since)` (`#/shared/lib/digest-destination`) に通して `to` を埋める (research R4)。文は `cellLabel(cell)` で、日付は `formatEntryDate` (`src/shared/lib/entry-date.ts`) (depends on T001, T003)
- [X] T005 `src/pages/home/ui/activity-log.tsx` と `activity-log.module.css` を新規作成 (見た目とホバーまで。押した先と Tab の止まる先は US2・US3 で足す):
  - props は `index: DigestIndex`。`index.digests` が空なら `null` を返す (FR-012)
  - マウント後に今日を `Temporal.Now.plainDateISO("Asia/Tokyo")` で決め、面の幅から週数 (最大 53、マスの大きさは固定) を `ResizeObserver` で決める。SSR とマウント前は同じ高さの空の枠だけ出す (research R2、押す対象を動かさない)
  - マス目は react-aria-components の `GridList` (`layout="grid"`・`orientation="horizontal"`・`aria-label="Contributions Calendar"`) + `GridListItem` (`aria-label` は `cellLabel`)。CSS は `display: grid; grid-template-rows: repeat(7, …); grid-auto-flow: column`。マスの地は `--color-activity-{level}` (research R1, R7)。押せないマスは `disabledKeys` に入れず (矢印キーで飛ばされるため)、`data-unavailable` を付けてカーソルを `not-allowed` にする (FR-007)
  - 見出しは「Contributions Calendar」(`.t-label`)。列の上に月の区切り、行の横に月・水・金を `.t-meta` で出す (FR-011)
  - マス目の下に固定の高さの 1 行の欄 (`.t-meta`、`aria-live` なし: マスの `aria-label` で読み上げ済みのため)。ホバー中 (`GridListItem` の `onHoverStart` / `onHoverEnd`) またはキーボードのフォーカス中のマスがあればその `cellLabel`、なければ合計「この 1 年で 42 日・318 件」(research R6、FR-009)。ホバーできない環境では合計だけ (`@media (--hover)`、`any-hover` は使わない)
  - 面は通常面 (`--color-bg` の地、上下を `--color-border` の 1px 線)、余白は `--space-*` のトークンだけ、生の値を書かない
  - 索引を全件クライアントへ渡す簡略化に `ponytail:` コメントを 1 行残す (件数が増えたらサーバーで 1 年分に絞る、plan の constitution IV)。ほかのコメントは why だけ、1 行 (code-comment.md)
  (depends on T002, T004)
- [X] T006 `src/pages/home/ui/activity-log.stories.tsx` を新規作成 (`about.stories.tsx` と同じく `withRouter` の decorator)。索引は story の中で今日 (JST) から相対に作る (部品が今日をブラウザで決めるため、固定の日付だと範囲から外れる)。story は次の 4 つ:
  - `Default`: 直近 1 か月ほど毎日に近く公開、`since` は最新の 31 日前、それより前にもまばらに公開 (範囲外のマスの見え方)
  - `Sparse`: 公開が数日だけで、最新が 2 週間前 (途切れた期間の見え方、US1-2)
  - `Skewed`: 1 日だけ記事数が極端に多い (段の分かれ方、spec Edge Cases)
  - `Narrow`: `parameters.viewport` で 767px 以下 (古い週が減り右端が今日のまま、FR-010)
  (depends on T005)
- [X] T007 **レビューのゲート** (2026-12-18 承認。反映: 曜日の目盛りを削除、薄い段をくすまない橙に、ホバーはマスの真上・左右中央のパネル、押す操作をなくし公開範囲を枠で囲む、凡例「公開範囲 / Less〜More」): `just fe-storybook` を起動してユーザーに見てもらい、承認を得るまで Phase 4 以降に進まない。観点: 濃淡の 5 段がライト・ダークで見分けられる / 押せないマス (範囲外・空) の形 / 見出し・目盛り・欄の文言 / 狭い幅で古い週から減る / ホバーで欄が変わり高さが動かない。指摘は T002・T004〜T006 に反映し、決めた見た目は T019 の UI ルール追記に回す (depends on T006)

**Checkpoint**: ユーザーがデザインを承認した

---

## Phase 4: User Story 1 - 更新が続いていることを一目で知る (P1) 🎯 MVP

**Goal**: 承認された活動ログを、トップのヒーローの下に実データで出す

**Independent Test**: 公開 Digest を数日分用意してトップを開き、右端が今日で、Digest のある日だけ記事数に応じた濃さになっている

- [X] T008 [P] [US1] `src/shared/api/get-digest-index.ts` を新規作成: `createServerFn({ method: "GET" })` の `getDigestIndex` が `loadDigestIndex()` (`./digest-index`) を呼び、例外は捕まえて `null` を返す (返り値 `DigestIndex | null`、`digestIndex` で parse 済み)。捕まえる箇所に「任意の表示の取得失敗でトップごと落とさないため」の 1 行コメントを残す (typescript-app.md「無視してよいエラー」、FR-012)。`src/shared/api/index.ts` に `export { getDigestIndex } from "./get-digest-index";` を足す
- [X] T009 [P] [US1] `.storybook/mocks/shared-api.ts` に `export const getDigestIndex = fn().mockResolvedValue(null);` を足す
- [X] T010 [US1] `src/app/routes/index.tsx` の loader を `async () => { const [digest, index] = await Promise.all([getLatestDigest(), getDigestIndex()]); return { digest, index }; }` に変え、`src/pages/home/ui/home-page.tsx` の `route.useLoaderData()` を `const { digest, index } = route.useLoaderData();` に合わせる (contracts/ui.md。`getRouteApi("/")` を読むのは home-page.tsx だけ。並べて読むのは SC-005 のため) (depends on T008)
- [X] T011 [US1] `src/pages/home/ui/home-page.tsx` のヒーローと `<About />` の間に `{index && <ActivityLog index={index} />}` を置く (FR-001、index が `null` なら出さない FR-012) (depends on T007, T010)

**Checkpoint**: トップでマス目が出て、右端が今日、濃さが記事数どおり

---

## Phase 5: User Story 2 - 未ログインで読める範囲を知る (P1)

**Goal**: 公開範囲を枠で囲み、マスは押せない (2026-12-18 のレビューで旧「マスから過去の日へ入る」を置き換えた)

**Independent Test**: `since` から今日のマスだけが枠で囲まれ、押しても移動しない

- [X] T012 [US2] `activity-cells.ts` の `to` / `unavailable` を `inRange` (`since` から最新の公開日まで) に置き換え、`activity-log.tsx` に範囲の枠 (始まりの週の残り・間の週・終わりの週の頭) と凡例を足す。`global.css` に `--color-activity-range` (デモの段階で済み)
- [X] T013 [P] [US2] `e2e/top-activity-log.spec.ts` を新規作成 (research R5): 1300 年代の日付で記事 1 件の Digest を公開 → `page.clock.setFixedTime` で今日をその日に → `/` を開き、そのマス (`[data-key="…"]`) の読み上げに「1 件」が入っている
- [X] T014 [US2] quality.md の手順で `just be-dev-e2e` を起動して `just fe-test-e2e top-activity-log` を回し、結果に関わらず `docker compose stop api-e2e` で止める (depends on T011, T013)

- [X] T012b [US2] 管理者 (`viewer.admin`) には公開範囲の枠・凡例・読み上げを出さない (`showRange`、2026-12-18 の追加の要望)

**Checkpoint**: 範囲が枠で分かり、マスは押せない

---

## Phase 6: User Story 3 - 日ごとの日付と記事数を知る (P2)

**Goal**: キーボードで活動ログに入ると今日のマスに止まり、矢印キーで動く (日付と件数の欄は Phase 3 で作り済み)

**Independent Test**: Tab で今日のマスに止まり、矢印キーで上下 (曜日)・左右 (週) に動いて、欄と読み上げが変わる

- [X] T015 [US3] `src/pages/home/ui/activity-log.tsx` で Tab の止まる先を今日のマス (`cells` の末尾。右端は常に今日なので必ずある) にする。`autoFocus` ではなく、`GridList` の既定のフォーカスキーを合わせる (contracts/ui.md、FR-008)。フォーカスの枠は `[data-focus-visible]` のときだけ (global.css で一括済み) (depends on T011)

**Checkpoint**: 全ストーリーが動く

---

## Phase 7: Polish & Cross-Cutting

- [X] T016 [P] `packages/project/.apm/instructions/frontend-ui-design.instructions.md` のトップページの節に、T007 で承認された活動ログの決まりを足す: 置き場所 (ヒーローと「ゆるい説明」の間)・色 (`--color-activity-0〜4`、オレンジの濃淡だけ)・押さない・公開範囲の枠・ホバーのパネル (マスの真上・左右中央、日付と件数だけ)・下の欄 (合計と凡例)・狭い画面ではマスを保って古い週から減らす。トークン対応表に `--color-activity-*` を足す。`.agents/rules/` は apm が配置するので直接編集しない
- [ ] T017 quickstart.md の「手で」1〜8 を確かめる (2026-12-18: 1〜7 は確認済み。8 のダークモードと 5 の VoiceOver は未確認) (Tab と矢印キー・VoiceOver・767px 以下・ダークモード)
- [X] T018 完了判定 (quality.md): `just lint && just test` と `just fe-typecheck`。e2e は最終の差分で `just fe-test-e2e top-activity-log` を回す。トップの固定の文字を足したので `just fe-font-subset` でサブセットを作り直す

---

## Dependencies & Execution Order

- **Foundational (Phase 2)**: T001・T002 は並行可
- **デザインデモ (Phase 3)**: Phase 2 の後。T003 → T004 → T005 → T006 → T007 (ゲート)。**T007 の承認までトップへの配線 (T010・T011) に入らない**
- **US1 (Phase 4)**: T008・T009 はデモと並行して書いてよい (トップの見た目を変えない)。T010 は T008 の後、T011 は T007 の承認と T010 の後
- **US2 (Phase 5)**: T012 はデモで済み。T013 は US1 と並行可、T014 は T011 と T013 の後
- **US3 (Phase 6)**: US1 の T011 の後
- **Polish (Phase 7)**: 全ストーリーの後

## Parallel Example

```bash
# Phase 2
Task: "T002 global.css に --color-activity-0〜4 を足す"

# デモのレビュー待ちの間
Task: "T008 getDigestIndex を shared/api に足す"
Task: "T009 Storybook の mock に getDigestIndex を足す"
```

## Implementation Strategy

1. Phase 2 → Phase 3 でデモを作り、**T007 でユーザーの承認を得て止まる**
2. 承認後、US1 でトップにつなぐ (MVP)
3. US2 の e2e でつながりを確かめる (US1 と合わせて 1 つの PR にする)
4. US3 で Tab の止まる先を仕上げる
5. Polish で UI ルールの追記と完了判定
