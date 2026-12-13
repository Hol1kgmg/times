---

description: "Task list for /ask から離れても ask AI を続けて動かす"
---

# Tasks: /ask から離れても ask AI を続けて動かす

**Input**: Design documents from `specs/026-ask-keep-running/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui.md, quickstart.md

**Tests**: plan.md と research R9 が Vitest 1 件 (`settledNotice`) を求める。e2e は足さない (サーバー関数・backend・SQL・Cookie に触れない)。

**Organization**: ストアへの移し替え (US1) が残りの土台。US2〜US4 は US1 の後なら互いに独立。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 別ファイルで依存がなく、並べて進められる
- パスは `frontend/src/` から

---

## Phase 1: Setup / Phase 2: Foundational

なし。依存も設定も足さない (research R1)。土台のストアは US1 そのものなので Phase 3 に置く。

---

## Phase 3: User Story 1 - 離れても問いが続いて履歴に残る (Priority: P1) 🎯 MVP

**Goal**: `AskChat` の AI の状態・待っている問い・やりとりの並び・`PromptSession` と処理を `pages/ask/model/ask-store.ts` へ移し、画面を外しても問いを止めない。

**Independent Test**: quickstart 1・2・7。`/ask` で送ってすぐ `#timeline` へ移り、戻ると答え (または考えている間の行) が一覧の先頭にある。

### Implementation for User Story 1

- [X] T001 [US1] `frontend/src/pages/ask/model/ask-store.ts` を新しく作り、ストアの値 `{ state: AskState, pending: { id, question } | undefined, exchanges: Exchange[], persist: "loading" | "storage" | "memory", dropOldest: boolean }` (data-model.md の AskStore) と、購読者の `Set`・`subscribe`・今の値を返す `get`・サーバーの描画用の固定値 (`{ state: { kind: "checking" }, pending: undefined, exchanges: [], persist: "loading", dropOldest: false }`) を置く。値を変えるときは毎回新しいオブジェクトにして購読者に知らせる `set(patch)` を 1 つだけ作る。React 向けに `useAskStore()` (`useSyncExternalStore(subscribe, get, getServer)`) を export する。汎用のストアの仕組み (複数のストア・派生) は作らない (plan の Constitution IV)
- [X] T002 [US1] `frontend/src/pages/ask/ui/ask-page.tsx` の `AskChat` にある `useRef` (`latest`・`settings`・`base`・`creating`・`stopping`) を `ask-store.ts` のモジュールの変数に移し、`toMemory`・`commit`・`create`・`prepare`・`run`・`download` も同じモジュールへ移す (`setState` 系はすべて T001 の `set` で書く)。`latest.current` / `settings.current` を読んでいた所はストアの今の値 (`get()`) を読む。`leaving` の `AbortController` はなくし、`create` と `download` は画面を外しても止めない (FR-001、spec の Edge Cases のダウンロード)。既存の理由のコメント (作りかけを待つ・失敗した作りかけを残さない など) は移した先に残す
- [X] T003 [US1] `ask-store.ts` に `send(question, id, digests)`・`stop()`・`remove(id)`・`clear()`・`changeDropOldest(on)` を export する。`send` は `ask-page.tsx` の今の `send` から `onSession` の呼び出しを抜いたもので、止めるのは `stopping` の signal だけ (`leaving` を混ぜない)。答えを履歴に足す規則 (`addExchange`・`storedOf`・`saved`) は今のまま (FR-002、specs/025 FR-001・FR-006・FR-021)。`stop`・`remove` も URL を触らない形にする (URL の更新は画面側に残す)。`storedOf` も `ask-page.tsx` から `ask-store.ts` へ移す
- [X] T004 [US1] `ask-store.ts` に、`/ask` を開いたときと離れたときの処理 `open()` / `close()` を export する (research R4・R5)。`open`: 見ている数を 1 増やす。`persist` が `"loading"` なら `loadHistory()` を 1 回だけ読んで `exchanges`・`persist`・`dropOldest` を入れる (今の `persistOf` と `AskChat` の初期値の作りを移す。2 回目以降は読み直さない)。`state.kind` が `"thinking"` でなければ `promptAvailability()` で使えるかを確かめ直す (今の `useEffect` の `check` を移し、`NotSupportedError` の扱いとコメントも残す)。`close`: 見ている数を 1 減らし、問いを待っていなければ base の `PromptSession` を `destroy` する。`send` が終わった時点 (成功・失敗・止めた) で見ている数が 0 なら base を `destroy` する (data-model.md の状態の移り変わり)
- [X] T005 [US1] `frontend/src/pages/ask/ui/ask-page.tsx` の `AskChat` を `useAskStore()` で読み、T003 の処理を呼ぶ形に書き換える。画面に残すのは `text`・`confirming`・`shown`・`returnTo`・`startNew`・`leftDetail` だけ (research R3)。`useEffect(() => { open(); return close; }, [])` で T004 を呼ぶ。送るときの `onSession(id)`、止めたときの `onSession(undefined, true)`、消したときの `onSession(undefined)` は画面側で、ストアの処理を呼ぶ前後に今と同じ条件で行う。`shownDetail` / `pendingRow` / 「履歴を読む前に出さない」の分岐はストアの値で今のまま呼ぶ。`AskView` の hydration で `key` を変えて作り直す仕組み (`subscribeNever`・`hydratedOnClient`・`notHydratedOnServer`・`stored` の props) と `persistOf` はなくす (research R4)
- [X] T006 [US1] `frontend/src/pages/ask/ui/ask-page.stories.tsx` の各 story が `beforeEach` の `seedHistory` / `fakeAi` どおりに描かれるようにする。ストアがタブに 1 つで履歴を 1 回しか読まないため、story を切り替えたらブラウザを読み直す運用にする (2026-12-12 決定。テストのための export を足さないため)。その理由を stories の `meta` の前に 1 行コメントで残す

