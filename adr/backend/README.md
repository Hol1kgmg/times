# ADR — backend の決定

`backend/` に関する決定。規約は [from-template/README.md](../from-template/README.md) と同じ。

## ADRs

| # | ADR | status |
|---|---|---|
| 0001 | [HTTP framework に Gin を採用し、oapi-codegen strict-server の下に隠す](0001-adopt-gin-behind-oapi-codegen-strict-server.md) | accepted |
| 0002 | [エラーは RFC 9457 Problem Details で返し、ドメインエラーは Go の error で表現する](0002-return-errors-as-rfc9457-problem-details.md) | accepted |
| 0003 | [backend は frontend のサーバー関数からだけ呼び、ブラウザには公開しない](0003-call-backend-from-server-functions-only.md) | accepted |
| 0004 | [一覧応答はトップレベル配列ではなく object で包む](0004-wrap-list-responses-in-object.md) | accepted |
| 0005 | [マイグレーションは手書きの命令型のまま、宣言型スキーマ (Atlas) は採用しない](0005-keep-imperative-migrations.md) | accepted |
| 0006 | [backend は GCP の Cloud Run + Cloud SQL で動かし、frontend は Cloudflare Workers に据え置く](0006-host-backend-on-cloud-run-and-cloud-sql.md) | accepted |
| 0007 | [ログイン状態は backend が発行・照合し、信頼の起点を backend に置く](0007-issue-and-verify-sessions-in-backend.md) | accepted |
| 0008 | [記事 (articles) と掲載 (digest_articles) を分け、再掲載を同じ記事の 2 回目の掲載として表す](0008-split-articles-into-articles-and-digest-articles.md) | accepted |
| 0009 | [AI は 1 回だけ使えるトークンでログインし、登録・トークン・session を 1 行で持つ](0009-log-in-agents-with-one-time-tokens-in-one-row.md) | accepted |
