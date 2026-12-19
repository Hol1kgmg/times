# Quickstart: 記事タイトルの候補の切り替え

## 自動の確認

```sh
just lint && just test
just fe-typecheck
```

- `parse-link-preview.test.ts`: Adventar の形で `altTitle` が `キーボード Advent Calendar 2026` になる。「記事名 - サイト名」の形で `null` になる。
- `board.test.ts`: `swapTitle` を 2 回で元に戻る。タイトルを手で直すと `alternate` が消える。
- `translate-titles.test.ts`: 候補の翻訳だけが失敗すると、候補は原文のまま (`translation: null`) で、タイトルの訳は残る。

e2e は回さない (画面の中の分岐で、DB・セッション・保存の経路を変えないため。docs の品質ルール)。

## 手での確認

`just be-dev` と `just fe-dev` を起動し、管理者でログインして `/admin/digests/new` を開く。

1. `https://adventar.org/calendars/12988` を追加する → タイトルは「キーボード」、行の右に回転矢印のボタンが出る (spec US1-1)。
2. ボタンを押す → 文字が縦に回って「キーボード Advent Calendar 2026」になる。もう一度押すと戻る (US1-2, 3)。
3. 「記事名 - サイト名」の形のページ (Zenn の記事など) を追加する → ボタンは出ない (US1-5)。
4. 英語のタイトルが 2 つあるページを追加して押す → 待たずに訳が出る (US2-1)。
5. 1 の行を「編集」でタイトルを直して確定する → ボタンがフェードで消える (US3-1)。
6. 2 の状態で下書きで登録し、`/admin/digests` から編集を開く → 「キーボード Advent Calendar 2026」で保存され、ボタンは出ない (US1-4)。
7. OS の「視差効果を減らす」を有効にして 2 を繰り返す → 動かずに差し替わる。