**Checkpoint**: 送ってから `#timeline` へ移っても、戻ると答えが一覧にある。

---

## Phase 4: User Story 2 - `/ask` の外からも動いていると分かる (Priority: P1)

**Goal**: 待っている間 (準備中を含む)、サイドバーとモバイルのメニューの `#ask` にスピナーと読み上げの文を出す。

**Independent Test**: quickstart 3・4。

### Implementation for User Story 2

- [X] T007 [US2] `frontend/src/pages/ask/model/ask-store.ts` に `useAskRunning()` (`useAskStore().state.kind === "thinking"`) を足し、`frontend/src/pages/ask/index.ts` から export する (research R2。app からは公開 API だけを読む)
- [X] T008 [US2] `frontend/src/app/layout/sidebar.tsx` の `ChannelLink` で、`channel.to === "/ask"` のときだけ `useAskRunning()` を読む小さな部品 (例: `AskRunning`) を描き、待っている間はラベルの後ろに `<span aria-hidden="true" className={styles.spinner} />` と `<span className="sr-only">ask AI が動いてます</span>` をリンクの中に入れる (FR-006・FR-008、contracts/ui.md)。hooks を条件で呼ばないよう、判定は部品を描くかどうかで行う。モバイルのメニューは同じ `ChannelNav` なので、閉じたバー (`mobile-header`) は触らない (FR-007)
- [X] T009 [P] [US2] `frontend/src/app/layout/sidebar.module.css` に `.spinner { composes: spinner from global; margin-left: auto; align-self: center; }` を足し、行の右端に置く。スピナー (`--space-2`) は行の文字の高さより小さいので、出し入れで行の高さと文字の位置を変えない (contracts/ui.md)。止める指定は global の `.spinner` の `prefers-reduced-motion` で済むので足さない

**Checkpoint**: どの画面でも、待っている間だけ `#ask` にスピナーが出る。

---

## Phase 5: User Story 3 - 離れている間に答えが出たら知らせる (Priority: P2)

**Goal**: `/ask` を見ていない間に答え・失敗が出たらトーストで知らせる。

**Independent Test**: quickstart 5。

### Tests for User Story 3

- [X] T010 [P] [US3] `frontend/src/pages/ask/model/ask-store.test.ts` を新しく作り、`settledNotice` を確かめる (FR-010〜FR-012)。`it("tells the answer arrived only while away from /ask")`: 見ていない × 答え → 成功「答えが出ました。#ask で見られます」、見ている × 答え → なし。`it("tells the failure only while away from /ask and never on stop")`: 見ていない × 失敗 → 失敗「うまく答えられませんでした。#ask からもう一度試せます」、見ていない × 止めた → なし。T011 の前に書いて落ちることを確かめる

### Implementation for User Story 3

- [X] T011 [US3] `frontend/src/pages/ask/model/ask-store.ts` に純粋な関数 `settledNotice(result: "answered" | "failed" | "stopped", viewing: boolean): { kind: "success" | "error"; text: string } | undefined` を export し (文は contracts/ui.md のトーストの表のまま)、`send` が終わった時点で、見ている数が 0 かを渡して返った文を `#/shared/ui/toast` の `toast.success` / `toast.error` に渡す (research R6)。止めたかは `stopping` の signal で判定する

**Checkpoint**: `#timeline` にいる間に答えが出るとトーストが出て、`/ask` では出ない。

---

## Phase 6: User Story 4 - リロードや閉じる前に確かめる (Priority: P2)

**Goal**: 待っている間だけ `beforeunload` で確認を出す。

**Independent Test**: quickstart 6。

### Implementation for User Story 4

- [X] T012 [US4] `frontend/src/pages/ask/model/ask-store.ts` で、`send` が `thinking` に入ったら `window.addEventListener("beforeunload", confirmLeave)` を付け、答え・失敗・止めたで終わったら外す (FR-013・FR-014、research R7)。`confirmLeave` は `event.preventDefault()` だけを呼ぶ (research R7)。常に付けて中で判定する形にはしない (bfcache に入らなくなる)。送り直し (`onRetry`) で二重に付けないよう、付けるのは 1 か所にする

**Checkpoint**: 待っている間のリロードだけ確認が出る。

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T013 `just lint && just test` と `just fe-typecheck` を通す (quality.md の完了の判定。e2e は回さない)
- [X] T014 quickstart.md の 1〜7 を Prompt API が使える Chrome で確かめ、確かめられなかった項目はそう報告する

---

## Dependencies & Execution Order

- **US1 (T001〜T006)**: 最初に行う。T001 → T002 → T003 → T004 → T005 → T006 の順 (すべて同じ 2 ファイルを触る)
- **US2 (T007〜T009)**: US1 の後。T007 → T008。T009 は T008 と並べてよい
- **US3 (T010〜T011)**: US1 の後。T010 は US1 の後ならいつでも書ける
- **US4 (T012)**: US1 の後。US3 と同じ `send` の終わりを触るので、US3 と並べるときは同じ箇所の衝突に気を付ける
- **Polish (T013〜T014)**: すべての後

### Parallel Opportunities

```text
US1 の後:
  T007 → T008 (sidebar.tsx)   |  T009 (sidebar.module.css)  |  T010 (ask-store.test.ts)
```

## Implementation Strategy

1. **MVP**: US1 (T001〜T006) で「離れても問いが消えない」を出す。ここで quickstart 1・2・7 を確かめる
2. US2 で動いていることを見せる (US1 だけだと、離れている間に動いているかが分からない)
3. US3・US4 を足し、Polish で完了の判定を通す
