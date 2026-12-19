# Research: 記事タイトルの候補の切り替え

## R1. 候補をどこで決めるか

- **Decision**: `parseLinkPreview` が `altTitle` を返す。`og:title` があり、`<title>` から末尾の `/\s*[-|–—:]\s*<og:site_name>\s*$/` を取り除いて前後の空白を除いたものが、空でなく `og:title` (trim 後) と違うときだけ、その文字列を入れる。それ以外は `null`。
- **Rationale**: HTML を持っているのは解析の段だけで、比較を 1 か所に閉じられる。純粋関数なので Vitest で境界を押さえられる。`og:title` がないときは今も `<title>` をタイトルにしているので、候補は要らない。
- **Alternatives considered**:
  - `pageTitle` を生のまま返して編集画面で比べる: 比較が画面側に散り、公開側のキャッシュにも生の文字列が乗るだけで使わない。
  - サイト名がないときに区切り以降を推測で削る: 「サイト名 | 記事名」の順のサイトで記事名を消すおそれがある (spec Edge Cases)。

## R2. キャッシュ

- **Decision**: プレビューのキャッシュキーを `preview/v5/` に上げる。`linkPreview` の Zod スキーマに `altTitle: z.string().nullable()` を足す。
- **Rationale**: 旧キャッシュは `altTitle` を持たず、スキーマの検証で落ちるか候補なしになる。既存の v4 も同じ理由でキーを上げている。
- **Alternatives considered**: `altTitle` を optional にして旧キャッシュを読む: 最大 1 日 (TTL) 候補が出ない記事が混ざり、確かめにくい。

## R3. YouTube

- **Decision**: `loadYouTube` は `altTitle: null` を返す。
- **Rationale**: YouTube は oEmbed のタイトルにチャンネル名を付けた別の形 (`draftTitle`) で、`<title>` を読んでいない。

## R4. 候補の持ち方と入れ替え

- **Decision**: `Link` に `alternate?: { title: string; translation: string | null }` (原文と訳) を足す。入れ替え `swapTitle` は、今の `{ initial.title, translated ? title : null }` と候補を交換し、`title` は訳があれば訳、`initial.title` は候補の原文、`translated` は訳の有無にする。
- **Rationale**: 今の `Link` は原文を `initial.title`、出す文を `title` に持ち、「変更を戻す」は原文に戻す。候補も同じ形で持てば、入れ替えた後の「変更を戻す」も選んだ方の原文に戻る。保存 (`toNewDigest`) は `title` だけを送るので、候補は送られない (FR-009)。
- **Alternatives considered**: 2 つを配列と添字で持つ: 今の `title` / `initial` と二重持ちになり、手で直したときの整合を取る場所が増える。

## R5. 候補を捨てる契機

- **Decision**: `editLink` は、タイトルか URL が変わったら `alternate` を捨てる。`updateDraft` (WebMCP のエージェントの書き換え) もタイトルを渡されたら捨てる。「変更を戻す」(`revert`) は残す。
- **Rationale**: 手で直した文を入れ替えで失わないため (FR-008)。URL を変えたら候補は別のページのものになる。`revert` は手直しではない。

## R6. 保存の成功

- **Decision**: 何も足さない。
- **Rationale**: 保存に成功するとサーバー関数が redirect を投げ、登録は `/` か `/admin/digests`、編集は `/admin/digests` へ移る。画面ごと state が消えるので候補も残らない。失敗時は state がそのままで、候補とボタンが残る (FR-010)。保存の成功でボタンがフェードで消える様子は、画面を移るので見えない。

## R7. ボタンの位置

- **Decision**: 行の中で、タイトルの列 (`.text`) の後ろ、`action` とメニューの前に置く。
- **Rationale**: タイトルの直後に置くと、入れ替えでタイトルの長さが変わるたびにボタンが動き、続けて押せない (UI ルール「押す対象を動かさない」)。行の右の列なら位置が変わらない。候補がない行では列を取らない (ボタンが消えると右の操作が寄るが、押した直後ではなく、手直しを確定した後なので許容する)。

## R8. 縦の入れ替えの動き

- **Decision**: タイトルの文字を `key={title}` の `<ViewTransition>` で包み、押したときは `startTransition` + `addTransitionType("title-switch")` で入れ替える。旧は上へ抜け、新は下から入る (0.3s ease-out)。面の外にはみ出さないよう、`::view-transition-image-pair()` に `overflow: clip` を付ける。動いている間はカーソル `not-allowed`・文字選択なし。`prefers-reduced-motion: reduce` と View Transition API のないブラウザでは、そのまま差し替える。
- **Rationale**: UI ルールの「中身の入れ替えは React の `<ViewTransition>`」に従う。同じ並びの前後の送りは縦。入れ子のグループ (`view-transition-group: contain`) は Chrome 140 以降だけで、Firefox・Safari は未対応 (MDN BCD `css.properties.view-transition-group`)。`image-pair` で切れば入れ子に頼らない。`startViewTransition` は Chrome 111 / Firefox 144 / Safari 18 から (`api.Document.startViewTransition`)。
- **要確認 (実装時)**: `image-pair` の `overflow: clip` で、行の折り返しの高さが変わるときも切れるか。切れなければ、Chrome は `view-transition-group: contain` を足し、ほかは高さの補間だけにする。
- **Alternatives considered**: 2 つのタイトルを縦に重ねて `translateY` で送る: 長さの違う 2 つの文が折り返すと高さが合わず、重ねた分の高さを普段から取ることになる。
- 根拠: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/view-transition-group 、https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition

## R9. ボタンが消えるフェード

- **Decision**: 行は「直前の描画で候補があったか」を state に持ち、候補が消えたら `data-leaving` で 0.2s フェードし、`onAnimationEnd` で外す。`prefers-reduced-motion: reduce` ではすぐ外す。
- **Rationale**: UI ルール「消える側の動きも最後まで見せる。要素を外すのはアニメーションが終わってから」。View Transition で撮ると、手直しのダイアログを閉じる更新ごと止まるので使わない。

## R10. アイコン

- **Decision**: animate-ui の `refresh-cw` を `shared/ui/icons/refresh-cw.tsx` に写し、押すたびに 1 回だけ回す。色は `.icon-button` の `--color-text-muted` (ホバーとフォーカスで `--color-accent`)。
- **Rationale**: UI ルールの「アイコンボタン」の型 (行に添えるアイコンだけのボタン)。既存の `repeat.tsx` は四角い矢印で、依頼の「2 つの矢印が円を描く」形でない。

## R11. 翻訳

- **Decision**: `add-url.ts` の `load` で、タイトルと候補の `autoTranslate` を `Promise.all` で並べる。候補の翻訳だけが失敗したら `translation: null` にする。セッション切れは今と同じく再送出する。
- **Rationale**: 待ち時間を延ばさない (SC-003)。候補の訳が失敗しても、タイトルの追加は止めない (FR-007)。
