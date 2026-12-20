# Research: AI 用のロールとログイン

## R1. 登録・トークン・セッションを 1 行に持つ

- **Decision**: `ai_agents` の 1 行に、トークンのハッシュとセッションのハッシュを別の列で持つ
- **Rationale**: どちらも登録に対して最大 1 つ (FR-011)。再発行も無効化も 1 行の UPDATE で、前のものが同時に切れる。期限切れの行の掃除が要らない
- **Alternatives considered**:
  - 既存の `sessions` に入れる: `bearerAuth` の照合が AI のセッションも見つけてしまい、ロールの確認を忘れると管理者として通る
  - トークンとセッションを別テーブル: 履歴は残るが、行が増え続ける (ユーザーの要望に反する)

## R2. 1 回だけの保証

- **Decision**: ログインは 1 つの UPDATE で行う。`WHERE login_token_hash = $1 AND login_token_expires_at > now()` に当たった行のトークンを NULL にし、セッションを入れて RETURNING する。0 行なら 401
- **Rationale**: READ COMMITTED では、後から来た UPDATE は先の確定を待って WHERE を評価し直すので、2 つ目は 0 行になる。再発行と重なっても、どちらが先でも前のトークンのセッションは残らない
- **Alternatives considered**: SELECT してから UPDATE (間に割り込める)、トランザクションと `FOR UPDATE` (1 文で足りる)

## R3. ロールごとの security scheme

- **Decision**: `operatorAuth`・`collectorAuth`・`analystAuth` を足し、複数のロールに許す操作は `security` に並べる (OR)
- **Rationale**: 許すロールが契約に出る (FR-003)。管理者の操作は `bearerAuth` だけなので、AI のセッションは照合先のテーブルが違い、届かない (FR-018)
- **既存コードの変更が要る**: `openapi3filter.ValidateSecurityRequirements` (kin-openapi v0.154.0) は、失敗したら次の方式を試し、1 つ通れば成功にする。今の `AuthenticationFunc` は失敗した時点で 401 を書くので、2 つ目が通っても応答が壊れる。失敗は gin の context に残し、`ErrorHandler` で書く。DB の失敗は 500 のままにするため、`*apperr.Error` でない失敗を優先する
- **Alternatives considered**: scheme を 1 つにして handler でロールを見る (付け忘れに契約で気付けない)

## R4. ロール違いの応答

- **Decision**: 403 ではなく、ほかの失敗と同じ 401 `/problems/unauthorized`
- **Rationale**: OR で試すので、どのロールが足りないかを 1 つに決められない。AI に渡す情報も増やさない

## R5. AI の入り口

- **Decision**: 公開ページ `/ai/login` に WebMCP ツールを 3 つ置く。入力フォームは作らない
- **Rationale**: issue #144 の経路に沿う。トークンをツールの引数で渡すので URL に載らない (FR-017)。`evaluate_script` を使わずに済み、HttpOnly Cookie はサーバー関数の応答で付く
- **adr/frontend/0014 との関係**: Decision 1 (サーバー関数を包むだけのツールは作らない) と Decision 2 (ログアウトはツールにしない) の例外になる。AI 自身のセッションを始めて終える操作で、人が代わりに押す画面がなく、ブラウザの Cookie という状態を変えるため。人の管理者のログアウトは今のまま人が押す
- **秘匿パスにしない理由**: 32 バイトの乱数を当てるのは現実的でなく、ページから分かるのは AI 用の入り口があることだけ。AI に毎回パスを渡す手間も省ける

## R6. Cookie とトークンの型

- **Decision**: Cookie は `times_ai` (HttpOnly、Secure、SameSite=Lax、Path=/、期限はセッションと同じ)。値は `AiToken` ブランド型にする
- **Rationale**: `times_admin` と名前も型も分かれるので、管理者と AI のログイン状態が混ざらない。`requireAdminToken` は `AdminToken` しか返さず、AI の値は渡せない。公開ページの `viewer` には載せないので、見え方も DB の問い合わせも変わらない (FR-019)

## R7. サイドバーの置き場所

- **Decision**: `adminChannels` に入れず、`AdminTabs` に直接リンクを足す
- **Rationale**: `adminChannels` は WebMCP の `navigate` の行き先にもなる。説明の字数に上限があるうえ、トークンを発行する画面を AI に案内する理由がない

## R8. 有効時間の持ち方

- **Decision**: 時間数の整数 (1・8・24)。OpenAPI の enum と DB の CHECK で縛る。トークンの期限 10 分は SQL に置く
- **Rationale**: 選択肢が決まっているので interval を使うまでもない
