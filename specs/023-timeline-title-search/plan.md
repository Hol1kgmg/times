# 実装計画

backend・API・サーバー関数は変えない。登録・編集画面の検索モーダル (specs/022) の外枠を `shared/ui` に移し、タイムラインから同じ外枠で読み込み済みの記事を探す。

## 検索モーダルの共通化 (FR-002・FR-010)

- `shared/ui/search-modal.tsx` に `SearchModal` を置く。中身は今の `RepostPicker` の `ModalDialog` から結果の件数表示までをそのまま移したもの (sr-only の見出し、閉じるボタン、入力欄、`<output>` の件数)。候補の一覧は `children` に `close` を渡して呼び出し側が描く。
  - 送信式 (`RepostPicker`): `onSubmit` と `searching` を渡すと、今と同じく検索ボタン・`required`・`pattern`・`maxLength` を付ける。
  - 入力ごと (タイムライン): `onInput` だけを渡すと、検索ボタンと入力の検証を付けず、打つたびに `onInput` を呼ぶ (FR-005)。検証を付けないのは、送信しない欄で空白だけの入力が赤枠になるのを避けるため。
- CSS は `repost-picker.module.css` から外枠と行の共通部分 (`modal`・`body`・`form`・`input`・`button`・`back`・`message`・`list`・`item`・`titleLine`・`title`・`meta`・`ellipsis`・`metaRest`・`srOnly`) を `shared/ui/search-modal.module.css` に移す。行の中身は呼び出し側が描くので、呼び出し側はこのモジュールのクラスを読み込んで使う。
  - 選べない行の見た目 (`blocked`) は、共通側のホバーの除外と色が同じ `.item` を見るので、`[data-blocked]` の属性にして共通側に置く。クラスを 2 つのモジュールに分けると、読み込み順で色の勝ち負けが変わるため。
  - 親の記事の行 (`parent`・`parentFavicon`) と選べない印 (`dot`) は再掲載だけのものなので `repost-picker.module.css` に残す。
- `RepostPicker` は `SearchModal` を使うように書き換えるだけで、文言・並び・判定は変えない。e2e (`digest-repost.spec.ts`) と Storybook (`repost-picker.stories.tsx`) はそのまま通ることを確かめる。

constitution IV の「複数ページで同じものが出るまで昇格させない」に対し、今回 2 画面目で同じ外枠を使うので shared に上げる。

## 検索 (`pages/digest-timeline/model/timeline.ts`)

- `findByTitle(digests: Digest[], q: string): TitleHit[]` を足す。`TitleHit` は `{ entryDate, url, title, category }`。
  - `q.trim()` が空なら `[]` (FR-004)。
  - 親の記事と子の記事の両方を見て、`concealed` の親は飛ばす (子は表示されるので見る) (FR-003)。
  - `title.toLowerCase().includes(q.trim().toLowerCase())` で当てる (FR-004)。
  - `digests` は古い順に積んでいるので、新しい日付の順に返す (FR-007)。
  - 毎回すべてを見直す。ponytail のコメントは付けない (読み込み済みは数百件で、`TimelineView` の全件描画の ponytail と同じ上限)。

## 画面 (`pages/digest-timeline/ui/`)

- `timeline-search.tsx` に `TimelineSearch({ digests, onPick })` を置く。`SearchModal` を `onInput` で開き、`findByTitle` の結果を `ListBox` に並べる。行はタイトル (favicon 付き)・URL・`カテゴリ · 日付`。件数は `resultText` で出す (US3)。
- 開くボタンは `TimelineView` の `.page` の先頭に置く。高さを取らない `position: sticky` の箱に入れ、日付のピルと同じ高さ (`top: calc(var(--header-offset) + var(--space-2))`) で右端に止める (FR-001)。見た目はアイコンボタンを、止まったピルと同じ透かして浮かせる面に載せる。アイコンは tabler の search を `shared/ui/icons/search.ts` に足し、`LineIcon` で描く。
- 検索に渡すのは `timeline.digests` だけで、`fetchPage` は渡さない (FR-006)。上下の読み足しで `digests` が増えれば、次に打った語から対象に入る (US2)。
- 候補を選んだとき (FR-008):
  1. 選んだ候補を state に置いて `close()` する。
  2. モーダルが外れたあとの `useEffect` で、`#date-<entryDate>` の中の `a[href="<url>"]` (`CSS.escape`) を探し、`focus({ preventScroll: true })` と `scrollIntoView({ block: "center" })` を呼ぶ。
  - モーダルが外れる前にフォーカスを移すと、FocusScope がモーダルの中へ引き戻す。外れたあとは、フォーカスが開くボタンへ戻されると上端の開くボタンへスクロールが引かれるので、戻される前 (rAF の前) の `useEffect` で移す。この順序はブラウザで確かめる。
  - 中央に寄せるのは、上端に止まる日付のピルと開くボタンに記事が隠れないようにするため。
- 候補を選ばずに閉じたときは何もしない。フォーカスは開くボタンへ戻り、ボタンは上端に止まっているので、スクロールは動かない (FR-009)。

## UI ルール

- `frontend-ui-design.md` の「透かして浮かせる面」の使いどころに、タイムラインの検索ボタンを足す。タイムラインの節に、検索ボタンを日付のピルと同じ高さで右端に止めることを足す。配置先の `.claude/rules/` ではなく、配置元の `packages/project/.apm/instructions/frontend-ui-design.instructions.md` を書き換えて `just apm` する。

## テスト

- Vitest (`timeline.test.ts`) で `findByTitle` を確かめる。
  - 大文字と小文字の違いを無視して部分一致で当たる。
  - 子の記事も当たり、非公開の親は当たらない。
  - 空白だけの語では何も返さない。
  - 新しい日付の順に返る。
  - `prependOlder`・`appendNewer` で足した Digest の記事も当たる (US2)。
- Vitest (`timeline-search.test.tsx`) と testing-library で、`TimelineSearch` を確かめる。
  - 開いた直後と入力を空にしたときは、件数も候補も出ない。
  - 当たらない語では「見つからなかったです」と出る。
  - 閉じるボタンでモーダルが消える。
  - 候補を選ぶと `onPick` が呼ばれる。
  - jsdom にない `getAnimations` は、テストの中で空の配列を返すようにする。
- 通信が起きないこと (FR-006・SC-002) は、`TimelineSearch` がサーバー関数を受け取らない作りで担保する。加えて、quickstart でブラウザのネットワークを見て確かめる。
- 選んだ記事への移動とフォーカス (FR-008)、閉じたあとのスクロール位置 (FR-009) は、jsdom ではスクロールを測れないので、ブラウザで確かめる (quickstart)。UI だけの変更なので e2e は足さない。

## Constitution Check

- I: spec → plan → tasks の順で進めている。
- II・III: API とサーバー関数は変えない。
- IV: 新しい依存はない。`ModalDialog`・`ListBox`・`resultText`・`LineIcon` を使う。shared への昇格は 2 画面目で同じ外枠を使うため (上記)。
- V: `findByTitle` の分岐と、モーダルの空・0 件・開閉を Vitest で押さえる。

research.md・data-model.md・contracts は、新しい API もデータもなく判断がこのファイルで足りるので作らない (specs/021・022 と同じ)。確かめる手順は quickstart.md に置く。
