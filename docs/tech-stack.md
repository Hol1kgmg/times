# backend 技術スタック

正確なバージョンは [backend/go.mod](../backend/go.mod)、ツールは flake.lock、イメージは [compose.yaml](../compose.yaml)。

| 分類 | ツール | 備考 |
|---|---|---|
| 言語 | Go | flake.nix が定義元。CI も Nix devShell で同じバージョンを使う |
| HTTP | Gin | |
| API 定義 | OpenAPI 3.0 + oapi-codegen (strict server) | [backend/api/openapi.yaml](../backend/api/openapi.yaml) が正。`internal/api/gen.go` は生成物だがコミットする。リクエスト検証は gin-middleware が spec から行う |
| DB | PostgreSQL 18 | compose の `db` サービス |
| DB アクセス | sqlc + pgx/v5 | `db/queries/*.sql` から `internal/db/` を生成。uuid / timestamptz は Go 標準型に override |
| マイグレーション | golang-migrate | `db/migrations/NNNNNN_<name>.{up,down}.sql`。CLI は compose の `migrate` サービス（Nix 版が macOS で動かないため） |
| コンテナ | Docker Compose | db → migrate (one-shot) → api の順に起動 |

## 構成

```
backend/
  cmd/server/         main.go: Gin 起動、pgxpool 接続、strict handler 登録
  internal/handler/   StrictServerInterface 実装。sqlc の Queries を直接呼ぶ（層分けなし）
  internal/apperr/    handler が返す想定内エラー。cmd/server が RFC 9457 Problem Details に変換（adr/backend/0002）
  internal/api/       oapi-codegen 生成物
  internal/db/        sqlc 生成物
  api/                openapi.yaml, oapi-codegen.yaml
  db/migrations/      golang-migrate
  db/queries/         sqlc
```

## 決定事項（詳細は [adr/backend](../adr/backend/README.md)）

- framework は `cmd/server/main.go` に閉じ込める（0001）。エラーは全て RFC 9457 Problem Details（0002）
- backend を呼ぶのは frontend のサーバー関数だけ。CORS 無し、API バージョニング無し（0003）。到達制限は共有シークレット `X-Backend-Token`（0006）
- 認証は GitHub OAuth + backend session（0007）。管理者専用の操作は OpenAPI の `security: [bearerAuth]` で宣言し、`AuthenticationFunc` が `sessions` を照合する。運用手順は [docs/admin-login.md](admin-login.md)
- AI は 1 回だけ使えるトークンでログインし、ロールごとの scheme (`operatorAuth` / `collectorAuth` / `analystAuth` / `editorAuth`) で照合する（0009）。手順は [docs/agent-mcp.md](agent-mcp.md)
- ホスティングは GCP asia-northeast1 の Cloud Run (`times-api`) + Cloud SQL PostgreSQL 18 (`times-db`)。`DATABASE_URL` は Secret Manager、マイグレーションは Cloud Run Job `times-migrate`（0006）
- 一覧応答は `{<リソース名の複数形>: [...]}` (例: `{digests: [...]}`)。ページネーションは未実装、必要になったらカーソル方式（0004）
- マイグレーションは手書きの命令型。Atlas の宣言型はテーブルが増えて全体把握が辛くなったら再検討（0005）
- 環境変数: `DATABASE_URL`、`PORT`、`BACKEND_TOKEN`（0006）、`GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` / `ADMIN_GITHUB_LOGIN`（0007。いずれか空なら `POST /auth/sessions` は常に 403）、任意で `GITHUB_BASE_URL` / `GITHUB_API_URL`（テストでモックへ向ける）。ログは slog の JSON を stdout に出す。SIGTERM で graceful shutdown（10 秒）、`statement_timeout` 5 秒、リクエスト本文 1 MiB 上限
- DB を触るテストは書かない。sqlc の生成時にクエリとスキーマの整合は検証される。必要になったら CI で compose の `db` を起動する

## 運用

- `just db-up` で Postgres 起動 + マイグレーション、`just be-dev` でサーバー起動（localhost:8080）
- `just be-up` で api も含めて compose 一式をビルド・起動
- API や SQL を変えたら `just be-gen` で再生成してコミット。CI が差分なしを検証する
- マイグレーション追加は `just db-migrate-new <name>`、適用は `just db-up`（up）または `just db-migrate <args>`
- 本番デプロイは手動。GCP コンソールから Cloud Build のトリガーを起動する。gcloud は状況確認にだけ使い、justfile に載せない。手順は [docs/deploy.md](deploy.md)（adr/backend/0006）
- pre-commit ([lefthook.yaml](../lefthook.yaml)): gofmt / go vet / go test
- CI ([backend-ci.yml](../.github/workflows/backend-ci.yml)): be-gen 差分 / be-lint / be-test

