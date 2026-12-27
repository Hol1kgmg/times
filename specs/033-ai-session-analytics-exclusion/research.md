# Research: AI 専用ロールのセッションによる閲覧を GA4 の計測から除外する

## R1: AI セッションの照合をどこに置くか

- **Decision**: `pages/ai-login/api/ai-session.server.ts` の `runGetAiSession` を `shared/auth/ai-session.server.ts` へ移し、受付と `getCurrentAdmin` から使う。
- **Rationale**: Cookie の読み書き (`readAiToken` など) はすでに `shared/auth` にあり、照合も同じ所に置ける。FSD では shared から pages を import できない。Cookie がなければ backend を呼ばず (FR-007)、期限切れ・失効・偽の値は backend が 401 を返すので `undefined` になる (FR-006)。
- **Alternatives considered**: 受付で Cookie があるだけで除外する。偽の Cookie で計測を外せてしまい FR-001・006 に反する。

## R2: 受付で断る位置と応答

- **Decision**: `handleOpen` で本文を検証した後、bot の判定と同じ所で `isAiMuted()` (R4 の印) が真なら、GA4 に送らず 204 を返す。印の確認は bot と GA4 の設定の判定より後に置く。
- **Rationale**: 応答を転送したときと同じにして、ブラウザの動きを変えない (FR-003)。受付は backend を呼ばないので、照合先の失敗で 500 にもならない。
- **Alternatives considered**: 記録のたびに `runGetAiSession()` で照合する (当初の案)。偽の `times_ai` を付けた記録を大量に送ると、同じ数だけ backend と DB に照合が届く (FR-009)。

## R3: ブラウザで送らないようにする方法

- **Decision**: `Viewer` に `aiSession?: AiSession` を足して `getCurrentAdmin` で admin と並べて取る。`report.ts` にモジュールの `muted` と `muteReports(muted)` を置き、`post` の先頭で見る。`__root.tsx` の `PageView` が root の context の `viewer.aiSession` で `muteReports` を呼んでから `reportPageView` する。
- **Rationale**: 往復は今の `getCurrentAdmin` の 1 回のまま。送信はすべて `post` を通るので、1 か所で全イベント (FR-002 の 6 種類) を止められる。記事のクリックなどはハイドレーションと effect の後に起きるので、フラグは間に合う。
- **Alternatives considered**: 呼び出し元ごとに viewer を渡す。呼び出しが 6 種類あり、足したときに漏れる。

## R4: 受付で backend を呼ばずに AI セッションと分かる方法

- **Decision**: BFF が照合に通ったとき (`runGetAiSession` の成功とログインの成功) に、`times_ai_mute=<期限の UNIX 秒>.<HMAC-SHA256 の base64>` を `httpOnly` の Cookie で付ける。期限は 10 分後とセッションの `expiresAt` の早いほう。鍵は Workers の secret `AI_MUTE_KEY` で、空なら印を付けず受付も見ない。`clearAiToken` で一緒に消す。あわせて `aiToken` を backend の `auth.NewToken` の形 (base64url の 43 文字) に絞り、違う形の Cookie では backend を呼ばない。
- **Rationale**: 偽の値は署名で弾けて backend に届かない (FR-009)。root の `beforeLoad` は画面を移るたびに照合して印を付け直すので、画面を移りながら閲覧している間は印が切れない。同じ画面に 10 分以上とどまると印は切れるが、ログイン後に読み込んだ画面ならブラウザが送らない。ログイン前から開いていたタブだけは漏れるので許容する (spec の Edge Cases)。停止されたセッションは最大 10 分で数え直す。鍵は GA4 と共有する `GA_API_SECRET` と分ける。
- **Alternatives considered**: 有効なトークンを BFF の Cache API に持つ。偽のトークンは毎回外れて backend に届くので負荷は減らず、生のトークンをキャッシュの鍵に置くことになる。Rate Limiting binding は補助で、照合の回数そのものは減らない。
