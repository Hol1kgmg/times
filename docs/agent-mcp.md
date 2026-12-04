# 開発用 AI エージェントの MCP

開発時に AI エージェントが公式ドキュメントを引くための MCP サーバー (issue #284)。本番アプリには組み込まない。

設定は `apm.yml` の `dependencies.mcp` に置き、`just apm` が Claude Code 用の `.mcp.json` を作る (`.mcp.json` は生成物なのでコミットしない)。対象は Claude Code だけ (`apm.yml` の `targets`)。Codex で使うときは下の「Codex」を各自の `~/.codex/config.toml` に書く。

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
- 鍵を読めなければ鍵なしで接続し、このサーバーだけが失敗する

別の保管庫・項目に置くときや `op` を使わないときは、同じ名前のサーバーをローカルスコープに足す (プロジェクトの設定より優先される)。

```sh
claude mcp add --scope local --transport http google-developer-knowledge \
  https://developerknowledge.googleapis.com/mcp --header "X-Goog-Api-Key: $KEY"
```

公式: <https://code.claude.com/docs/en/mcp> (Use dynamic headers for custom authentication)

### Codex

```toml
[mcp_servers.google-developer-knowledge]
url = "https://developerknowledge.googleapis.com/mcp"
env_http_headers = { "X-Goog-Api-Key" = "GOOGLE_DEVELOPER_KNOWLEDGE_API_KEY" }
```

### 動作確認

1. `just apm` の後に Claude Code を起動し、`/mcp` で `google-developer-knowledge` が connected になっている
2. 「Developer Knowledge MCP で Cloud Run の最小インスタンス数の設定方法を調べて」と頼み、`search_documents` が抜粋を返す。続けて `get_documents` で全文が取れる

エラーの見方:

- `404` / `403 ... has not been used`: プロジェクトで API が有効になっていない
- `403 PERMISSION_DENIED: API target restriction`: 鍵の制限に Developer Knowledge API が入っていない
- `429 RESOURCE_EXHAUSTED`: 割り当てを使い切った
