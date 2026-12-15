# Research: /ask から離れても ask AI を続けて動かす

## R1: 状態の持ち方

- **Decision**: `pages/ask/model/ask-store.ts` にモジュールのストア (値 1 つ + 購読者の Set) を置き、React からは `useSyncExternalStore` で読む。依存は足さない。
- **Rationale**: ページをまたいで持つ値は「ask AI の状態・待っている問い・やりとりの並び・履歴の設定」の 1 まとまりだけで、派生や複数の atom が要らない。`useSyncExternalStore` は `ask-page.tsx` で既に使っている。
- **Alternatives considered**: jotai (相談で見送り。持つ値が 1 つで、派生がなく、処理そのものはどちらでも普通のモジュールに書くため。ページをまたぐ状態が 2〜3 個に増えたら見直す)。React Context をシェルに置く (シェルの描画のたびに中身を渡し直すことになり、ask のためだけに `_shell` を触る)。

## R2: ストアの置き場所 (FSD)

- **Decision**: ストアは `pages/ask` のスライスに置き、`pages/ask/index.ts` から `useAskRunning` だけを公開する。サイドバー (`app/layout/sidebar.tsx`) はそれを import する。
- **Rationale**: FSD では上の層 (app) が下の層 (pages) の公開 API を import してよい。処理は `/ask` の model (`ask`・`history`) に依存するので、`shared` へ下ろすと ask の中身ごと下ろすことになる。
- **Alternatives considered**: `shared/lib` に置く (ask の model を shared に移す必要がある)。`entities/ask` を新しく作る (使うのは /ask とサイドバーだけで、層を増やすほどではない)。

## R3: ストアへ移すものと、画面に残すもの

- **Decision**: ストアへ移す: `AskState`、待っている問い (`pending`)、やりとりの並び (`exchanges`)、`persist`、`dropOldest`、`PromptSession` (base と作りかけ)、止めるための `AbortController`、`send` / `stop` / `remove` / `clear` / `setDropOldest` / `download`。画面に残す: 入力欄の文・確かめのモーダル・見ている ID と戻り先・「新しく探す」のフォーカス・止めた直後のやりとり (`leftDetail`)。
- **Rationale**: 離れても続くべきものは AI と履歴の状態で、画面の一時的な状態は離れたら捨ててよい。入力欄の打ちかけの文は spec の対象外。
- **Alternatives considered**: 入力欄の文もストアへ移す (spec にない。YAGNI)。

## R4: 履歴の読み込みと SSR

- **Decision**: サーバーの描画では「読む前」(`persist: "loading"`、空の並び) を返す (`getServerSnapshot`)。ブラウザでは `/ask` を開くたび (`AskPage` の effect) と、履歴を書く直前に localStorage を読み、残した分はそれに合わせ、ストアにだけある残せなかった行は残す (`withStored`)。ページの中だけで持つと決めた後は読み直さない。今の「hydration の後に `key` を変えて作り直す」作りはやめる。
- **Rationale**: 離れている間に出た答えは書いてあるので、読み直しても消えない。読み直さないと、別のタブで残した分を古い並びで上書きして消す。保存に失敗しても前に残せた分は消さない (025 は失敗したら空にしていたが、ストアが残せた分を持つので、消したやりとりだけを抜いて書き直せる)。サーバーではブラウザの保存を読めない。
- **Alternatives considered**: 最初の 1 回だけ読む (別のタブの分を上書きする)。`storage` イベントでその場で同期する (spec の対象外)。

## R5: AI が使えるかの確認と PromptSession の片付け

- **Decision**: 使えるかの確認 (`promptAvailability`) は、`/ask` を開いたときに、問いを待っていなければ毎回行う。base の `PromptSession` は、問いが終わった時点で `/ask` を見ていなければ片付け、`/ask` から離れた時点で問いを待っていなければ片付ける。
- **Rationale**: 今は画面を外すときに片付けている。離れても持ち続けると、タイムラインを読んでいる間も AI のセッションがメモリに残る。別のタブでモデルを入れたときのため、確認は開くたびに行う (今と同じ)。
- **Alternatives considered**: タブを開いている間ずっと持つ (作り直しの待ちはなくなるが、見ていない間もメモリを使う)。

## R6: `/ask` を見ているかの判定とトースト

- **Decision**: `AskPage` が描かれている間は「見ている」と数える (effect で増やし、片付けで減らす)。問いが終わった時点で 0 なら、成功は `toast.success`、失敗は `toast.error` を呼ぶ。止めたときは出さない。どの文を出すかは純粋な関数 (`settledNotice`) にして Vitest で押さえる。
- **Rationale**: ルーターの今の場所を読むより、/ask の画面そのものが描かれているかの方が「画面に答えが出るか」と一致する。トーストは送った操作への応答なので UI ルールのトーストの型に当てはまる。
- **許容すること**: ルートの切り替えで loader を待つ間は、描かれている画面で数えるので、/ask へ移る途中に答えが出るとトーストが出て、/ask から離れる途中に出ると出ない。どちらも答えは /ask で見られる。
- **Alternatives considered**: `useMatchRoute` で今の場所を見る (ストアは React の外で終わるので、その時点の場所を別に取る必要がある)。

## R7: 離れる前の確認

- **Decision**: 問いを待ち始めたら `window` に `beforeunload` のリスナーを付け、終わる・失敗する・止めると外す。リスナーでは `event.preventDefault()` だけを呼ぶ。`returnValue` は非推奨で、`preventDefault()` での確認は Chrome 119・Firefox 6・Safari 11 から効き、内蔵の AI が動く Chrome はそれより新しいので入れない。
- **Rationale**: MDN の勧めどおり、失うものがある間だけ付ける。文はブラウザ既定で変えられない。一度も操作していないページでは出ないが、送る操作をしているので満たす。モバイルでは発火しないことがある。
- **Alternatives considered**: 常に付けておき中で判定する (MDN が勧めない。bfcache にも入らなくなる)。
- **出典**: https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event

## R8: サイドバーの印

- **Decision**: `ChannelNav` の `ChannelLink` で、`/ask` のチャンネルにだけ、待っている間 (準備中を含む) は行の右端に共通の `spinner` を出し、読み上げ用に `sr-only` の「ask AI が動いてます」をリンクの中に入れる。モバイルヘッダーのメニューは同じ `ChannelNav` を使うので、閉じたバーには何もしなくてよい。
- **Rationale**: サイドバーとモバイルのメニューを 1 か所で済ませられる。印は飾りなので `aria-hidden` にし、意味は文で伝える。
- **Alternatives considered**: `#` の印をスピナーに替える (選択中の `#` のアクセント色と意味が重なる)。

## R9: テスト

- **Decision**: Vitest で `settledNotice` (見ているか × 成功・失敗・止めた → 出す文) を押さえる。ストアそのもの・Prompt API・`beforeunload` は単体テストを書かず、quickstart の実機の確認で押さえる。e2e は足さない。
- **Rationale**: quality.md の「分岐があるときに 1 件」「自分のコードはモックしない」。Prompt API はブラウザにしかなく、モックするとストアの作りをなぞるだけになる。サーバー関数・backend・SQL・Cookie に触れないので e2e の条件に当たらない。
