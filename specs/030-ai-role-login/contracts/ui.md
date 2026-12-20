# Contract: 画面と WebMCP ツール

見た目は `.agents/rules/frontend-ui-design.md` に従う。

## `/admin/ai-agents` (管理者専用)

- サイドバーの管理者向けタブ「AI のログイン」から開く。未ログインと AI のログイン中は 404 (`_admin` のガード)
- 一覧: 登録ごとに 1 つの枠。名前、ロール、状態、最後の発行、最後のログイン、期限、登録した管理者を出す。なければ「まだ登録がありません」
- 登録: 名前・ロール・有効時間と「発行」ボタン。名前が重なったら欄の外枠を `--color-danger` にし、トーストで「その名前はもうあります。一覧から再発行してください」と出す
- 再発行: モーダルで有効時間を選ぶ。未使用・ログイン中なら「今のトークンとログインは使えなくなります」と添える
- 無効化: 未使用・ログイン中のとき出す。モーダルで確かめる。終了と無効には止めるものがないので出さない
- トークンの表示: モーダルに 1 回だけ出し、コピーボタンを付ける。「閉じるともう表示できません。10 分以内に使ってください」と添える。`closeOnOutside={false}`
- WebMCP ツールは置かない

## `/ai/login` (公開、noindex)

人には「AI がログインするためのページです」という短い説明だけを見せる。サイドバーには出さない。

| ツール | 入力 | 返り値 |
|---|---|---|
| `login_with_token` | `{ token }` | 名前・ロール・期限。失敗は `isError` で「ログインできませんでした。管理者にトークンの再発行を頼んでください」 |
| `get_ai_session` | `{}` | 名前・ロール・期限、または「ログインしていません」。`readOnlyHint: true` |
| `logout` | `{}` | 「ログアウトしました」。未ログインでも同じ |

- 返り値にトークンとセッションの識別子を入れない
- 名前は管理者が付けた文字列なので、`untrustedContentHint` は付けない
- `registerTool` は検証の失敗だけを `isError` にしている。`execute` の想定内の失敗も `isError` で返せるように広げる

## サーバー関数

| 関数 | 権限 | 動き |
|---|---|---|
| `listAiAgents` / `createAiAgent` / `reissueAiAgentToken` / `revokeAiAgent` | `requireAdminToken` | backend の同名の操作を呼ぶ。`createAiAgent` は名前の重複だけを区別して返す |
| `loginAsAi` | なし | 成功したら `times_ai` を付け、名前・ロール・期限だけを返す。401 は失敗の値、ほかは例外 |
| `getAiSession` | `times_ai` | Cookie がないか 401 なら `undefined`。401 なら Cookie も消す |
| `logoutAi` | `times_ai` | backend のセッションと Cookie を消す。すでに切れていても成功。backend で消せなければ Cookie を残して失敗にする |
