# Research: AI 専用ロールのセッションによる閲覧を GA4 の計測から除外する

## R1: AI セッションの照合をどこに置くか

- **Decision**: `pages/ai-login/api/ai-session.server.ts` の `runGetAiSession` を `shared/auth/ai-session.server.ts` へ移し、受付と `getCurrentAdmin` から使う。
- **Rationale**: Cookie の読み書き (`readAiToken` など) はすでに `shared/auth` にあり、照合も同じ所に置ける。FSD では shared から pages を import できない。Cookie がなければ backend を呼ばず (FR-007)、期限切れ・失効・偽の値は backend が 401 を返すので `undefined` になる (FR-006)。
- **Alternatives considered**: 受付で Cookie があるだけで除外する。偽の Cookie で計測を外せてしまい FR-001・006 に反する。

## R2: 受付で断る位置と応答

- **Decision**: `handleOpen` で本文を検証した後、bot の判定と同じ所で `runGetAiSession()` が値を返したら、GA4 に送らず 204 を返す。照合を bot と GA4 の設定の判定より後に置き、bot と設定のない環境では backend を呼ばない。
- **Rationale**: 応答を転送したときと同じにして、ブラウザの動きを変えない (FR-003)。照合先の 5xx は例外のまま 500 にして記録を落とす。計測は再送しない (specs/013 FR-003) ので、落としても読み手に影響しない。
- **Alternatives considered**: 照合の失敗を通常の閲覧として転送する。AI の閲覧が混ざるうえ、失敗の種類を区別するコードが増える。

## R3: ブラウザで送らないようにする方法

- **Decision**: `Viewer` に `aiSession?: AiSession` を足して `getCurrentAdmin` で admin と並べて取る。`report.ts` にモジュールの `muted` と `muteReports(muted)` を置き、`post` の先頭で見る。`__root.tsx` の `PageView` が root の context の `viewer.aiSession` で `muteReports` を呼んでから `reportPageView` する。
- **Rationale**: 往復は今の `getCurrentAdmin` の 1 回のまま。送信はすべて `post` を通るので、1 か所で全イベント (FR-002 の 6 種類) を止められる。記事のクリックなどはハイドレーションと effect の後に起きるので、フラグは間に合う。
- **Alternatives considered**: 呼び出し元ごとに viewer を渡す。呼び出しが 6 種類あり、足したときに漏れる。
