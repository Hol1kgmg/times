# Implementation Plan: /ask のチャットの履歴をブラウザに残して後から見る (issue #343)

**Branch**: `025-ask-chat-history` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/025-ask-chat-history/spec.md`

## Summary

`/ask` のやりとりを localStorage に残し、開いたときに一覧 (`AskHome` + `SessionList`) に並べ、行を押すとやりとりの画面 (`SessionDetail`、`/ask?session=<id>`) で読み直す (Revision 1: チャット + スレッドから 2 画面に分けた)。推薦は掲載の鍵 (記事 ID と Digest の日付) と理由だけを残し、表示のたびに loader の Digest (`listedArticles`) と突き合わせて、見つからない掲載は「いまは公開してない記事です」の行にする。

残し方の規則 (形の検証・30 件の上限・古いものを消すかの設定) は `pages/ask/model/history.ts` の Zod と純粋な関数にまとめ、Vitest で押さえる。backend・OpenAPI・DB・サーバー関数は変えない。

## Technical Context

**Language/Version**: TypeScript 6 (strict)、React 19

**Primary Dependencies**: TanStack Start + Router、Zod 4、React Aria Components (`Checkbox` を新しく使う。パッケージは既存)。依存の追加なし

**Storage**: ブラウザの localStorage (`times.ask.history`、`times.ask.dropOldest`)。使えないときはページの state だけ

**Testing**: Vitest (`history.test.ts`)。e2e は足さない (サーバー関数・backend・SQL・Cookie に触れない。quality.md)

**Target Platform**: Cloudflare Workers の SSR + ブラウザ。履歴の読み書きはブラウザだけ (SSR では読まない)

**Project Type**: web (frontend だけの変更)

**Performance Goals**: 30 件 × 推薦 5 件を開くたびに 1 回突き合わせるだけなので計測しない

**Constraints**: 残したものをブラウザの外へ送らない (adr/frontend/0016)。記事のタイトル・URL は残さない。保存の失敗で相談を止めない

**Scale/Scope**: 履歴 30 件。1 件は悩み 500 字 + 推薦 5 件 (理由 120 字) で数 KB、全体で 100 KB 未満 (localStorage の 5 MB 前後に十分収まる)

## Constitution Check

*GATE: Phase 0 の前と Phase 1 の後に確認。*

| 原則 | 判定 | 根拠 |
|---|---|---|
| I. 仕様駆動 | ✅ | specify → plan。実装は tasks と承認の後 |
| II. 契約ファースト | ✅ (該当なし) | backend の API・SQL を変えない |
| III. サーバー関数経由 | ✅ | 記事は既存の loader (`loadTimeline`) の Digest と突き合わせる。新しい通信を足さない (FR-009) |
| IV. 最小実装 | ✅ | 新しいファイルは `history.ts` とそのテストだけ。保存の層・フック・同期は作らない。別タブの同期・送り直し・上限の変更はしない |
| V. テストとスキーマ | ✅ | 残す形は `storedExchange` の Zod (FR-001・FR-002・FR-007)、上限と設定は `addExchange` (FR-006・FR-021)、突き合わせは `resolvePicks` (FR-009・FR-010)。それぞれ Vitest 1 件ずつ |
| UI トークン・FSD | ✅ | `/ask` だけで使うので `pages/ask` に閉じる。押せない行・アイコンボタン・モーダルは UI ルールの型を使う |

Phase 1 後の再確認: 変化なし。

## Project Structure

### Documentation (this feature)

```text
specs/025-ask-chat-history/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── ask-history-storage.md
└── tasks.md             # /speckit-tasks で作る
```

### Source Code

```text
frontend/src/
├── pages/ask/
│   ├── model/history.ts (新規)          # storedExchange / parseHistory / addExchange / resolvePicks / 読み書き
│   ├── model/history.test.ts (新規)
│   ├── ui/ask-page.tsx                  # 履歴の読み込み・保存、帯 (残していること・n/30・設定・全部消す)、1 件消す、欠けた掲載の行
│   └── ui/ask-page.module.css
└── pages/site-info/ui/site-info-pages.tsx   # プライバシーポリシーの「ブラウザに保存するもの」
```

**Structure Decision**: frontend の `pages/ask` だけ。履歴は `/ask` でしか使わないので `shared` に出さない (FSD、constitution IV)。localStorage に触るのは `history.ts` だけにする。

## 設計の要点

### 残す形 ([data-model.md](data-model.md)、[contracts/ask-history-storage.md](contracts/ask-history-storage.md))

- 1 件 = `{ id, askedAt, question, picks: [{ articleId, entryDate, reason }] }`。タイトル・URL・カテゴリは持たない (FR-002)。
- 読むときは配列の要素ごとに `safeParse` し、通らない要素だけ捨てる (FR-007)。JSON として読めなければ空。
- 答えが出たら `Recommendation[]` をすぐ `picks` に写し、新しく送ったやりとりも履歴から戻したやりとりも同じ経路 (`resolvePicks`) で表示する。表示の経路を 1 本にするため。
- 止めた・失敗したやりとりは `send` が答えを足す前に抜けるので、残す処理に届かない (FR-004)。

### 上限と設定 (`addExchange`)

- `addExchange(history, exchange, dropOldest)` → `{ history, saved }`。
  - 30 件未満: 末尾に足す。
  - 30 件で `dropOldest = false` (既定): 足さず `saved: false`。画面には出し、その投稿に「履歴がいっぱいなので残してません」を `.t-meta` で添える。
  - 30 件で `dropOldest = true`: 先頭 (いちばん古い) を落として足す。
- 設定は別の鍵に `"true"` / なしで残す。全部消す操作では消さない (FR-022)。

### 突き合わせ (`resolvePicks`)

- `listedArticles(digests)` を `${id}/${entryDate}` の Map にし、`picks` を順に引く。見つからなければ `article: undefined` (FR-010)。件数と順は `picks` のまま。
- loader が失敗したときはルートのエラー画面になり、ここまで来ない。spec の「読み込みに失敗したら全部を公開してない扱いにしない」は今のルートの作りで満たす。

### 読み書きと保存できない環境

- 読むのはマウント後の effect だけ (SSR に localStorage はない)。読み終えるまでは帯の件数を出さないが、帯の高さは普段から取る (UI ルール: 押す先を動かさない)。
- 書くのは答えを足したとき・消したとき・設定を変えたとき。`setItem` が投げたら (使えない・いっぱい) その場でメモリだけの扱いに切り替え、帯の文を「この環境では履歴を残せないので、ページを離れると消えます」にする (FR-017)。ブラウザの設定の手順は書かない。無視してよいエラーとして 1 行コメントを残す (typescript-app.md)。
- 起動時に `getItem` が投げたときも同じ扱い。

### 画面 (UI ルールに合わせる)

- **帯**: 見出しの下、ログの上に 1 行。左に「やりとりはこのブラウザだけに残してます」(`.t-meta` の muted)、右に「履歴 n/30」・チェックボックス「上限に達したら古いものから消す」(React Aria Components の `Checkbox`)・「全部消す」(ボタンの型。0 件なら押せない形)。狭い画面では 2 行に折り返す。
- **全部消す**: `ModalDialog` で確かめる (「履歴を全部消しますか」+ 消す / やめる)。全部消すのは一覧の画面にだけ置く。
- **1 件消す**: 各「あなた」の投稿にアイコンボタン (`.icon-button` を `composes`、ゴミ箱の線のアイコン、`aria-label="このやりとりを消す"`)。確かめずに消す (1 件で、押した場所で結果が見えるため)。やりとりの画面で消したら一覧へ戻る。
- **日時**: 「あなた」の投稿に `askedAt` を `12月10日 14:05` の形 (`.t-meta`、日本時間) で出す。
- **欠けた掲載の行**: 日付 → 無地の印 (favicon と同じ大きさの `--color-fill-subtle` の角丸) + 「いまは公開してない記事です」(`--color-text-faint`、`cursor: not-allowed`、リンクにしない) → 理由。記事カードは出さない (今の `/ask` の行には AI のアイコンがないので、カードを出さないだけ)。
- **開いたとき**: 一覧から始める。送るとすぐそのやりとりの画面へ移り、答えが届くと同じ ID のまま答えの形に変わる。止めたら一覧へ帰す。止めた問いは入力欄に戻さない (FR-008 Revision 2)。
- AI が使えない環境でも、帯・一覧・やりとりの画面・消す操作は今どおり出る (FR-012)。

### プライバシーポリシー

「ブラウザに保存するもの」に 1 段落足す: `/ask` で送った悩みの文・推薦した記事の ID と理由・日時と、上限に達したら古いものから消すかの設定を、このブラウザ (localStorage) に残すこと。外へは送らないこと。`/ask` から 1 件ずつ・全部消せること。保存を止めたブラウザではページを開いている間だけ持つこと。

### テスト (quality.md)

| 種類 | 何が守られるか |
|---|---|
| Vitest `history.test.ts` | 形の合わない要素だけ捨て、ほかは残る / 30 件で設定が OFF なら残さず、既存は 1 件も変わらない / 30 件で設定が ON ならいちばん古い 1 件が消える / 読み込んだ範囲にない掲載は欠けた行になり、件数と順は変わらない |

- 画面の中の出し分け (帯の文、欠けた行、残していない印) は型と上の関数で押さえ、e2e は書かない (サーバー関数と backend の受け渡しに触れないため。quality.md、UI だけの変更)。
- localStorage の読み書きそのものは 1 行ずつで分岐がないのでテストしない。

## 残すリスク

- 別のタブで同時に `/ask` を使うと、後から書いたタブの中身で上書きされる (spec の対象外: その場で同期しない)。困る報告が出たら `storage` イベントで読み直す。`ponytail:` コメントで残す。
- `listedArticles` の対象 (再掲載・非表示を除く) が変わると、前の推薦が欠けた行になることがある。事実とずれない文言にしてあるので許容する。

## Complexity Tracking

なし。
