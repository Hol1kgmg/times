# Implementation Plan: /ask と timeline の検索の効果を測る

**Branch**: `027-ask-search-metrics` | **Date**: 2026-12-13 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/027-ask-search-metrics/spec.md`

## Summary

既存の計測の経路 (ブラウザ → `/open` → Workers → GA4 Measurement Protocol) に、`article_click` / `ask_ai` の `placement` と、新しい 3 つのイベント (`ask_search` / `ask_answer_view` / `timeline_search`) を足す。値の列挙は `shared/api/metrics.ts` の `as const` 配列 1 か所で定義し、`report.ts` (送る側) と `open.server.ts` (受け付ける側の zod) で共有する。`ask_search` は `ask-store.ts` の終わりの処理 (`settle` / `stop` / `pagehide`) から送る。backend・DB・OpenAPI は変えない。

## Technical Context

**Language/Version**: TypeScript (strict)

**Primary Dependencies**: React 19、TanStack Start、Zod (いずれも導入済み。依存は足さない)

**Storage**: なし (やりとりの ID の集合はタブのメモリだけ)

**Testing**: Vitest (`durationBand` の境界、`open.server.ts` の受け付けと GA4 への写し替え、`placementOf` の振り分け)。e2e は足さない (research R6)

**Target Platform**: Cloudflare Workers (`/open`) とブラウザ

**Project Type**: web (frontend のみ)

**Performance Goals**: 計測は fire-and-forget。閲覧者の操作を待たせない

**Constraints**: 送る値に自由文・記事 ID (`ask_search` 系)・やりとりの ID・ms の生の値を含めない (FR-012)。`/open` の本文の上限 4096 bytes に収まる

**Scale/Scope**: 変更は frontend の 10 ファイルほど

## Constitution Check

| 原則 | 判定 | 根拠 |
|---|---|---|
| I. 仕様駆動 | ✅ | spec → plan の後、承認を待ってから tasks / implement |
| II. 契約ファースト | ✅ (該当なし) | backend API を変えない。`/open` の契約は zod のスキーマが正 ([contracts/open-events.md](./contracts/open-events.md)) |
| III. サーバー関数境界 | ✅ | backend は呼ばない。`/open` は既存の Workers の受付で、zod で検証する |
| IV. 最小実装 | ✅ | 新しい依存・層なし。列挙は 1 ファイル、送る関数は `report.ts` に足すだけ |
| V. テストとスキーマ | ✅ | 要件は `open.server.ts` の zod (列挙・範囲) に落とす。境界のある関数に Vitest を 1 件ずつ |

Complexity Tracking: なし。

## Project Structure

### Documentation (this feature)

```text
specs/027-ask-search-metrics/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/open-events.md
└── tasks.md             # /speckit-tasks で作る
```

### Source Code

```text
frontend/src/
├── shared/api/
│   ├── metrics.ts            # 新規: placement / outcome / duration band の列挙と durationBand()
│   ├── metrics.test.ts       # 新規: durationBand の境界
│   ├── report.ts             # placement 必須化、reportAskSearch / reportAskAnswerView / reportTimelineSearch
│   ├── open.server.ts        # 受け付ける 3 イベントと placement、GA4 への写し替え
│   └── open.server.test.ts   # 列挙外を断る・新しいイベントの写し替え
├── pages/home/ui/digest-card.tsx                # placement "top"
├── pages/digest-timeline/ui/timeline-page.tsx   # 最後に選んだ候補と比べて "timeline" / "timeline_search"
├── pages/digest-timeline/ui/timeline-search.tsx # 開くたびに最初の 1 文字で reportTimelineSearch
├── pages/ask/model/ask-store.ts                 # ask_search を送る、そのタブで答えた ID・表示済み ID を持つ
├── pages/ask/ui/ask-page.tsx                    # 初めての表示で ask_answer_view
├── pages/ask/ui/chat.tsx                        # 推薦のリンクで article_click (placement)
└── pages/site-info/ui/site-info-pages.tsx       # プライバシーポリシーの「アクセスの計測」
```

**Structure Decision**: 列挙は `shared/api` に置く。送る側 (`report.ts`) と受け付ける側 (`open.server.ts`) がともに `shared/api` にあり、`askedServices` と同じく両方から import するため。

## 実装の要点

詳細は [research.md](./research.md)。

1. **列挙と時間の帯** (`metrics.ts`): `articlePlacements` / `askAiPlacements` / `durationBands` を `as const` で定義し、`durationBand(ms)` で帯に変える。
2. **placement の必須化** (`report.ts`): `reportArticleOpen` / `reportAskAi` は `placement` を含むオブジェクト 1 つを受ける。`placement` を必須にして付け忘れを型で止める。timeline では記事ごとに置き場所が変わるので、`entryDate` で部分適用する形をやめる。
3. **timeline の振り分け**: 候補を選んだら `lastPick` (entryDate + url) を ref に残し、次に開いた記事が一致すれば `timeline_search`、そうでなければ `timeline`。どちらでも 1 回開いたら `lastPick` を捨てる。AI に解説も同じ判定を使う。
4. **timeline_search**: `TimelineSearch` は開くたびにマウントされるので、コンポーネントの ref で「この回はもう送った」を持ち、最初の空でない入力で 1 回送る。
5. **ask_search** (`ask-store.ts`):
   - `send` の始めに `performance.now()` を持つ。セッションの作成を含み、ダウンロード (`download()`) は含まない。
   - `answered` / `failed` は `settle` で送る。`away` は `viewing === 0` (トーストの判定と同じ)、`recommended_count` は答えの件数。
   - `stopped` は `stop()` で、問いが動いているときだけ送る。`settle` は止めた後に送り直した問いがあると早く抜けるので、そこでは送らない (research R3)。
   - `left` は `pagehide` で送る。リスナーは `beforeunload` と同じく答えを待つ間だけ付け、送ったら外す。`fetch` の `keepalive` は `report.ts` の `post` がすでに使っている。
6. **ask_answer_view と ask / ask_history**: ストアのモジュールに `answeredHere: Set<id>` と `viewed: Set<id>` を持つ。`send` で答えが出たら `answeredHere` に足す。`ask-page` は開いたやりとりが履歴にある (答えを描いている) とき、`answeredHere` にあって `viewed` にない ID なら 1 回送る。`chat.tsx` の推薦のリンクは、`answeredHere` にあって `clicked` にない ID なら `ask`、それ以外は `ask_history` で送る (押した ID は `clicked` に足す)。中クリック (`onAuxClick` の `button === 1`) でも送る。
7. **open.server.ts**: `discriminatedUnion` に 3 つを足し、`article_click` / `ask_ai` に `placement` を足す。`recommended_count` は `int 0..5`、`away` は boolean。GA4 のパラメータ名は `placement` / `outcome` / `duration_band` / `recommended_count` / `away` (`source` は使わない)。
8. **プライバシーポリシー**: 「アクセスの計測」に、増えた計測と送らないもの (悩みの文・探す語・やりとりの ID) を書き足す。

## 完了の判定

`just lint && just test`、`just fe-typecheck`。e2e は回さない (research R6)。GA4 のカスタムディメンション登録と探索レポートはコンソール作業で、この PR の外。