# frontend 技術スタック

正確なバージョンは [frontend/package.json](../frontend/package.json)。

| 分類 | ツール | 備考 |
|---|---|---|
| ランタイム | Node.js 24 / pnpm 11 | Node は flake.nix、pnpm はルート package.json が定義元 |
| UI | React 19 | |
| フレームワーク | TanStack Start / Router | SSR・サーバー関数・ファイルベースルーティング。`routeTree.gen.ts` は生成物 |
| 検証 | Zod | サーバー関数の入力 |
| アーキテクチャ | Feature-Sliced Design (v2.1) | `src/` をレイヤー / スライス / セグメントで構成。`routes/` は TanStack Router の規約なので FSD の外に置く |
| ビルド | Vite 8 | `cssTarget` を Safari 16.3 に固定（range 構文のメディアクエリ回避）。`package.json` の `sideEffects` は CSS だけなので、副作用だけの import (polyfill・読み込み時の登録など) を足すときはそのパスを加える。加えないと本番のビルドでだけ黙って落ちる (#221) |
| スタイル | CSS Modules / PostCSS | `@custom-media` を `styles.css` で一元定義 |
| フォント | Klee One (@fontsource) | |
| 型検査 | TypeScript 6 | strict |
| Lint / Format | ultracite (oxlint + oxfmt) | ESLint 本体なし。eslint-plugin-react 等は oxlint の JS プラグインで読む |
| マークアップ検査 | markuplint | TSX 対象 |
| ユニットテスト | Vitest / Testing Library | jsdom、カバレッジ v8 |
| E2E | Playwright | Chromium |
| デプロイ | Cloudflare Workers (wrangler) | `dist/server` を Worker、`dist/client` をアセットとして配信 |
| AI | Workers AI (binding `AI`、`@cf/cloudflare/clef`) | 記事のカテゴリの推定、記事タイトルの固有名称の抽出 (specs/012)。ローカルの vite dev では使わない (adr/frontend/0011、0012) |
| 翻訳 | Google Cloud Translation - Basic (v2、API キー) | 記事タイトルを固有名称を残して日本語にする。ローカルの vite dev では翻訳しない (adr/frontend/0012) |

## 運用

- 操作はルートの [justfile](../justfile) 経由（`just fe-dev` / `just fe-test` / `just fe-lint`）。npm 依存の更新は `just fe-upgrade`
- 環境変数（サーバー側のみ。クライアントバンドルに出さない）: `BACKEND_URL`、`BACKEND_TOKEN`（0006）、`ADMIN_LOGIN_PATH`、`GITHUB_CLIENT_ID`、任意で `GITHUB_BASE_URL`（[docs/admin-login.md](admin-login.md)）、シークレット `GOOGLE_TRANSLATE_API_KEY`（adr/frontend/0012）、閲覧と記事のクリックを GA4 に送る `GA_MEASUREMENT_ID` とシークレット `GA_API_SECRET`（specs/013・014。どちらか空なら送らない。集計の出し方は [docs/analytics.md](analytics.md)）、AI のセッションの記録を GA4 に送らない印に署名するシークレット `AI_MUTE_KEY`（specs/033。空なら AI のセッションも数える）。本番は Workers ダッシュボードの Variables で管理
- E2E は GitHub モック（`frontend/e2e/github-mock.ts`）と compose の backend（`just be-dev-e2e`）で通す。e2e 用の dev server は 3201、backend は 8081 で起動し、開発用の 3000・8080 と分ける（変えるときは `E2E_PORT`）
- pre-commit ([lefthook.yaml](../lefthook.yaml)): gitleaks / lint / markuplint / typecheck / test
- CI ([frontend-ci.yml](../.github/workflows/frontend-ci.yml)): typecheck / lint / test
- pnpm は `allowBuilds` でビルドスクリプトを制限し、公開後 48 時間未満のパッケージを取り込まない ([pnpm-workspace.yaml](../frontend/pnpm-workspace.yaml))
