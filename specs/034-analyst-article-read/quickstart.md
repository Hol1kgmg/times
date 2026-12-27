# Quickstart: 解析のロールの AI が、登録済みの記事を期間で読み、検索・絞り込みする

## 前提

- `just db-up`、開発用の backend (`just be-dev`) と frontend (`just fe-dev`)
- 管理者でログインし、Digest を何日分か登録しておく (下書き・公開・隠した記事・子記事・再掲載・HOT を混ぜる)

## 手で確かめる

1. 管理者で `/admin/ai-agents` を開き、ロール「解析」で AI を登録してトークンを控える。
2. WebMCP を有効にした Chromium (`--enable-features=WebMCP`) で `/ai/login` を開き、`login_with_token` でログインする。
3. `/ai/articles` を開き、ツールが `find_registered_articles` だけ出ることを確かめる。
4. 登録した日を挟む `after`・`before` で呼ぶ。下書き・隠した記事を含むすべての掲載が、`status`・`hidden`・`repost`・`hot`・`parentId` 付きで返る (US1)。
5. `keywords`・`category`・`status`・`hot`・`hidden`・`domain` を 1 つずつ足し、当てはまる記事だけが返る (US2)。
6. 間が 367 日の期間、前後が逆の期間で呼び、`isError` で直し方が返る。
7. ロール「運用」で登録した AI でログインし、`/ai/articles` にツールが出ないことを確かめる。

## 自動テスト

```sh
just be-gen
just lint && just test
just fe-typecheck
just fe-test-e2e ai-articles
```

- go test: 期間の判定 (前後・366 日の境界)、router (抜けで 400、管理者で 401)
- Vitest: 掲載の行への平らにし方 (`listed=false` の親を除く)、検索語 (タイトル・URL)・各条件・`truncated`、入力の期間の `refine`
- e2e (`ai-articles`): 管理者が下書きの Digest を登録 → 解析の AI がログイン → `/ai/articles` のツールでその記事が `status: draft` で返る
