# Implementation Plan: トップの公開 Digest 活動ログ

**Branch**: `028-top-activity-log` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/028-top-activity-log/spec.md`

## Summary

トップのヒーローの下に、今日から 1 年分の公開 Digest を週 × 曜日のマス目で出す。データは既存の索引 (`loadDigestIndex`) を新しいサーバー関数 `getDigestIndex` で loader から読むだけで、backend・DB・OpenAPI は変えない。マス目は React Aria Components の `GridList` (`layout="grid"` + `orientation="horizontal"`) で作り、キーボード操作を任せる。今日と表示する週の数はブラウザで決め、SSR では高さだけ取っておく。マスは押せず、未ログインのタイムラインの範囲を枠で囲み、ホバーでマスの真上にパネルを出す。

## Technical Context

**Language/Version**: TypeScript (strict) / React 19

**Primary Dependencies**: TanStack Start + Router、react-aria-components 1.23 (`GridList`)、react-aria (`useHover`)、temporal-polyfill、Zod (いずれも導入済み。新しい依存なし)

**Storage**: なし (既存の索引のキャッシュを使う)

**Testing**: Vitest (マスへの写し・段・範囲)、Playwright 1 本 (公開 Digest → 索引 → 活動ログのマス)

**Target Platform**: Cloudflare Workers (SSR) + ブラウザ

**Project Type**: Web アプリ (frontend のみの変更)

**Performance Goals**: トップの最初の表示を遅くしない (SC-005)。索引はキャッシュ済みで、最新の Digest の取得と並べて読む

**Constraints**: 有彩色はオレンジの濃淡だけ (FR-005)、トークン以外の生の値を CSS Modules に書かない、押す対象を動かさない

**Scale/Scope**: マスは最大 53 週 × 7 = 371。索引は公開の全件 (現状数百件)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | メモ |
|---|---|---|
| I. 仕様駆動 | ✅ | spec → plan の順。実装は承認後 |
| II. 契約ファースト | ✅ | OpenAPI・SQL は変えない。索引の Zod スキーマ (`digestIndex`) を使う |
| III. サーバー関数経由 | ✅ | 索引はサーバー関数 `getDigestIndex` で読む。ブラウザから backend を呼ばない |
| IV. 最小実装 | ✅ | 依存を足さず RAC の `GridList` を使う。活動ログはトップだけの部品なので `pages/home` に置き、shared へ昇格させない。索引を全件クライアントへ渡す簡略化に `ponytail:` を残す |
| V. テストとスキーマ | ✅ | 写し・段・範囲は Vitest、つながりは e2e 1 本。スキーマは既存の `digestIndex` |

Phase 1 後の再確認: 違反なし。Complexity Tracking は空。

## Project Structure

### Documentation (this feature)

```text
specs/028-top-activity-log/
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
│   ├── api/
│   │   ├── get-digest-index.ts         # 新規: getDigestIndex (失敗は null)
│   │   └── index.ts                    # export を足す
├── pages/
│   └── home/
│       ├── model/
│       │   ├── activity-cells.ts       # 新規: 索引 + 今日 + 週数 → マスの並び・段・行き先・合計
│       │   └── activity-cells.test.ts  # 新規
│       └── ui/
│           ├── activity-log.tsx        # 新規: GridList・目盛り・日付と件数の欄
│           ├── activity-log.module.css # 新規
│           ├── activity-log.stories.tsx # 新規
│           └── home-page.tsx           # ヒーローと About の間に置く
├── app/
│   ├── routes/index.tsx                # loader で索引も読む
│   └── styles/global.css               # --color-activity-0〜4 を足す (ライト・ダーク)
└── e2e/top-activity-log.spec.ts        # 新規: 公開 Digest → 索引 → 活動ログのマス

