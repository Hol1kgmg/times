# Data Model: 記事タイトルの候補の切り替え

backend・DB は変えない。frontend の型だけ。

## LinkPreview (`shared/lib/parse-link-preview.ts`)

| フィールド | 型 | 変更 | 意味 |
|---|---|---|---|
| title | `string \| null` | 既存 | `og:title`、なければ `<title>` |
| altTitle | `string \| null` | 追加 | `<title>` から末尾の「区切り + `og:site_name`」を取り除いたもの。`og:title` がない・空・`og:title` と同じなら `null` |
| description | `string \| null` | 既存 | |
| image | `string \| null` | 既存 | |

- YouTube (oEmbed) では常に `altTitle: null`。
- キャッシュキーは `preview/v5/`。

## Link (`pages/digest-editor/model/board.ts`)

| フィールド | 型 | 変更 | 意味 |
|---|---|---|---|
| title | `string` | 既存 | 画面に出し、保存する文 (訳があれば訳) |
| initial.title | `string` | 既存 | 今の `title` の原文 (「変更を戻す」の戻り先) |
| translated | `boolean` | 既存 | `title` が訳か |
| alternate | `{ title: string; translation: string \| null; swapped?: true } \| undefined` | 追加 | もう 1 つのタイトルの原文と訳。`swapped` は候補の側を出している印で、切り替えの動きの向き (進む・戻る) を決める。保存しない |

### 状態の移り変わり

```text
(候補なし) ──URL 追加で altTitle あり──▶ (候補あり)
(候補あり) ──swapTitle──▶ (候補あり: 今と候補が入れ替わる)
(候補あり) ──revert──▶ (候補あり: title は原文に戻る)
(候補あり) ──editLink (タイトルか URL が変わる) / updateDraft (タイトル)──▶ (候補なし)
(候補あり) ──保存に成功──▶ 画面を移る (state ごと消える)
```

### swapTitle

| | 前 | 後 |
|---|---|---|
| title | `T` (訳なら訳) | `alternate.translation ?? alternate.title` |
| initial.title | `O` | `alternate.title` |
| translated | `t` | `alternate.translation !== null` |
| alternate | `{ title: A, translation: a, swapped? }` | `{ title: O, translation: t ? T : null }` に、前に `swapped` がなければ `swapped: true` を付ける |

- 子の記事にするとき (`asChild`) も `alternate` を写す。
- WebMCP の `addUntitled` → `fillTitle` でも候補を渡す。
