# Research: /ask と timeline の検索の効果を測る

## R1: 列挙を置く場所

- **Decision**: `frontend/src/shared/api/metrics.ts` に `as const` 配列で置き、`report.ts` は型を、`open.server.ts` は `z.enum(...)` を作るのに使う。
- **Rationale**: 送る側と受け付ける側がともに `shared/api` にあり、`askedServices` と同じ形 (配列 1 つから型と zod の両方を作る) にそろう。
- **Alternatives**: `open.server.ts` で zod を定義して `z.infer` を `report.ts` で使う → `.server.ts` をクライアントから import する形になり避ける。

## R2: 時間の帯

- **Decision**: `durationBand(ms)` を `metrics.ts` に置く。境界は下側を含む (`< 5000` → `lt5s`、`< 15000` → `5to15s`、`< 30000` → `15to30s`、`< 60000` → `30to60s`、それ以上 → `60s_plus`)。
- **Rationale**: 帯にするのはブラウザ側。ms の生の値を `/open` に送らない (FR-012)。時刻は `performance.now()` で取り、時計の変更に左右されない。
- **Alternatives**: `/open` で帯に変える → 生の値がネットワークに出るので却下。

## R3: `stopped` を送る場所

- **Decision**: `stop()` で、そのとき問いが動いている (`state.kind === "thinking"`) ときだけ送る。`settle` の `stopped` では送らない。
- **Rationale**: `settle` は「止めた後に送り直した問いが動いている」と早く抜けるので、止めてすぐ送り直すと `stopped` が数え漏れる。また準備中に止めると、`catch` に届くのはセッションを作り終えた後で、諦めるまでの時間が伸びる。止めるボタンの処理で送れば 1 回だけ、押した時点の時間で送れる。

## R4: `left` の検出

- **Decision**: 答えを待つ間だけ `pagehide` のリスナーを付け、発火したら `reportAskSearch({ outcome: "left", ... })` を送ってリスナーを外す。送信は既存の `post` (fetch の `keepalive`)。
- **Rationale**: `pagehide` はタブを閉じる・リロード・サイトの外へ移るときに発火し、サイトの中の移動 (クライアントの遷移) では発火しない。`beforeunload` はキャンセルされうるので、離れたことの確定には使えない。`sendBeacon` は既存のコメントどおりブロッカーに当たるので使わない。
- **Note**: bfcache に入ったページ (`persisted: true`) から戻ると問いは続いている可能性があるが、内蔵 AI のセッションを持つページは bfcache に入りにくく、入っても数え方の誤差は小さい。補正はしない。
- **根拠**: MDN [Window: pagehide event](https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event)、[RequestInit keepalive](https://developer.mozilla.org/en-US/docs/Web/API/RequestInit#keepalive) (実装の前に MDN MCP で互換性を確かめる)。

## R5: ask / ask_history と ask_answer_view の判定

- **Decision**: `ask-store.ts` のモジュールに、そのタブで答えたやりとりの ID の集合と、表示を送った ID の集合を持つ。永続化しない。
- **Rationale**: 「そのタブで答えた」はタブの寿命だけの性質。履歴に書くと、読み直したタブで `ask` に数えてしまう。ID は判定にだけ使い、送らない (FR-012)。

## R6: テストの範囲

- **Decision**: Vitest で `durationBand` の境界、`open.server.ts` の列挙外の拒否と新しいイベントの写し替え、timeline の振り分け関数を 1 件ずつ。e2e は足さない。
- **Rationale**: quality.md の「e2e はつながりにつき 1 本」「サーバー関数と backend の受け渡し・SQL・セッションに触れたとき」に当たらない。`/open` は Workers の受付で、unit で受け付けと写し替えを押さえられる。GA4 へ届いたかは外部 I/O で、quickstart の手動確認 (GA4 の DebugView) で見る。
