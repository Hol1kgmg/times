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

見られるのは未ログインと同じ画面に加え、AI 用のログイン (specs/030) のロールごとの操作だけ。解析のロールでログインすると、`/ai/articles` の `find_registered_articles` で下書き・非公開の Digest の記事と隠した記事も期間を決めて読める (specs/034)。編集のロールでは、カテゴリの変更候補を保存し、ID を指定した候補を読める (下の「カテゴリを見直させる」)。運用データは、集計の API (#124) ができてから足す。

### 使い方

エージェントが行う操作 (ページの開き方、WebMCP ツールの使い方、守ること) は skill [`investigate-production`](../packages/project/.apm/skills/investigate-production/SKILL.md) に書く。人が行うのは次だけ。

1. Docker を起動する
2. Claude Code の `/mcp` で `kitesurf` を Enable にする
3. 「本番のトップを開いて、最新の Digest を確認して」のように頼む。エージェントが skill を読み、`just kitesurf` で kitesurf を起動して調べる
4. 終わったら `/mcp` で Disable に戻す。kitesurf が動いたままなら `just kitesurf-stop` で止める

kitesurf には認証がなく、ページの JS を堅牢でないサンドボックスで動かす。`compose.yaml` の `127.0.0.1` だけの公開と、`db`・`api` と分けたネットワークを変えず、`KITESURF_ALLOW_PRIVATE_NETWORK` を設定しない。ネットワークを分けても、ホストに公開した `db` (5432) と `api` (8080・8081) には `host.docker.internal` から届くので、それを止めているのは kitesurf のプライベートネットワークの遮断だけになる。

chrome-devtools-mcp は `npx` で起動するので、固定しているのは本体の版だけで、依存は起動のたびに解決される。本番のページを開くブラウザを操作するプロセスだが、ロックファイルで固定する手間に見合わないとしてこのままにしている。

### AI をログインさせる

1. 管理者でログインし、サイドバーの「AI のログイン」(`/admin/ai-agents`) を開く
2. 初めてなら、名前・ロール・有効時間を決めて発行する。2 回目からは、一覧の同じ名前から再発行する。前のトークンとログインは使えなくなる
3. 出てきたトークンを 10 分以内に Claude Code に渡し、ログインを頼む。トークンは 1 回しか使えないので、会話に残ってよい
4. 終わったら Claude Code にログアウトさせる。途中で止めたいときは、一覧で「停止する」を押す

ログインしている間の閲覧は GA4 で数えない。数えないのはセッションが有効な間だけで、期限が切れたりログアウトしたりした後は数える。一覧で「停止する」を押したセッションは、最大 10 分遅れて数え直す ([analytics.md](analytics.md#読むときの注意))。調べるときはログインしてから開く。

### カテゴリを見直させる

編集のロールの AI に登録済みの記事を読ませ、カテゴリの変更候補を出させる (specs/036)。記事が変わるのは、管理者が反映したときだけ。

1. 上の「AI をログインさせる」の手順で、ロール「編集」のトークンを発行する
2. トークンと期間を渡して頼む (例: 「2026-12-01 から 2026-12-31 に初めて載った記事のカテゴリを見直して」)。期間は 366 日以内。エージェントは `/ai/articles` の `list_articles_to_review` で記事と判定の基準を読み、判定を `/ai/category-proposals` の `save_category_proposals` に送る。今のカテゴリと違うものだけが候補に残る
3. サイドバーの「カテゴリの見直し」(`/admin/articles/categories`) で候補を確かめ、反映か見送りをする

候補を直させるときは、「カテゴリの見直し」の行のコピーのボタンで候補の ID を取り、直してほしいことと一緒に渡す (例: 「(ID) の候補は、AI ではなく開発技術では？確かめて直して」)。まとめて頼むときは ID を並べる (1 回に 50 件まで)。エージェントは `/ai/articles` の `get_category_proposals` で候補の中身を確かめ、同じ ID で `save_category_proposals` に送って置き換える。伝えた文章はアプリに残らない。見送った候補と同じ変更は、「見送りを取り消す」を押すまで未決に戻らない。

### 版を上げるとき

kitesurf は `compose.yaml`、chrome-devtools-mcp は `.mcp.json` で版を固定している。上げたら、skill の手順で `/` の `get_latest_digest` の実行まで通ることを確かめる。2026-12-20 の時点で、chrome-devtools-mcp 1.17.0 は kitesurf 2026.12.7 でツールの実行だけが `WebMCP.invokeTool: frameId and toolName are required` で失敗する (1.13.0〜1.16.0 は通る)。
