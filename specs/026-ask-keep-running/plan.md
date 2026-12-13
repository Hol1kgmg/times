# Implementation Plan: /ask から離れても ask AI を続けて動かす

**Branch**: `026-ask-keep-running` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/026-ask-keep-running/spec.md`

## Summary

`AskChat` (`pages/ask/ui/ask-page.tsx`) が持っている ask AI の状態・待っている問い・やりとりの並び・`PromptSession` と、それを動かす処理 (`send` / `stop` / `download` など) を、モジュールのストア `pages/ask/model/ask-store.ts` へ移す。画面を外しても処理を止めず、答えが出たら specs/025 の規則で履歴に残す。

サイドバー (`app/layout/sidebar.tsx` の `ChannelLink`) は `pages/ask` が公開する `useAskRunning` を読み、待っている間は `#ask` にスピナーを出す。モバイルのメニューは同じ `ChannelNav` なので、そのまま出る。`/ask` を見ていない間に終わったらトーストを出し、待っている間だけ `beforeunload` で確認を出す。依存は足さない (jotai は見送り、research R1)。backend・OpenAPI・DB・サーバー関数は変えない。

## Technical Context

**Language/Version**: TypeScript 6 (strict)、React 19

**Primary Dependencies**: TanStack Start + Router、React Aria Components (既存のトースト)。依存の追加なし

**Storage**: specs/025 の localStorage のまま。ストアはタブのメモリだけ

**Testing**: Vitest (`settledNotice` の 1 件)。e2e は足さない (quality.md)

**Target Platform**: Cloudflare Workers の SSR + ブラウザ。ストアが動くのはブラウザだけで、サーバーの描画では「読む前・動いていない」を返す

**Project Type**: web (frontend だけの変更)

**Performance Goals**: 計測しない (状態の受け渡しだけで、AI の処理の量は変わらない)

**Constraints**: 同時に待つ問いは 1 つ。見ていない間は `PromptSession` を持ち続けない (research R5)。`beforeunload` は待っている間だけ付ける (research R7)

**Scale/Scope**: 変わるのは `pages/ask` と `app/layout/sidebar` だけ

## Constitution Check

*GATE: Phase 0 の前と Phase 1 の後に確認。*

| 原則 | 判定 | 根拠 |
|---|---|---|
| I. 仕様駆動 | ✅ | specify → plan。実装は tasks と承認の後 |
| II. 契約ファースト | ✅ (該当なし) | backend の API・SQL を変えない |
| III. サーバー関数経由 | ✅ | 新しい通信を足さない |
| IV. 最小実装 | ✅ | 依存を足さない (jotai は見送り)。新しいファイルはストアとテストだけ。ストアの汎用の仕組み (複数のストア・派生) は作らない |
| V. テストとスキーマ | ✅ | トーストの出し分け (FR-010〜FR-012) を `settledNotice` の Vitest で押さえる。履歴の規則は specs/025 のテストのまま |
| UI トークン・FSD | ✅ | ストアは `pages/ask` に置き、app からは公開 API (`index.ts`) だけを読む。印は共通の `spinner`、知らせは共通のトースト |

Phase 1 後の再確認: 変化なし。

## Project Structure

### Documentation (this feature)

```text
specs/026-ask-keep-running/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── ui.md
└── tasks.md             # /speckit-tasks で作る
```

### Source Code

```text
frontend/src/
├── pages/ask/
│   ├── index.ts                         # useAskRunning を足す
│   ├── model/ask-store.ts (新規)        # ストア・send / stop / remove / clear / setDropOldest / download・beforeunload・トースト
│   ├── model/ask-store.test.ts (新規)   # settledNotice
│   └── ui/ask-page.tsx                  # 状態と処理をストアへ移し、画面の一時的な状態だけ残す
└── app/layout/
    ├── sidebar.tsx                      # #ask にスピナーと読み上げの文
    └── sidebar.module.css
```

**Structure Decision**: ストアは `/ask` の model に依存するので `pages/ask` に置く。FSD では app が pages の公開 API を読んでよい (research R2)。

## 設計の要点

### ストア ([data-model.md](data-model.md))

- 値は `{ state, pending, exchanges, persist, dropOldest }` の 1 つで、変えるたびに新しいオブジェクトにして購読者に知らせる。`useAskStore()` は `useSyncExternalStore(subscribe, get, getServer)` で読む。`getServer` は `{ state: checking, persist: "loading", ... }` の固定値。
- 今の `AskChat` の `useRef` (`latest`・`settings`・`base`・`creating`・`stopping`) は、ストアのモジュールの変数になる。`latest.current` で最新の並びを読んでいた所は、ストアの今の値を読むだけで済む。
- `leaving` (画面を外したら止める `AbortController`) はなくす。止めるのは `stop` だけ (FR-001)。

### 開いたとき・離れたとき (`AskPage` の effect)

- 開いたとき: 見ている数を 1 増やす。履歴をまだ読んでいなければ読む (research R4)。問いを待っていなければ、使えるかを確かめ直す (research R5)。
- 離れたとき: 見ている数を 1 減らす。問いを待っていなければ base の `PromptSession` を片付ける。

### 終わったとき (`send` の最後)

- 成功・失敗・止めたのどれかで `beforeunload` を外す。
- `settledNotice(result, viewing)` が返す文があれば、`toast.success` / `toast.error` に渡す (research R6、[contracts/ui.md](contracts/ui.md))。
- 見ていなければ base の `PromptSession` を片付ける。

### サイドバー

- `ChannelLink` で `channel.to === "/ask"` のときだけ `useAskRunning()` を読み、待っている間はスピナー (`aria-hidden`) と `sr-only` の「ask AI が動いてます」を足す。印の場所は行の右端で、普段から高さを取らない (行の高さは文字で決まる)。

### やりとりの画面のつなぎ

- `shownDetail` / `pendingRow` / `detailStatus` は今のままストアの値で呼ぶ。止めた直後の `leftDetail` と戻り先の `returnTo` は画面の状態なので `AskChat` に残す。

## Complexity Tracking

該当なし。
