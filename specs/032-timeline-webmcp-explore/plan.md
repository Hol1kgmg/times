# Implementation Plan: タイムラインの WebMCP ツールで、読み込み済みの記事を判断・調査・探索できるようにする

**Branch**: `032-timeline-webmcp-explore` | **Date**: 2026-12-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/032-timeline-webmcp-explore/spec.md`

## Summary

タイムラインの WebMCP に、読み込み済みの Digest を構造のまま読む `read_digests` と、見つけた記事を人の画面で示す `show_article` を足し、`search_articles` の返り値に HOT・概要・親の ID を足す。どれも読み込み済みの `Digest[]` (画面の state) から作る純粋な関数と、1 つのフックでの登録だけで、backend・API・DB は変えない。

## Technical Context

**Language/Version**: TypeScript (strict, `erasableSyntaxOnly`)

**Primary Dependencies**: React 19、TanStack Start、Zod、webmcp-types (すべて導入済み)

**Storage**: N/A (読み込み済みの画面の state だけを読む)

**Testing**: Vitest (純粋な関数)、Playwright (`e2e/webmcp.spec.ts` のタイムラインの 1 本を広げる)

**Target Platform**: WebMCP を有効にした Chromium (adr/frontend/0014)

**Project Type**: web-application (frontend だけを変える)

**Performance Goals**: `read_digests` の 1 回の返り値が、1 日 20 件の 7 日で約 85 KB (research R1)

**Constraints**: 返り値に閲覧者の識別子を入れない。`/ask` のモデルに渡す内容を変えない。計測の到達率を変えない (research R2)

**Scale/Scope**: ツール 3 つ (うち 1 つは返り値の追加)、公開範囲 31 日

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
|---|---|---|
| I. 仕様駆動 | ✅ | spec → plan の順。実装は承認の後 |
| II. 契約ファースト | ✅ (該当なし) | backend の API・SQL を変えない |
| III. backend はサーバー関数経由のみ | ✅ | ツールはサーバーへ取りに行かず、読み込み済みの state だけを読む |
| IV. 最小実装 | ✅ | 新しい依存なし。登録は既存の `defineTool` / `registerTool`、行の移動は既存の `moveTo`、並び順は既存の `groupByCategory`。ファイルは 1 つ改名 + 1 つ追加 |
| V. テストとスキーマ | ✅ | 入力は Zod (`ReadDigestsInput` / `ShowArticleInput`)。分岐のある関数 (`readDigests` の打ち切り・印、`findArticles` の親の ID) に Vitest を 1 件ずつ。ツール ↔ 読み込み済みの状態のつながりは既存の e2e 1 本に足す |

Phase 1 の後の再確認: 違反なし。Complexity Tracking は空。

## Project Structure

### Documentation (this feature)

```text
specs/032-timeline-webmcp-explore/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/timeline-tools.md
└── tasks.md             # /speckit-tasks で作る
```

### Source Code

```text
frontend/
├── src/shared/lib/
│   ├── find-articles.ts            # ArticleHit に hot・description・parentId。概要を切る関数 (shortDescription)
│   └── find-articles.test.ts       # 子の記事に親の ID と HOT が付く 1 件
├── src/pages/digest-timeline/
│   ├── model/
│   │   ├── search-articles-tool.ts → timeline-tools.ts   # 3 つのツールを 1 つの effect で登録
│   │   ├── read-digests.ts         # 新規: readDigestsInput・readDigests・findShown (id + 日付 → TitleHit)
│   │   └── read-digests.test.ts    # 新規: 7 日の打ち切りと next.to / 画面と同じ印 (再掲載・HOT・非公開) の 2 件
│   └── ui/timeline-page.tsx        # useTimelineTools(digests, show) に差し替え。show はモーダルを閉じてから moveTo
└── e2e/webmcp.spec.ts              # タイムラインの 1 本: search_articles の期待に項目を足し、read_digests と show_article を続けて呼ぶ

adr/frontend/0014-use-webmcp-for-site-defined-page-operations.md   # 4 つ目の節と Non-goal の注記
```

**Structure Decision**: 読むツールと示すツールはタイムラインだけが使うので `pages/digest-timeline/model` に置く。`find-articles.ts` は `/ask` と共有しているので `shared/lib` のまま、項目を足すだけにする。

### 実装の要点

- **`readDigests(digests, input)`**: 画面の `digests` は古い順なので `toReversed()` してから絞る。親は `groupByCategory` で並べ、印は `DigestPost` と同じ式で作る (research R7)。7 日を超えたら `next.to` に返した最も古い日の前日を入れる。
- **`findArticles`**: `listedArticles` で子を平らにするときに親の ID を持たせる。並び順と当たり方は変えない (FR-010)。既存の Vitest がそのまま通ることで確かめる。
- **`show_article`**: `findShown(digests, input)` で `TitleHit` を作り、view から渡した `show(hit)` を呼ぶ。`show` は `flushSync(() => setSearching(false))` の後に `moveTo(hit)`。`searched` / `unopened` の ref には入れない (research R2)。
- **登録**: `useTimelineTools(digests, show)` は `digests` と `show` を ref に入れ、登録は空の依存の effect で 1 回 (今の `useSearchArticlesTool` と同じ形)。
- **ADR**: 0014 に「4 つ目のツール: タイムラインの `search_articles` / `read_digests` / `show_article`」を足し、Non-goal の「画面に出していない公開データを読むツール」に、概要は記事カードに出る画面の状態で、読むのは読み込み済みの範囲だけだと注記する。

## Complexity Tracking

なし。
