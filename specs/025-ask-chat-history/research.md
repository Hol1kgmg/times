# Research: /ask のチャットの履歴 (specs/025)

## R1: 保存の場所

- **Decision**: localStorage。
- **Rationale**: ブラウザを閉じても残る (FR-005)。ブラウザの外へ出ない (adr/frontend/0016)。同期の API で、30 件・100 KB 未満なら読み書きの重さは問題にならない。既に匿名 ID (`shared/lib/anonymous-id.ts`) で使っていて、プライバシーポリシーにも書いてある。
- **Alternatives considered**: sessionStorage (タブを閉じると消え、後から見る用途に足りない。ユーザーが不採用に決めた)。IndexedDB (非同期で書く量が増えるが、この量では得がない)。

## R2: 推薦を何で残すか

- **Decision**: 掲載の鍵 (記事 ID + Digest の日付) と理由の文。
- **Rationale**: issue の決定 (ID で残し、今の情報を引く)。specs/024 は同じ記事でも日付が違えば別の結果にし、画面の key も `${id}/${entryDate}` なので、それに合わせる。日付は記事の情報ではなく掲載の鍵で、欠けた行でも日付を出せる。
- **Alternatives considered**: 記事 ID だけ (別の日付に載った同じ記事と区別できず、範囲の内外の判定がずれる)。タイトル・URL も残す (非公開にした記事がブラウザに残る。issue で不採用)。

## R3: 欠けた掲載の判定に使う一覧

- **Decision**: `listedArticles(digests)` (specs/024 で推薦の候補を作るのと同じ一覧)。
- **Rationale**: 推薦できたものと同じ範囲で引くので、「推薦したときにはあったのに今はない」がそのまま「いまは公開してない」になる。新しい API を作らない (FR-009)。
- **Alternatives considered**: Digest の全記事 (再掲載・非表示を含む) から引く (推薦の候補と範囲がずれ、非表示の記事のタイトルを出してしまう)。

## R4: 保存できない環境の見分け方

- **Decision**: 起動時の `getItem` と、書くたびの `setItem` を try/catch し、投げたらメモリだけの扱いに切り替える。前もって試し書きはしない。
- **Rationale**: 書けないのは「使えない」(SecurityError) と「いっぱい」(QuotaExceededError) の 2 つで、どちらも実際に書いたときに分かる。`anonymous-id.ts` と同じ作り。理由を見分けて出し分けない (ブラウザの設定の手順を書かないため)。
- **Alternatives considered**: 起動時に試し書きする (いっぱいになるのは後からなので、書くたびの判定はどのみち要る)。

## R5: 30 件に達したときの扱い

- **Decision**: 画面端のチェックボックス「上限に達したら古いものから消す」で決める。既定は OFF で、OFF なら新しいものを残さない。
- **Rationale**: ユーザーの提案。閲覧者が選ばない限り履歴が勝手に消えない。残さなかったことはその投稿に出し、黙って欠けないようにする。
- **Alternatives considered**: 黙って古いものを消す / 30/30 の時に予告する (spec の相談で比べ、設定で選ばせる形にした)。

## R6: チェックボックスの部品

- **Decision**: React Aria Components の `Checkbox` (パッケージは既存)。
- **Rationale**: UI ルール「状態と振る舞いを持つ部品は React Aria Components にあればそれを使う」。`[data-selected]` / `[data-hovered]` / `[data-focus-visible]` に見た目を付ける。
- **Alternatives considered**: 素の `<input type="checkbox">` (ホバーとフォーカスの枠の扱いがほかの部品とそろわない)。
