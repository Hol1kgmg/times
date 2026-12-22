# Quickstart: AI 用のロールとログインの確認

契約は [contracts/api.md](./contracts/api.md) と [contracts/ui.md](./contracts/ui.md)。

## 自動の確認

```sh
just be-gen
just lint
just test
just fe-typecheck
```

e2e は quality.md の手順で `just be-dev-e2e` を起動し (8081 を使うほかの e2e 用は止まる)、終わったら `docker compose stop api-e2e` で止める。

```sh
just fe-test-e2e ai-login
just fe-test-e2e admin-login    # Cookie と認証の照合に触れるため
just fe-test-e2e webmcp         # registerTool に触れるため
```

e2e `ai-login` で確かめる流れ:

1. 管理者が登録し、トークンが表示される
2. 別のコンテキストで `/ai/login` の `login_with_token` を呼ぶと、ロールと期限が返る。`times_ai` は HttpOnly
3. 同じトークンをもう一度使うと断られ、先のログインは残る
4. AI のコンテキストで `/admin/digests` を開くと 404 になる
5. 管理者が再発行すると、前のセッションが切れ、一覧の件数は変わらない
6. 新しいトークンでログインできる。無効にすると切れる

## 手元の確認

1. `just db-up`、`just be-dev`、frontend の dev server を起動する
2. `/admin/ai-agents` を広い画面と狭い画面で開き、登録・再発行・無効化とキーボード操作を見る

## 本番の確認 (デプロイ後)

1. docs/deploy.md の順に、`times-migrate` を API より先に実行する
2. 管理画面で「運用」の登録を作り、トークンを Claude Code に渡す
3. kitesurf で `/ai/login` を開き、`login_with_token` → `get_ai_session` → `logout` が通る。kitesurf は実験的なので、Cookie が残ることはここで初めて確かめられる
4. 管理画面で、状態と日時が変わっている
