# 開発用 AI エージェントの MCP

開発時に AI エージェントが公式ドキュメントを引くための MCP サーバー (issue #284)。本番アプリには組み込まない。

設定は `apm.yml` の `dependencies.mcp` に置き、`just apm` が Claude Code 用の `.mcp.json` を作る (`.mcp.json` は生成物なのでコミットしない)。対象は Claude Code だけ (`apm.yml` の `targets`)。Codex で使うときは下の「Codex」を各自の `~/.codex/config.toml` に書く。

## Google Developer Knowledge MCP

Google Cloud・Firebase・Chrome・Google Analytics など、Google の開発者向け公式ドキュメント (英語・公開分のみ) を検索・取得する。

- endpoint: `https://developerknowledge.googleapis.com/mcp` (HTTP)
- ツール: `search_documents` (抜粋の検索)、`get_documents` (全文、1 回 20 件まで)、`answer_query` (要約回答。割り当てが少なく、429 なら `search_documents` を使う)
- 公式: <https://developers.google.com/knowledge/mcp>、<https://developers.google.com/knowledge/reference/mcp>

### API key を作る

各自の Google Cloud プロジェクトで作る。鍵はリポジトリ・`.env` にコミットしない。

```sh
gcloud services enable developerknowledge.googleapis.com --project=PROJECT_ID
gcloud services api-keys create --project=PROJECT_ID --display-name="DK API Key"
# 出力の name (projects/.../keys/...) を KEY_NAME に入れ、Developer Knowledge API だけに制限する
gcloud services api-keys update KEY_NAME --api-target=service=developerknowledge.googleapis.com
```

コンソールで作るときは、[API を有効化](https://console.cloud.google.com/start/api?id=developerknowledge.googleapis.com)し、認証情報で API キーを作って「キーを制限」で Developer Knowledge API を選ぶ。

### 鍵を渡す

`.mcp.json` は `X-Goog-Api-Key: ${GOOGLE_DEVELOPER_KNOWLEDGE_API_KEY}` を読む。Claude Code を起動するシェルで環境変数を設定する (シェルの設定ファイルなど、リポジトリの外に置く)。

```sh
export GOOGLE_DEVELOPER_KNOWLEDGE_API_KEY=...
```

未設定でも Claude Code はほかの作業を続けられる (このサーバーだけが使えない)。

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