packages/project/.apm/instructions/frontend-ui-design.instructions.md  # トップの節に活動ログの決まりを足す
.storybook の shared/api の mock                                       # getDigestIndex を足す
```

**Structure Decision**: frontend のみ。活動ログはトップだけで使うので `pages/home` に閉じる。

## 進め方: デザインデモのレビューを先に通す

見た目の決め直しが配線 (loader・押した先・e2e) まで波及しないよう、実装の前に Storybook でデザインデモを作り、ユーザーのレビューを通してから配線に入る。

1. **デモ**: トークン (`--color-activity-0〜4`)・`activityCells` (純粋関数とテスト)・`ActivityLog` の見た目 (マス目・目盛り・下の欄・押せない形) を作り、`activity-log.stories.tsx` に状態ごとの story を並べる。データは story の中で今日 (JST) から相対に作る索引で渡し、トップの loader にはまだつながない
2. **レビュー (ゲート)**: `just fe-storybook` でユーザーが見て、指摘を反映して承認を得るまで次へ進まない。見る観点は濃淡の段の見分け (ライト・ダーク)・押せない形・目盛りと欄の文言・狭い幅で古い週が減ること・ホバーで欄が変わり高さが動かないこと
3. **実装**: 承認後に loader・トップへの配置・押した先・Tab の止まる先・e2e を足す

デモのために使い捨てのコードは書かない。デモで作ったモデルと部品をそのまま実装で使う。

## 設計の要点

- **データの流れ**: `/` の loader → `Promise.all([getLatestDigest(), getDigestIndex()])` → `HomePage` → `ActivityLog` (index が null・空なら出さない)
- **描くタイミング**: マウント後に今日 (JST) と面の幅から週数 (最大 53、マスの大きさは固定) を決めて描く。SSR とマウント前は同じ高さの枠だけ出す。幅の変化は `ResizeObserver` で追う
- **マス**: `activityCells(index, today, weeks)` が [data-model.md](./data-model.md) の `ActivityCell[]` を返す純粋関数。UI はそれを `GridListItem` に写すだけ。マスは `onAction` を持たず、押しても移らない (2026-12-18 のレビューで決定)
- **キーボード**: `GridList` の `layout="grid"` + `orientation="horizontal"` + CSS の `grid-auto-flow: column` ([research.md R1](./research.md))。最初のフォーカスは今日のマス (`autoFocus` ではなく、Tab で入ったときの既定のキーを合わせる)
- **ホバー**: ホバー中 (`useHovered`。`GridListItem` は動作のない項目でホバーを止めるため)・フォーカス中のマスの真上に、左右中央でパネル (日付と件数) を出す。マス目と同じ格子を重ねて `gridColumn` / `gridRow` で位置を決める。下の欄は常に 1 年分の合計と凡例 ([research.md R6](./research.md))
- **管理者**: `HomePage` が root の context の `viewer.admin` を見て `ActivityLog` に `showRange` を渡し、管理者では枠・凡例の「公開範囲」・読み上げの「公開範囲の外」を出さない (1 行の分岐なのでテストは書かず、`Admin` の story で見る)
- **範囲の枠**: `since` から最新の公開日までを、マス目と同じ格子を後ろに敷いて、始まりの週の残り・間の週・終わりの週の頭の最大 3 つの矩形で囲む
- **色**: `--color-activity-0〜4` と範囲の地 `--color-activity-range` ([research.md R7](./research.md))
- **文言**: 見出し「Contributions Calendar」、合計「この 1 年で 42 日・318 件」、マス「12月17日(木) 12 件」、範囲外の読み上げ「公開範囲の外」、凡例「公開範囲」「Less」「More」。日付は `formatEntryDate` を使う

## テスト

- Vitest `activity-cells.test.ts`: 今日が水曜のとき右端の列が日〜水の 4 マスで終わる / 週数 N で最初のマスが N−1 週前の日曜 / 記事数 → 段 (0、最小 1 件が 1、最大が 4) / `since` 以降だけが範囲内 / 合計 / マスの読み上げの文 (日付・件数・範囲外)
- キーボード操作 (US3-2) は自動テストを書かない。矢印キーの移動は RAC の `GridList` が保証し (quality.md: 部品が保証するものはテストしない)、Tab の止まる先は `cells` の末尾という 1 行のため。quickstart の手での確認 5 で押さえる
- e2e `top-activity-log.spec.ts`: [research.md R5](./research.md) の手順で 1 本

## Complexity Tracking

なし。
