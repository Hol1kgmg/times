# Implementation Plan: 悩みに近い記事を AI と探す (issue #334)

**Branch**: `024-ask-article-chat` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/024-ask-article-chat/spec.md`

## Summary

読み込み済みの Digest から記事をタイトルの複数の語 (OR) で探す純粋な関数 `findArticles` を `shared/lib` に置き、2 つの経路から使う。

- タイムラインが WebMCP のツール `search_articles` として公開する (adr/frontend/0014 の `registerTool`)。
- 新しいページ `/ask` が、開いたときに `loadTimeline` で Digest を読み、ブラウザ内蔵の AI (Chrome Prompt API) で「悩み → 探す語 → `findArticles` → 推薦と理由」を順に行う。順番はコードが決め、モデルの出力は `responseConstraint` と Zod で縛り、候補にない記事は表示の前に落とす。

backend・OpenAPI・DB は変えない。

## Technical Context

**Language/Version**: TypeScript 6 (strict)、React 19

**Primary Dependencies**: TanStack Start + Router、Zod 4、React Aria Components、`webmcp-types` (既存)。追加は `@types/dom-chromium-ai` (devDependencies、型だけ)

**Storage**: N/A (やりとりは画面の state だけ。サーバーにも storage にも保存しない)

**Testing**: Vitest (`findArticles`、入力の境界、推薦の検証)、Playwright (`webmcp.spec.ts` に 1 本)

**Target Platform**: Cloudflare Workers の SSR + ブラウザ。`/ask` のチャットは Prompt API が使えるデスクトップの Chrome だけ (それ以外は「使えない」を出す)

**Project Type**: web (frontend だけの変更)

**Performance Goals**: モデルの準備が済んでいれば、送ってから答えまで多くの場合 10 秒以内 (SC-002)。`findArticles` は数百件を打つたびではなく呼ばれたときに 1 回なので計測しない

**Constraints**: 検索のために通信しない。悩みの文をブラウザの外へ出さない。開いただけでモデルのダウンロードを始めない。Prompt API と WebMCP の可否は互いに影響させない

**Scale/Scope**: 読み込む記事は多くて数百件。候補は 20 件、タイトルは 120 字、悩みは 500 字まで

## Constitution Check

*GATE: Phase 0 の前と Phase 1 の後に確認。*

| 原則 | 判定 | 根拠 |
|---|---|---|
| I. 仕様駆動 | ✅ | specify → plan。実装は tasks と承認の後 |
| II. 契約ファースト | ✅ (該当なし) | backend の API・SQL を変えない |
| III. サーバー関数経由 | ✅ | データは既存の `loadTimeline` だけ。Prompt API はブラウザの中で、backend を呼ばない |
| IV. 最小実装 | ✅ (1 件記録) | `findByTitle` を残し新しい関数を足す理由と、型の依存の追加を Complexity Tracking に書く。会話の続き・意味検索・計測は足さない |
| V. テストとスキーマ | ✅ | 要件は `findArticlesInput`・モデル出力の Zod スキーマ・responseConstraint に落とす。US1 は推薦の検証・相談の流れの Vitest (状態の写し方は型で網羅する定数表)、US2 は `webmcp` の e2e で押さえる。US3 の出し分けは US1 の状態の写し方の上に乗る |
| UI トークン・FSD | ✅ | 新しいページは `pages/ask`。2 ページで使う検索は `shared/lib` |

Phase 1 後の再確認: 変化なし。

## Project Structure

### Documentation (this feature)

```text
specs/024-ask-article-chat/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── search-articles-tool.md
│   └── ask-model-io.md
└── tasks.md             # /speckit-tasks で作る
```

### Source Code

```text
frontend/
├── package.json                                   # @types/dom-chromium-ai (dev)
├── tsconfig.json                                  # types に dom-chromium-ai
├── scripts/fixed-chars.ts                         # exclude に -prompt.ts を足す (エージェント向けの文)
├── src/shared/lib/
│   ├── find-articles.ts (新規)                     # findArticlesInput / findArticles
│   ├── find-articles.test.ts (新規)
│   └── prompt-api.ts (新規)                        # LanguageModel に触る唯一の場所: availability / create / clone / prompt
├── src/shared/config/channels.ts                  # publicChannels に /ask
├── src/pages/digest-timeline/
│   ├── model/search-articles-tool.ts (新規)        # defineTool + useSearchArticlesTool(digestsRef)
│   └── ui/timeline-page.tsx                       # ツールを登録
├── src/pages/ask/ (新規)
│   ├── index.ts
│   ├── model/ask.ts                               # 状態の写し方、推薦の検証 (pickRecommendations)
│   ├── model/ask.test.ts
│   ├── model/ask-prompt.ts                        # SYSTEM と 2 回の prompt の組み立て、responseConstraint
│   ├── ui/ask-page.tsx
│   └── ui/ask-page.module.css
├── src/app/routes/_shell/ask.tsx (新規)            # loader: loadTimeline、gcTime: 0、head: #ask
└── e2e/webmcp.spec.ts                             # search_articles を 1 本
adr/frontend/0016-use-prompt-api-for-on-device-article-recommendations.md (新規)
```

**Structure Decision**: frontend だけの変更。`findArticles` と `prompt-api` は 2 つの層から使う・ブラウザ API の入口を 1 か所に閉じるために `shared/lib`、それ以外は `pages/ask` と `pages/digest-timeline` に閉じる。

## 設計の要点

### 共通の記事検索 (`shared/lib/find-articles.ts`)

- [data-model.md](data-model.md) の `FindArticlesInput` を Zod で書き、ツールの入力と `/ask` の 1 回目の出力の両方をこれで `parse` する。
- 対象の取り出しは `findByTitle` と同じ (concealed の親を除き子を含める)。`findByTitle` 自体は変えない。

### WebMCP (`search_articles`)

- [contracts/search-articles-tool.md](contracts/search-articles-tool.md)。タイムラインの Digest は読み足しで変わるので、ref で最新を読み、登録は 1 回 (0014 の `article-tools.ts` の形)。
- `/ask` では登録しない (spec の対象外)。

### `/ask`

- **ルート**: `_shell` の中。loader は `loadTimeline({ data: {} })` の `digests` だけを使う。タイムラインと同じく `gcTime: 0`。
- **入口**: `publicChannels` に `{ to: "/ask", label: "ask", mark: "#" }` を `/timeline` の次に。サイドバー・モバイルヘッダー・トップの `navigate` ツールに同時に出る。
- **Prompt API**: [contracts/ask-model-io.md](contracts/ask-model-io.md)。状態は [data-model.md の AskState](data-model.md#askstate-ask-の状態)。availability の判定は effect で (SSR では `checking` のまま)。準備のボタンと送るボタンは押したときだけ `create()`。
- **画面** (UI ルールに合わせる):
  - ページの一番外側に `font-dynamic`。強調面は使わず通常面。
  - Slack の DM の形にする: メインの並びには AI の最初のあいさつ (説明 1 文) と閲覧者の投稿だけを、Digest の投稿と同じ「アバター + 名前 + 本文」で上から積む。答えが届いたら末尾までスクロールする
  - AI の答えはスレッドに出す: 閲覧者の投稿の下に「AI の調査: 候補 n 件 · スレッドを見る」(考えている間は「AI が調べてます…」) を出し、押すとスレッドを分割ビューで開く (広い画面はチャットの右に `position: sticky` のペインを並べ、`--narrow` ではスレッドだけを出して閉じるとチャットに戻る)。開いたらペインの見出しにフォーカスを移す。答えが届いたら自動で開くが、入力欄に文字があるときは開かない (打っている途中でフォーカスを奪わないため)。スレッドには返信の入力欄を置かず、返信できないことを添える (1 回ごとに独立して答えるため)
  - 答えの冒頭はアプリが組み立てる「調査が完了しました。候補の記事は n 件です。」(0 件なら「近い記事は見つからなかったです。」)。記事は 日付 (`.t-meta`) → favicon + タイトルのリンク → 理由 の順に並べ、タイトルのホバーで記事カードを出す (`useLinkPreview`)
  - 入力欄 (素の `<textarea>`、`maxLength=500`) と送るボタンは、入力欄の型 (同じ角丸の枠に入れて 1px 線で区切る) で画面の下端に止める。Enter で送り、Shift + Enter と変換の確定 (`isComposing`) では送らない。`required` は付けない (送った後の空の欄が `:user-invalid` で赤くなるため)。空白だけの文はコードで止める
  - 状態の文 (使えない・準備・失敗) は入力欄の上の 1 行に出し、高さを普段から取る (押す先を動かさない)。失敗はトーストにしない (backend の応答ではないため)。「もう一度試す」はその行のボタン
  - 1 回ごとに独立して答える (spec の前提)。前のやりとりを踏まえた続きの相談は、使ってみてから別に設計する
  - 使えないときは入力欄とボタンを押せない形 (`--color-text-faint`、`not-allowed`) にし、外部の AI からタイムラインのツールを使えることを添える。
  - 文言は話し言葉。
- **キャンセル**: ページを離れたら `AbortController` で prompt を止め、セッションを `destroy()`。`AbortError` は無視してよいエラーとして 1 行コメントを残す。

### ADR

Prompt API の採用 (WebLLM を採らない理由、デスクトップの Chrome だけで動くこと、出力を縛ってコードで確かめる形、`LanguageModel` に触るのは `prompt-api.ts` だけ) を adr/frontend/0016 に残す。issue の未決事項「Prompt API の導入について ADR を作成するか」への答え。

### テスト (quality.md)

| 種類 | 何が守られるか |
|---|---|
| Vitest `find-articles.test.ts` | どれか 1 つの語を含めば当たる / 多くの語に当たる記事が上限で残り、切ったことが分かる / 非公開の親は出ず子は出る / 空白だけの語では誤りになる |
| Vitest `ask.test.ts` | 候補にない記事と重複を落とし 5 件に切る / 検索が 0 件なら推薦を頼まず、見つからなかったと返す |
| Playwright `webmcp.spec.ts` | タイムラインで `search_articles` を呼ぶと読み込み済みの記事が返る (ツール ↔ 読み込み済みの状態のつながり) |

- Prompt API は Playwright の Chromium にないので e2e では呼ばない。`ask()` はセッションを引数で受け取り、Vitest では `clone` / `prompt` / `destroy` だけを持つ偽のオブジェクトを渡す (quality.md: 外部 I/O だけ差し替える)。モデルの答えの質は quickstart の手の確認で見る。
- `/ask` の画面の e2e は書かない。データの経路 (`loadTimeline`) はタイムラインの e2e で通っており、画面の中の分岐は Vitest で押さえるため。

## 残すリスク

- Prompt API は版で変わる。`@types/dom-chromium-ai` を上げて typecheck で落ちたところと `prompt-api.ts` を直す。
- 候補 20 件・タイトル 120 字で入力が収まる前提。`QuotaExceededError` が出るなら `measureContextUsage()` で候補を減らす (`ponytail:` コメントで残す)。

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| `findByTitle` と別に `findArticles` を足す | ID・複数の語・並び順・打ち切りが要る | `findByTitle` を書き換えると specs/023 の候補の並び (日付順) と入力 (1 語) が変わる (FR-010) |
| `@types/dom-chromium-ai` を足す | `LanguageModel` の型 | 手書きの型は仕様から遅れる (adr/frontend/0014 の `webmcp-types` と同じ判断)。実行時のコードは増えない |
