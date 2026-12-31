---
name: frontend-ui-design
description: このリポジトリの frontend の見た目と動きの決まり (色・トークン・部品の型・文言・動き・キーボード・ダークモードと、画面ごとの決まり)。frontend/src の画面・部品・CSS Modules・Storybook を作る、直す、レビューするとき、見た目や UI の文言を決めるときは、書く前に必ず読む。backend やサーバー関数だけの変更では使わない。
---

# frontend UI デザインルール

参照: [Figma 基礎資料](https://www.figma.com/design/KIz51olPtwpG8lU3xObA8s/times?node-id=12-4)
値の正は `frontend/src/app/styles/global.css` のトークン。ここには値を書かない。

トップページ (`/`) の見た目をアプリ全体の型とする。ほかの画面とコンポーネントは仮実装なので見本にせず、作り直すときにこのルールへ寄せる。ただしシェル (`references/shell.md`) は、本実装の前にルールとして先に決めておく。

## 原則

- 有彩色はオレンジ 2 段だけ。ロゴ色 `--color-brand` はロゴ・bot アバター・`.dev`・アイコンに、操作色 `--color-accent` (`--color-brand` の別名。白地で 2.8:1 と AA 未達は承知のうえ、adr/frontend/0003) はリンク・選択中・ステータスに使う。地に敷くのは `--color-brand-faint` だけ (例外はホットトピックの HOT の吹き出し、Contributions Calendar のマスの濃淡、AI の判定とのズレの表のマスの濃淡、選択中のチェックボックスの箱) で、面としては強調面、行やセル (サイドバー・カレンダーの日付など) としてはホバー・選択中に `--color-selected` を通して使う。他の有彩色は使わない。例外は 2 つ。1 つはカテゴリの変更候補の状態 (Ready 緑・Stuck 黄・Done 紫・Skip グレー) で、カプセルと絞り込みのボタンにだけ `--color-state-*` を使い (AI の判定とのズレの表も同じ型で、右端に AI の判定の結果 (しきい値以上は緑、判定できずは黄、しきい値未満・一致はグレー)、左端に DB へ反映したか (反映済みは紫、反映できずは黄) を分けて出す。1 つの印にまとめると、反映した後に判定の結果が読めなくなるため。表の行ではアイコンだけの丸にし、名前は読み上げと `title` に入れる。一致だけは丸の枠と地を付けず、アイコンだけにする。しきい値未満と同じグレーなので、丸まで付けると見分けられず、対応の要らない行だから。左端は、反映を実行するまで幅だけ取って空けておき、実行したら順番を待つ行は破線の丸、反映中の行はスピナーにする。対象でない行には出さない)、地にはその色を薄めて敷く。状態を取り違えると公開中の記事を誤って変えるため、オレンジとも失敗の赤とも離し、アイコンと文字も必ず添える (文字を省くのは上の表の行だけ)。もう 1 つは `--color-danger` (赤) で、送信を断られて直す必要のある箇所の枠線とエラー文、トーストの失敗のアイコンにだけ使う。地には敷かない。橙はアクセントと見分けられず、エラーに気付けないため。追加した記事のリンク先が見つからない (404 / 410) 知らせは、カードの枠線を `--color-danger` にし、タイトルの位置に「404 Not Found」と `--color-text-muted` で出す (タイトルが入っていれば下のメタ情報の行に出す)。保存は止めないが、リンク切れのまま載せないよう一覧で気付かせるため。文まで赤くしないのは、枠で気付けて、保存を止めるエラーの文と見分けるため。URL を直したら (`#` 以降だけの違いは除く) 赤枠をすぐ外し、結果が届くまでドメインの位置に「リンク先を確認中」と出す。直す前の結果を、直した URL のものと読み違えないようにするため。
- 状態は枠線・背景の濃淡・小さな影・アクセント色だけで表す。グラデーション、強い影、波線などの装飾は使わない。
- 色の変化 (アクセント色・濃淡) はホバー中・押し続けている間の表現にだけ使う。ホバーの見た目は `:hover` ではなく `[data-hovered]` に付け、属性は React Aria Components の部品 (`Button` / `Link`、ルート内のリンクは `RouterLink`) が出す。部品にない要素だけ `useHovered` で出す。`:hover` も `@media (hover: hover)` もタッチ付きの PC ではタップで付いて残るので、操作ごとにタッチを除く react-aria の `useHover` で判定する (adr/frontend/0007)。
- 操作領域 (入力欄・ボタン) は角丸で区切り、本文や一覧と見た目で区別する。
- 押す対象の位置を操作の途中で動かさない。中身で高さや幅が変わる面は、いちばん大きい場合の大きさを普段から取っておく。押そうとした先がずれて押し間違えるため。
- 押せない要素は種類を問わず、文字を `--color-text-faint` にしてカーソルを `not-allowed` にする。
- 狭い画面では中身を縮め続けず、読めなくなる前に列を減らす。
- 押した先で何が出るか分からない操作は置かない。行き先が画面にあるなら、その行き先 (年表示の月の枠など) を直接押させる。
- 色・影・角丸・余白はトークンで指定する。CSS Modules に生の値を書かない。
- 余白は 4 の倍数。画面パディングとセクション間は `--space-4`、カード内は `--space-2` 〜 `--space-3`。
- 文言はくだけた丁寧語にする。業務アプリやサービス紹介の硬さを出さないため。
  - 肯定はい抜きの「〜してます」「〜してる」を使ってよい。
  - 否定と失敗は「〜ません」「〜ませんでした」にし、「〜ないです」「〜なかったです」は使わない。否定まで崩すと幼く、言い訳がましく読めるため。
  - 「〜することができません」のような回り道の言い方はせず、「〜できません」と短く書く。
  - 状態だけを伝える短い表示 (一覧のメタ情報など) は、文にせず体言で止めてよい (「近い記事なし」)。

## 面と部品の型

トップで決めた形を全画面で使う。

- **通常面**: `--color-bg` の地。面どうしの切り替えは色と 1px 線 (`--color-border`) だけで行う。
- **強調面**: `--color-brand-faint` の地。1 画面に 1 つまで、その画面の主役の面にだけ敷く (トップならヒーロー)。この上では `--color-text-faint` が 4.5:1 を切るので、文字は `--color-text-muted` 以上にする。
- **浮かせたカード**: `--color-surface` の地 + 境界線 + `--radius-panel` + `--shadow-raised`。主役の内容を強調面から浮かせるときに使う。帯は付けない。
- **透かして浮かせる面**: 半透明の地 `--color-surface-floating` + `--backdrop-floating` + `--shadow-floating`、境界線なし。本文の上に重なって追従する面 (モバイルヘッダー、タイムラインで上端に止まった日付のピル、タイムラインの検索ボタン) にだけ使う。
- **枠のグリッド**: 1 つずつ境界線 + `--radius-control` の枠に入れ、幅に合わせて折り返すグリッドに並べる。枠ごと押せるときは、見出しのボタンの当たり判定を `::after` で枠全体に広げ、ホバー中は枠線を `--color-accent` にする。見出しは button の中に入れられないため。
- **ボタン**: `--color-surface-raised` の地 + 境界線 + `--radius-control` + `--shadow-menu`、文字は `.t-body` の `--color-text`。押せないときは押せない入力欄と同じ `--color-field-disabled` の地にして影を消す (文字とカーソルは原則の押せない形)。枠やカードと同じ見た目だと押せるか分からず、押せないボタンが押せるボタンと並んだときに影の有無だけでは見分けられないため。
- **アイコンボタン**: 日付の線や記事行に添えるアイコンだけのボタン (コピー・AI のトグル・AI のアイコン) は、`global.css` の `.icon-button` を `composes` する。地も枠も持たず `--color-text-muted`、ホバーとフォーカスで `--color-accent` にする。ボタンの型の地と影を付けると、日付の線や本文の中で目立ちすぎるため。開くカードを持つもの (AI のアイコン) は、開いている間も選択中として `--color-accent` にする。ホバーできない環境では、どの行のカードが開いているか分からなくなるため。
- **入力欄**: 付属するボタン (カレンダーなど) は同じ角丸の枠の中に入れ、1px 線で区切る。状態は外枠に出し、フォーカス中は `--color-accent`、断られたら `--color-danger` にする。押せないときは枠の地を `--color-field-disabled` にし、枠の中の押せないボタンは地を透明にする。文字を薄くするだけでは白い地のまま押せそうに見え、ボタンだけ `--color-surface` の地で残ると沈んだ枠の中で浮くため。テキスト入力は素の `<input>` にする。React Aria Components の `TextField` はブラウザの入力ミスの吹き出しを止めるため (adr/frontend/0009)。
- **選択の型**: 選択中とホバーは同じ地 (`--color-selected`) と `--color-accent` の文字にし、選択中だけ文字を 600 にして見分ける (サイドバー、日付)。
- **チェックボックス**: 選択中と一部だけ選択中は、箱を `--color-accent` で塗り、中の印を `--color-on-brand` にする。未選択は `--color-surface` の地 + 境界線で、ホバー中は枠線だけを `--color-accent` にする。箱が小さく、枠線と印の色だけでは、選択中の行の薄い地の上で選んだものを見分けにくいため。
- **確率のヒートマップ** (AI の判定とのズレの表): マスの地は Contributions Calendar と同じ色にし、0% の `--color-bg` から 25% ごとに `--color-activity-1` 〜 `-4` を通るようになめらかにつなぐ。0% を `--color-activity-0` にしないのは、低いマスを背景になじませるため。数字は、73% までは `--color-heat-text-low`、超えたら `--color-heat-text-high` にする。ダークでは地が暗い色から明るい色へ変わり、1 色では 4.5:1 を切るため。今のカテゴリは `--color-accent` の 2px の枠、AI の判定は太字で示し、読み上げにも言葉で入れる。濃淡だけでは、確率の低いマスにある今のカテゴリを見つけられないため。枠と地の間には `--color-bg` の 2px の隙間を空ける。確率が高いと地が枠と同じ橙になり、枠が見えなくなるため。
- **選べない理由**: 見た目は小さな印 (`--color-brand` のドットなど) だけにし、理由の言葉は読み上げ用のラベルに入れる。一覧の中に説明文を並べない。ラベルを部品が作るとき (React Aria Components の `Calendar`) は、部品の「選べない」の読み上げで代える。
- **アイコン**: animate-ui の単色アイコン (`--color-brand`)。例外は言語やフレームワーク、外部の AI サービスを示すロゴで、汎用のアイコンでは見分けられないので、その形を `--color-brand` の単色で描く。言語とフレームワークは simple-icons (`icons/brand.tsx`)、AI サービスは simple-icons にない社があるので LobeHub の icons (`icons/ai-brand.tsx`) から写す。ブランド色は使わない。
- **モーダル**: `shared/ui/modal` の `ModalDialog` (React Aria Components の `ModalOverlay` + `Modal` + `Dialog`)。本体は浮かせたカードの型 (`global.css` の `.modal` を `composes` する)、背景は `--backdrop-floating` でぼかすだけで暗くしない。ボタンと Esc に加え、外側のクリックでも閉じる (`ModalDialog` と `useModal` の既定)。例外は打ちかけの入力を失うと困るモーダル (記事の編集) で、`closeOnOutside={false}` で外側のクリックでは閉じない。誤って閉じて直した中身が消えないようにするため。検索語のように打ち直せば済む入力は、失って困るものに数えない。日付ピッカーは `<dialog>` の `showModal()` と `useModal` のまま (adr/frontend/0009) で、閉じるボタンも置かない。
- **トースト**: 保存・ログアウトなど、送った操作への backend の応答 (成功・失敗) は `shared/ui/toast` の `toast.success` / `toast.error` だけで伝え、画面のヘッダーなどに文を出さない。出し入れで画面の高さが変わり、押そうとした先がずれるため。どの行・どの欄がだめだったかは、その場所の印 (行の枠線・入力欄の外枠) で示し、トーストは直し方だけを書く。見た目は浮かせたカードの型で右下 (狭い画面では下端いっぱい) に出し、文の先頭に、成功はチェックだけ (`--color-brand`)、失敗は丸に ! (`--color-danger`) のアイコンを置き、失敗は枠線も `--color-danger` にする。枠の色だけでは成功と失敗を見分けにくく、両方を丸で囲むと形も似るため。失敗に × を使わないのは、閉じるボタンと見分けるため。成功は 5 秒で消え、× を置かない。失敗は自動では消さず × で閉じる。コピーの「コピーしました」は押したボタンの上に出す今の形のまま (トーストにしない)。押した場所で結果が分かるため。
- **長い一覧の折りたたみ**: 内部スクロールは使わない (入れ子のスクロールは操作しづらい)。高さで切って下端をフェードさせ、展開ボタンを出す。
- **ホバー前提の補助**: ホバーで出るもの (プレビュー、その案内) を置くか、隠しておくものを最初から出すかは `@media (--hover)` で決める。出すきっかけは `[data-hovered]` (原則のホバーの見た目と同じ) で見る。`any-hover` は主な入力がタッチの端末でも一致し、静止画で出すべきものが隠れたままになるので使わない。

## 動き

画面に固有の動き (トップのフェード、HOT の吹き出し、ロゴ、モバイルヘッダー) は `references/` の各ファイルに書く。ここには全画面で共通の型だけを置く。

### 原則

- 時間は変化の大きさで 3 段に分ける: 押したときの反応 0.1s < 開閉・フェード 0.2s < 中身の入れ替え 0.3s。どれも ease-out。
- 動きで場所の関係を示す。同じ並びの中の前後への送りは向きに合わせて縦に滑らせ (次は上へ、前は下へ)、階層の出入り (一覧 ⇄ 詳細) は横に滑らせ (入るときは左へ、戻るときは右へ)、切り替えの前後で同じものを指す要素 (数字・見出し) は消して出し直さず移動させる。
- 動く中身は自分の面の外にはみ出させず、面の中で切る。例外は面の外から来ること自体に意味がある移動だけ。
- 動いている間は操作を受けない (カーソル `not-allowed`、文字選択もさせない)。途中で押されると状態がずれるため。
- ホバーなどの一時的な状態は、動き出す前に落とす。ホバーの見た目のまま撮られると、そのまま伸び縮みするため。
- 動かす要素を絞る。view transition の名前を全部に付けると、撮るだけで固まるため。
- 消える側の動きも最後まで見せる。要素を外すのはアニメーションが終わってから。
- `prefers-reduced-motion: reduce` では transition、`:active` の拡大、view transition をすべて止める。新しく動きを足すときは同じ CSS Modules に止める指定も書く。

### 型

- **押したときの反応**: `:active` (React Aria Components の部品では `[data-pressed]`) の小さな拡大 (`transform`)。拡大率は面が大きいほど控えめにする。ブラウザ既定のタップハイライト (灰色) は `global.css` で `a, button` から一括で消す。トークン外の色で、状態の型から外れるため。
- **アイコン**: 枠や行のホバーで 1 回だけ動かす。動かし続けない。
- **開閉**: React Aria Components の `Disclosure` + `DisclosurePanel` で、`height: var(--disclosure-panel-height)` を補間する。シェブロンは同じ時間で回す。`<details>` は閉じる側をアニメーションできないので使わない。例外はモバイルヘッダーで、`DisclosurePanel` の `hidden="until-found"` はページ内検索でメニューを開いて本文を `inert` にしてしまうので、自前の `aria-expanded` のまま。
- **モーダル**: フェードと小さな縮小からの戻り (`[data-entering]` / `[data-exiting]`)。`ModalDialog` も `useModal` も、`onClose` はフェードアウトの後に呼ばれる。
- **中身の入れ替え**: 同じ面の中で中身を入れ替えるとき (カレンダーの月送り、年と月の切り替え) は React の `<ViewTransition>` を使う。

## キーボード

- 並んだ選択肢 (グリッドなど) は WAI-ARIA の標準に合わせる。Tab で止まるのはグループに 1 つ (選択中、なければいちばん意味のあるもの) だけで、中は矢印キーで移る。選べないものにも矢印キーでは止まり、選べないことを読み上げる (adr/frontend/0008)。
- 状態と振る舞いを持つ部品は、React Aria Components にある部品なら自前で書かずにそれを使う。状態の見た目は部品が付ける `[data-hovered]` / `[data-pressed]` / `[data-selected]` / `[data-unavailable]` などに付ける (adr/frontend/0008)。
- モーダルや一覧を開いたときは、選択中の要素 (なければいちばん意味のある要素) にフォーカスする。先頭のボタンに置いたままにしない。
- React Aria Components の部品のフォーカスの枠は、部品が付ける `[data-focus-visible]` のときだけ出す (`global.css` で一括)。部品はホバーや開閉でもフォーカスを移し、ブラウザの `:focus-visible` はそれをキーボード操作と見なして枠を出すため。

## トークン対応表

| 用途 | トークン |
|---|---|
| 主テキスト (タイトル・本文・操作ラベル) | `--color-text` |
| カード本文・説明文 | `--color-text-secondary` |
| 見出しラベル・プレースホルダー | `--color-text-muted` |
| メタ情報・補助ラベル | `--color-text-faint` |
| 境界線 | `--color-border` |
| 通常面の地 | `--color-bg` |
| カード・枠の地 | `--color-surface` |
| 押せるボタンの地 | `--color-surface-raised` |
| セカンダリ操作の背景 (ログアウト等) | `--color-fill-subtle` |
| 帯・薄い面 (注記ボックス等) | `--color-fill-faint` |
| 押せない入力欄の枠・押せないボタンの地 | `--color-field-disabled` |
| 非公開の Digest の枠の地 / 文字 (Digest の一覧) | `--color-private` / `--color-private-text` |
| ロゴ・bot アバター・`.dev`・アイコン | `--color-brand` |
| 橙の地に載せる文字と印 (HOT の吹き出し・選択中のチェックボックス) | `--color-on-brand` |
| 強調面の地 | `--color-brand-faint` |
| 行・セルのホバー・選択中の地 | `--color-selected` |
| Contributions Calendar のマスの濃さ (記事数の 5 段) と、確率のヒートマップの地 | `--color-activity-0` 〜 `--color-activity-4` |
| Contributions Calendar の公開範囲の地 | `--color-activity-range` |
| 確率のヒートマップの、73% までの数字 / 73% を超えた数字 | `--color-heat-text-low` / `--color-heat-text-high` |
| リンク・選択中 | `--color-accent` |
| 直す必要のある箇所とリンク先が見つからない記事のカードの枠線・エラー文・トーストの失敗のアイコン | `--color-danger` |
| カテゴリの変更候補の状態と、AI の判定とのズレの表の印 (カプセル・印・絞り込みのボタン) | `--color-state-ready` / `-blocked` / `-applied` / `-dismissed` |
| 稼働・接続を示すドット | `--color-status` (`--color-accent` の別名) |
| サイドバー背景 / ホバー・選択中 | `--color-sidebar-bg` / `--color-sidebar-active` |
| サイドバー文字 / 補助文字 | `--color-sidebar-text` / `--color-sidebar-text-muted` |
| 浮かせたカード | `--shadow-raised` |
| ドロップダウンメニュー・押せるボタン | `--shadow-menu` |
| モバイルヘッダー・止まった日付のピル・タイムラインの検索ボタン (透かして浮かせる面) | `--color-surface-floating` + `--shadow-floating` + `--backdrop-floating` |
| 小さなカード (記事プレビュー等) | `--radius-card` |
| 入力欄・ボタン・枠・メニュー | `--radius-control` |
| 浮かせたカード・大枠パネル | `--radius-panel` |

## タイポグラフィ

フォントは Klee One (body で指定済み)。用途別に `global.css` のクラスを使う。CSS Modules からは `composes: t-title from global;` で取り込む。

記事タイトル・プレビュー・入力欄など、データ由来の文字を出す要素には `font-family: var(--font-dynamic);` を付ける。body の既定はトップとシェルのソース中の固定文字だけを含むサブセットで、それ以外の字は端末のフォントになる (adr/frontend/0005)。トップ以外の画面は、ページの一番外側に `font-family: var(--font-dynamic);` を付ける。

| 用途 | クラス | サイズ / ウェイト |
|---|---|---|
| 日付見出し | `.t-date` | 18px / 600 |
| カテゴリ見出し | `.t-label` | 14px / 600 |
| 記事タイトル | `.t-title` | 16px / 400 / line-height 24px |
| カード本文 | `.t-body` | 13px / 400 / line-height 1.5 |
| メタ (ドメイン・時刻) | `.t-meta` | 11px |

複数ページで同じ複合ブロック (見出し + メタなど) が出るまで React コンポーネントには昇格させない。

## ロゴ

- `docs/logo.svg` が元データで、`shared/ui/logo.tsx` はその写し (オレンジのタイル + 白 `Z` + 黄ドット + Arial Rounded のワードマーク `z_times.dev`)。コンセプトと要件は adr/frontend/0004。
- 元 SVG のアニメーション (文字の傾き、`.dev` の落下、ベル、ドット) はサイドバーの `variant="hover"` でだけ再生する。普段はアイコンだけで、アイコンのホバー中に文字をフェードインさせる。ホバーできない環境 (タッチ) では記事プレビューと同じくホバー前提の補助として扱い、アニメーションを付けず文字まで静止画で出す。
- トップのヒーローのロゴ (`variant="hero"`) は静止画で、見出しにしない。favicon は `public/favicon.svg` (アイコン部分のみ)。

## ダークモード

- `prefers-color-scheme: dark` で `global.css` のトークンの値だけを差し替える。CSS Modules で色を分岐しない。
- 地は真っ黒にせず、グレー寄りの 3 段を重ねる: 地・強調面 `--color-bg` < 帯 `--color-fill-faint` < カード `--color-surface`。黒に近いと面の差が消えて 1 枚に見えるため。
- `--color-text-faint` は、文字を置く面でいちばん明るい `--color-surface` の上で 4.5:1 を満たす値にする。`--color-fill-subtle` はそれより明るく 4.5:1 を切るので、faint の文字を置かない。
- 押せない入力欄の地 `--color-field-disabled` は `--color-fill-faint` の別名にする (ライトでは `--color-fill-subtle`)。`--color-fill-subtle` は faint の文字を置けず、`--color-surface` より明るいので押せない欄が浮いて見えるため。ライトでは faint の文字が 4.5:1 を切るが、押せない部品は WCAG のコントラストの対象外なので許容する。
- 強調面は地と同じ色にし (`--color-brand-faint` を `--color-bg` の別名にする)、1px 線だけで区切る。暗い地で橙を薄めると泥色になり、グレーを敷くとカードが沈むため。
- サイドバーは帯と同じ `--color-fill-faint` の地にし、ライトと同じく右端の 1px 線で区切る。ホバー・選択中の地 `--color-selected` は `--color-fill-subtle` の別名にする (ライトでは `--color-brand-faint`)。`--color-brand-faint` (= `--color-bg`) はサイドバーやカードの地より暗く、選択中が沈むため。
- 押せるボタンの地 `--color-surface-raised` は `--color-fill-subtle` の別名にする (ライトでは `--color-surface`)。暗い地では影がほぼ見えず、カードと見分けられないため。押せないボタンは faint の文字を置くので、押せない入力欄と同じ `--color-field-disabled` にする。

## 画面ごとの決まり

触る画面のファイルだけを読む。

| ファイル | 読むとき |
|---|---|
| [references/home.md](references/home.md) | トップページ (`pages/home`、Contributions Calendar を含む) |
| [references/digest-post.md](references/digest-post.md) | Digest の投稿 (`shared/ui/digest-post`)。トップ・タイムライン・編集のプレビューの記事行、日付のピル、HOT、再掲載、AI のアイコン |
| [references/digest-editor.md](references/digest-editor.md) | Digest の登録・編集 (`pages/digest-editor`) と日付ピッカー |
| [references/not-found.md](references/not-found.md) | 404 (`pages/not-found`) |
| [references/shell.md](references/shell.md) | サイドバー・モバイルヘッダー (`app/layout`) |
