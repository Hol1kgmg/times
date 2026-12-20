# 開発用 AI エージェントの MCP

開発時に AI エージェントが公式ドキュメントを引く (issue #284) ためと、ブラウザで本番の画面を確かめる (issue #144) ための MCP サーバー。本番アプリには組み込まない。

設定はリポジトリ直下の `.mcp.json` に直接書いてコミットする。apm は `claude` target を使わず (adr/from-template/0011) Claude Code 用の `.mcp.json` を作れないので、apm では管理しない。鍵は書かず、接続時に 1Password から読む (下の「鍵を渡す」)。

| サーバー | 使いみち | 鍵 | 普段の状態 |
|---|---|---|---|
| `google-developer-knowledge` | Google の製品 | 要る (1Password) | Disable |
| `mdn` | Web 仕様・ブラウザー互換性 | 要らない | Enable |
| `kitesurf` | 本番の画面と WebMCP ツール | 要らない | Disable |

## Google Developer Knowledge MCP

Google Cloud・Firebase・Chrome・Google Analytics など、Google の開発者向け公式ドキュメント (英語・公開分のみ) を検索・取得する。

- endpoint: `https://developerknowledge.googleapis.com/mcp` (HTTP)
- ツール: `search_documents` (抜粋の検索)、`get_documents` (全文、1 回 20 件まで)、`answer_query` (要約回答。割り当てが少なく、429 なら `search_documents` を使う)
- 公式: <https://developers.google.com/knowledge/mcp>、<https://developers.google.com/knowledge/reference/mcp>

### API key を作る

各自の Google Cloud プロジェクトで、コンソールから作る。鍵はリポジトリ・`.env` にコミットしない。

1. [Developer Knowledge API を有効化](https://console.cloud.google.com/start/api?id=developerknowledge.googleapis.com)する
2. 「API とサービス」→「認証情報」→「認証情報を作成」→「API キー」で鍵を作る
3. 作った鍵の「キーを制限」で、API の制限に Developer Knowledge API だけを選んで保存する

### 鍵を渡す

鍵は 1Password の `op://Personal/Google Developer Knowledge API/credential` に入れる。1Password アプリの設定で CLI 連携を有効にしておく。

`.mcp.json` の `headersHelper` が、Claude Code の接続時 (セッション開始・再接続・401 / 403 の後) にだけ `op read` で鍵を読む。シェルの読み込みのたびに 1Password の承認を求めないため、また鍵を環境変数に置いて Claude Code が実行するコマンドに渡さないため。

- 承認は 10 秒以内に済ませる (Claude Code が helper を打ち切る)
- helper はプロジェクトのフォルダーを信頼したときだけ動く
- 鍵を読めなければこのサーバーだけが接続に失敗する

別の保管庫・項目に置くときや `op` を使わないときは、同じ名前のサーバーをローカルスコープに足す (プロジェクトの設定より優先される)。

```sh
claude mcp add --scope local --transport http google-developer-knowledge \
  https://developerknowledge.googleapis.com/mcp --header "X-Goog-Api-Key: $KEY"
```

公式: <https://code.claude.com/docs/en/mcp> (Use dynamic headers for custom authentication)

### 普段は Disable にしておく

セッションを開くたびに 1Password の承認を求められないよう、`/mcp` で `google-developer-knowledge` を Disable にしておき、使うときだけ Enable にする。Enable にした時点で接続し、承認を求められる。切り替えた状態はプロジェクトごとに `~/.claude.json` に残るので、使い終わったら Disable に戻す。

`MCP_DISCOVERY_CACHE=1` (ツール一覧を保存して初回の呼び出しで接続する) では、起動時の接続と承認は止まらなかった。

### 動作確認

1. Claude Code を起動し、`/mcp` で `google-developer-knowledge` を Enable にして connected になっている
2. 「Developer Knowledge MCP で Cloud Run の最小インスタンス数の設定方法を調べて」と頼み、`search_documents` が抜粋を返す。続けて `get_documents` で全文が取れる

エラーの見方:

- `Incompatible auth server: does not support dynamic client registration` などの OAuth のエラー: 鍵が送られていない。`op read 'op://Personal/Google Developer Knowledge API/credential'` が通るか (1Password の承認・CLI 連携・項目の場所) を確かめ、`/mcp` で再接続する

- `404` / `403 ... has not been used`: プロジェクトで API が有効になっていない
- `403 PERMISSION_DENIED: API target restriction`: 鍵の制限に Developer Knowledge API が入っていない
- `429 RESOURCE_EXHAUSTED`: 割り当てを使い切った

## MDN MCP

MDN の Web 技術のドキュメント (HTML・CSS・JavaScript・Web API) とブラウザー互換性データ (BCD) を検索・取得する。鍵も 1Password の承認も要らないので、普段から Enable のままでよい。

- endpoint: `https://mcp.mdn.mozilla.net/` (HTTP)
- ツール: `search` (ページの検索)、`get-doc` (ページを Markdown で取得。frontmatter に BCD のキーが入る)、`get-compat` (BCD の JSON。キーは `api.fetch` の形)
- 公式: <https://developer.mozilla.org/en-US/mcp>、<https://github.com/mdn/mcp>

### 実験的なサービスであること

- MDN は実験として運用しており、予告なく止めることがある。止まったら Web の MDN で確かめ、`.mcp.json` から外す。
- 実験の間、MDN は受け取ったクエリを保存する。利用者を特定する情報とは結び付けないとしているが、エージェントに渡した内容がクエリに入りうる。検索語・パスに秘密情報・個人情報 (鍵、メールアドレス、非公開の URL、データベースの中身など) を入れない。
- 扱いは [Mozilla Websites Privacy Notice](https://www.mozilla.org/en-US/privacy/websites/) と [Acceptable Use Policy](https://www.mozilla.org/en-US/about/legal/acceptable-use/) に従う。
- `.mcp.json` で `X-Moz-1st-Party-Data-Opt-Out: 1` ヘッダーを付け、MDN の first-party の分析から外している。クエリの保存まで止まるとは書かれていないので、上の注意はそのまま守る。

### 動作確認

1. Claude Code を起動し直し、`/mcp` で `mdn` が connected になっている
2. 「MDN MCP で `Promise.withResolvers` のブラウザー対応を調べて」と頼み、`get-compat` (キー `javascript.builtins.Promise.withResolvers`) が各ブラウザーの対応バージョンを返す。`search` と `get-doc` でページの本文が取れる

接続できないときは、次で応答を確かめる。`tools/list` の JSON が返れば、サーバー側は動いている。

```sh
curl -s -X POST https://mcp.mdn.mozilla.net/ \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -H 'X-Moz-1st-Party-Data-Opt-Out: 1' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## kitesurf (ヘッドレスブラウザ)

ローカルで動かした [kitesurf](https://github.com/cloudflare/kitesurf) (Cloudflare の実験的なブラウザエンジン) に [chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp) でつなぎ、本番の画面を開いてページの WebMCP ツール (adr/frontend/0014) を呼ぶ。公式の Docker イメージを使うので、ビルドは要らない。

今できるのは未ログインで見られる画面の確認だけ。運用データを読む閲覧セッションは、AI 用のトークン (#280) と集計の API (#124) ができてから足す。

### 使い方

1. Docker を起動し、`just kitesurf` を実行する (`compose.yaml` の `kitesurf` がバックグラウンドで動く)。`curl http://127.0.0.1:8787/health` が `kitesurf: OK` を返せば動いている
2. Claude Code の `/mcp` で `kitesurf` を Enable にする
3. 「docs/agent-mcp.md の手順で、kitesurf で https://z-times.dev/ を開いて、WebMCP の `get_latest_digest` を呼んで」と頼む。エージェントは次の順に呼ぶ
   1. `new_page` で `about:blank` を開く
   2. `emulate` で `userAgent` を `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/145.0.0.0 Safari/537.36` にする。既定は普通の Chrome と同じで、AI の閲覧が GA4 の UU に数えられるため (受付は `headless` を除く。docs/analytics.md)。ページごとの設定なので、`new_page` のたびに行う
   3. `navigate_page` で本番の URL へ移る
   4. `list_webmcp_tools` → `execute_webmcp_tool`。最新の Digest が Markdown で返る
4. 終わったら `just kitesurf-stop` で止め、`/mcp` で Disable に戻す

- どのツールにも `pageId` (`new_page` か `list_pages` が返す番号) を渡す
- `execute_webmcp_tool` の `input` は JSON 文字列で渡す (`"{\"keywords\":[\"NGINX\"]}"`)
- 開いた直後は、ツールがまだ登録しきれていないことがある。足りなければ `list_webmcp_tools` を呼び直す
- `/timeline` では `wait_for` が kitesurf の 32MiB の上限で失敗する。`take_snapshot` で確かめる

### 守ること

- 開くのはこのサイトだけにする。kitesurf はページの JS を堅牢なサンドボックスではない `workerd` で動かすため
- 公開 playground (`kitesurf.dev`) は使わない。他人も使うエンジンのため
- 管理者の Cookie (`times_admin`) を渡さない
- `KITESURF_ALLOW_PRIVATE_NETWORK` を設定しない

### 版を上げるとき

kitesurf は `compose.yaml`、chrome-devtools-mcp は `.mcp.json` で版を固定している。上げたら「使い方」の 3 で `execute_webmcp_tool` まで通ることを確かめる。2026-12-20 の時点で、chrome-devtools-mcp 1.17.0 は kitesurf 2026.12.7 でツールの実行だけが `WebMCP.invokeTool: frameId and toolName are required` で失敗する (1.13.0〜1.16.0 は通る)。
