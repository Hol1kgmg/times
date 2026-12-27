# Quickstart: AI 専用ロールのセッションによる閲覧を GA4 の計測から除外する

## 自動の確認

```sh
just lint && just test
just fe-typecheck
```

`shared/api/open.server.test.ts` の 2 件で、受付の分岐 ([contracts/open.md](contracts/open.md)) を確かめる。

- 有効な AI セッションの Cookie では GA4 に転送しない (US1)
- 照合で 401 になる Cookie では転送する (US2)

e2e は回さない。新しいつながりを作らず、受付の分岐は Vitest で押さえるため。

## 手元の確認 (任意)

1. `just be-dev` と frontend の dev を起動する
2. 管理者で `/admin/ai-agents` からトークンを発行し、別のブラウザ (またはプライベートウィンドウ) の `/ai/login` の WebMCP ツールでログインする
3. トップとタイムラインを開き、記事を押す。DevTools の Network に `/open` が出ない
4. ログアウトして読み直す。`/open` が出る
