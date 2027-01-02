# Research: AI のカテゴリ判定との比較とまとめて反映

Cloudflare の制限は 2026-12-31 に公式ドキュメントで確かめた。

## R1. 期間の記事の読み方

- **Decision**: サーバー関数は 1 回に 1 ページ (50 件) を返し、`next` がある間ブラウザから続けて呼ぶ。画面の期間は両端を含み、API の `after`・`before` は含まないので、サーバー関数で 1 日ずつ広げる。
- **Rationale**: 1 回の呼び出しで backend へ送れる数に上限がある (Free で 50、[Workers の制限](https://developers.cloudflare.com/workers/platform/limits/))。まとめて読むと、記事の多い期間で上限に近づく。
- **Alternatives considered**: 1 回のサーバー関数で全ページを読む: ブラウザのコードは減るが、上限と待ち時間が記事の数で決まる。却下。

## R2. 1 回に判定する件数と間隔

- **Decision**: 10 件を並行して判定し、次の 10 件は、前の 10 件を送ってから 1.5 秒以上空けて送る (1 分に最大 400 件)。間隔は `category-check-page.tsx` で空ける。
- **Rationale**: clef の上限は 1 分に 500 回 ([Workers AI の制限](https://developers.cloudflare.com/workers-ai/platform/limits/))。応答は中央値で約 0.2 秒 ([発表の計測](https://developers.cloudflare.com/changelog/post/2026-10-01-clef-workers-ai/)) なので、終わるたびに次を送ると上限を超える。残りの 100 回は登録時の推定に空けておく。10 件なら、中止を押してから止まるまでも短い。
- **Alternatives considered**: 間隔を空けず、断られた記事を「判定できず」にする: 記事の多い期間ほど失敗が増え、まとめの割合が偏る。却下。
- 50 件をまとめる: 中止と進み具合が粗くなり、途中で失敗したときに捨てる判定も増える。却下。

## R3. 判定の失敗の分け方

- **Decision**: 記事ごとの失敗 (AI のエラー、答えの形の違い) は `failed` で返し、残りを続ける。無料枠を使い切ったエラー (3036) だけは、サーバー関数を失敗させて判定を止める。ローカルのように AI がないときは、すべて `failed` にする。
- **Rationale**: 無料枠が尽きた後の判定はすべて失敗する ([Workers AI のエラー](https://developers.cloudflare.com/workers-ai/platform/errors/))。続けると残りが「判定できず」になり、最初から判定し直して枠をまた使う。止めれば、枠が戻る 00:00 UTC の後に、画面を開いたまま続きから判定できる。
- **未確認**: binding の例外にエラー番号がどう入るかは、ドキュメントに書かれていない。メッセージに `3036` か、ドキュメントにある文言 `daily free allocation` を含むかで見分ける。違っていても「判定できず」になるだけで、記事は変わらない。
- **Alternatives considered**: 10 件すべて失敗したら止める: 端数の 1 件が何度やっても失敗する記事だと、続きを押すたびに止まる。却下。
- 無料枠で判定できる件数は、基準の文が約 1,000 字なので 1 日に 300〜400 件ほどと見積もる。計測はしていないので、本番で 1 か月分を判定したときに使用量を見る。

## R4. 1 回に反映する件数

- **Decision**: 10 件ずつ、前の応答を待って送る。応答の `entryDates` が空でなければ `purgeDigestCaches` に渡す。
- **Rationale**: backend は記事ごとに 1 トランザクションで変える。API の上限の 100 件をまとめて送ると、応答が失われたときに結果の分からない記事が増える。10 件なら進み具合も出せる。やり直しは成功として返る (b4fbce1)。

## R5. CSV

- **Decision**: ブラウザで作り、`Blob` と `<a download>` で保存する。先頭に BOM を付け、改行は CRLF、すべての値を引用符で囲む。`=` `+` `-` `@` タブ 復帰 で始まるタイトルには、先頭に `'` を付ける。
- **Rationale**: 結果はブラウザにしかない。BOM がないと、Excel が UTF-8 と判断せず文字化けする。数式の対策は [OWASP の CSV Injection](https://owasp.org/www-community/attacks/CSV_Injection) に従う。
- 列は [data-model.md](./data-model.md) に置く。

## R6. 画面の置き場所と最初の期間

- **Decision**: `/admin/articles/category-check` に置き、管理者のガードがある `_admin` の下にする。メニューでは「カテゴリの見直し」のすぐ下。最初の期間は日本時間の今日までの 1 か月で、ルートの loader で決める。
- **Rationale**: 変更候補のページと同じ、記事のカテゴリを扱う画面のため。期間を部品の中で決めると、日付をまたぐときにサーバーとブラウザの描画が食い違う。
- WebMCP の移動先には入れない。書き込みのある画面で、移動先の説明の字数も上限に届いている (adr/frontend/0014)。

## R7. 登録時の推定との共有

- **Decision**: `category-suggestion.server.ts` から、clef を呼んで答えを返すところを切り出し、登録時の推定とこの機能の両方で使う。モデル・基準・渡す項目 (URL とタイトル) を 1 か所に置く。
- **Rationale**: FR-004。写しを作ると、基準を直したときにこの画面の数字が登録時の推定を表さなくなる。
- 答えは 7 カテゴリすべての確率がそろっているかを確かめる。欠けると、まとめと CSV の計算が静かにずれる。
