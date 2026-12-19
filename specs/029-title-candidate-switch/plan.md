# Implementation Plan: 記事タイトルの候補の切り替え

**Branch**: `029-title-candidate-switch` | **Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/029-title-candidate-switch/spec.md`

## Summary

リンクのプレビューの取得で、`og:title` に加えて `<title>` から `og:site_name` の末尾を取り除いたものを `altTitle` として返す (2 つが同じなら `null`)。編集画面の URL 追加は、タイトルと候補を並べて訳し、記事 (`Link`) に候補 `alternate` を画面の中だけに持たせる。カードの行のタイトルの右 (行の操作の列) に回転矢印のボタンを出し、押すと今のタイトルと候補を入れ替える。入れ替えは React の `<ViewTransition>` で縦に滑らせる。手でタイトルや URL を直したら候補を捨て、ボタンをフェードで消す。backend・DB・OpenAPI は変えない。

## Technical Context

**Language/Version**: TypeScript (strict) / React 19

**Primary Dependencies**: TanStack Start、react-aria-components (`Button`)、`@animate-ui/react` (アイコン)、Zod (いずれも導入済み。新しい依存なし)

**Storage**: なし。候補は画面の state だけに持つ。プレビューのキャッシュ (Workers の Cache) はキーを v5 に上げる

**Testing**: Vitest (候補の取り出しと比較、入れ替え・捨てる純粋関数、候補の翻訳だけの失敗)。e2e は足さない (UI の中の分岐で、DB・セッションに触れない)

**Target Platform**: Cloudflare Workers (SSR) + ブラウザ

**Project Type**: Web アプリ (frontend のみの変更)

**Performance Goals**: URL 追加の待ち時間を延ばさない (SC-003)。候補の翻訳はタイトルの翻訳と並べて行う

**Constraints**: 押す対象を動かさない (ボタンはタイトルの長さで動かない列に置く)、トークン以外の生の値を CSS Modules に書かない、`prefers-reduced-motion` で動きを止める

**Scale/Scope**: 1 Digest で記事は最大 100 件。候補の翻訳が増えるのは、2 つのタイトルが違い、候補が日本語以外の記事だけ

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | メモ |
|---|---|---|
| I. 仕様駆動 | ✅ | spec → plan の順。実装は承認後 |
| II. 契約ファースト | ✅ | OpenAPI・SQL は変えない。候補は保存しない |
| III. サーバー関数経由 | ✅ | 取得は既存の `fetchAnyLinkPreview`、翻訳は既存の `autoTranslateTitle` を使う |
| IV. 最小実装 | ✅ | 依存を足さない。新しい部品は作らず `draft-card.tsx` の行に置く。アイコンは animate-ui の `refresh-cw` を 1 つ写す (既存の `repeat` は四角い矢印で、依頼の「円を描く」形でない) |
| V. テストとスキーマ | ✅ | `linkPreview` の Zod スキーマに `altTitle` を足す。候補の比較と入れ替えは Vitest |

Phase 1 後の再確認: 違反なし。Complexity Tracking は空。

## Project Structure

### Documentation (this feature)

```text
specs/029-title-candidate-switch/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/ui.md
└── tasks.md             # /speckit-tasks で作る
```

### Source Code (repository root)

```text
frontend/src/
├── shared/
│   ├── lib/parse-link-preview.ts          # altTitle を返す (末尾のサイト名を取り除いて比べる)
│   ├── lib/parse-link-preview.test.ts     # 候補の有無の境界
│   ├── api/link-preview.server.ts         # キャッシュキー v5、YouTube は altTitle: null
│   └── ui/icons/refresh-cw.tsx            # 新規: animate-ui の回転矢印
└── pages/digest-editor/
    ├── model/board.ts                     # Link.alternate、swapTitle、editLink / updateDraft で捨てる
    ├── model/board.test.ts                # 入れ替え・捨てる
    ├── model/add-url.ts                   # 候補も並べて訳す
    ├── model/translate-titles.ts          # 新規: タイトルと候補を並べて訳す (失敗した方だけ原文)
    ├── model/translate-titles.test.ts     # 候補の翻訳だけの失敗
    ├── model/article-tools.ts             # fillTitle に候補を渡す (WebMCP の追加)
    └── ui/draft-card.tsx / .module.css    # 切り替えボタン、縦の入れ替え、フェード
```

**Structure Decision**: 既存の `shared/lib` (プレビューの解析) と `pages/digest-editor` (下書きのモデルと行) に足す。新しい slice は作らない。

## Complexity Tracking

なし。
