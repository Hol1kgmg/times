# Research: カテゴリの改名と「チーム・キャリア」の新設

## R1. 今のデプロイの契機

根拠は `docs/deploy.md`、`backend/cloudbuild.yaml`、`backend/db/cloudbuild.yaml`。`.github/workflows/` にデプロイする workflow はない。本番には接続していない。

| 対象 | 契機 |
|---|---|
| frontend (Workers) | `main` への push で Workers Builds が自動でビルドしてデプロイする |
| DB マイグレーション | 手動。Cloud Build のトリガー `times-migrate` でイメージを差し替え、Cloud Run のジョブを実行する |
| backend (Cloud Run) | 手動。Cloud Build のトリガー `times-api` |

マージした時点で frontend だけが先に新しくなる。マイグレーションと API は `main` からビルドするので、マージより前には出せない。

## R2. 新旧が食い違うと壊れるもの

| 組み合わせ | 読み取り | 保存 |
|---|---|---|
| 新 frontend + 旧 DB | **壊れる**。サーバー関数の `digest.parse` などが旧名を拒み、トップ・タイムライン・検索・編集が開けない | 下の「旧 backend」と同じ |
| 旧 frontend + 新 DB | **壊れる**。同じく `parse` が新名を拒む | 旧名を送り、CHECK 違反で 400 |
| 新 frontend + 旧 backend | 壊れない。backend は DB の値を `api.Category(...)` に型変換するだけで、応答を enum に照らさない | 名前の変わるカテゴリは `openapi.yaml` の enum で 400。変わらない 3 つは通る |
| 旧 backend + 新 DB | 壊れない。RSS の画像だけ、`categoryOrder` に無い名前が先頭扱いになり、載せるタイトルが変わりうる | 旧名は CHECK 違反で 400 (`articles_category_check violated`)、新名は enum で 400 |
| 新 backend + 旧 DB | 壊れない | 新名は CHECK 違反で 400 |

致命的なのは frontend と DB の食い違いだけ。

Workers の Cache API に残る最新の Digest (5 分) は、`cachedJson` が毎回スキーマに照らし、合わなければ取り直すので壊れない。

## R3. frontend が応答の旧名を新名に読み替える

- **Decision**: `schemas.ts` で、backend の応答のカテゴリだけ `z.preprocess` で旧名を新名に読み替える。入力 (登録・AI のツールの引数) は `category` のままで、旧名を断る。
- **Rationale**: 読み替えがなければ、マージから人がマイグレーションを実行し終えるまで公開画面が落ちる。長さは人の手際と Workers Builds の時間で決まり、ビルドやマイグレーションが失敗すれば延びる。読み替えは数行で済み、食い違いのどの時点でも公開画面が開き、戻すときも同じ形で守れる。
- **上限と片付け**: 本番のマイグレーションの後は要らない。アイコンを選ぶ専用 PR で消す (T023)。
- **Alternatives considered**:
  - 短い停止を許容する: 差分はいちばん小さいが、停止の長さを決められない
  - PR を 2 本に分ける (先に読み替えだけ出す): 読み替えが同じ PR に入っていれば frontend は 1 回のデプロイで両方の DB を読めるので、分ける利点がない
  - backend で読み替える: backend は手動で最後に出るので間に合わない
- 確認: Zod 4 で、`z.preprocess(...)` を object のキーと `.optional()` に使うと、旧名は新名になり、欠けた値と固定の外の値は拒まれた (手元で実行)。`z.input` の型は `unknown` に緩むが、使っているのは stories だけ。

## R4. 保存済みのデータに残る旧名

- `#ask` の履歴 (localStorage の `times.ask.history`): 記事の id・日付・理由・質問だけを持ち、カテゴリは読み込んだ Digest から引く。直さない。
- localStorage のほかのキー (`times.cid`、`times.ask.dropOldest`): カテゴリを持たない。
- カテゴリを URL のパラメータに持つ画面はない。
- DB: カテゴリを持つのは `articles.category` だけ (`digest_articles` は持たない)。
- 読み手が RSS リーダーに保存した通知: 題名と画像にカテゴリ名は出ない。

## R5. 並び順と件数に依存する箇所

- 並び順の正は `openapi.yaml` の enum。`schemas.ts` の `category` が写しで、画面は `category.options` から作るので追従する。
- 手で写している箇所: `backend/internal/handler/feed.go` の `categoryOrder` (`TestCategoryOrderMatchesSpec` が見張る)、`board.ts` の `byBox`、`category-icons.ts`、`about.tsx` の `categoryTexts`、`category-suggestion.server.ts` の `criteria` (後の 4 つは `Record<Category, …>` なので、漏れると型エラー)、`llms.txt` (見張りなし)。
- 件数の決め打ち: `openapi.yaml` のコメント「固定 6 カテゴリ」だけ。サイト案内の件数は `category.options.length`。
- 残る 6 つの相対の順は変わらないので、既存の Digest の並びは変わらない。

## R6. 仮のアイコン

- **Decision**: 既存の `icons/chart-line.tsx` (`ChartLine`)。
- **Rationale**: カテゴリのアイコンにまだ使っておらず、成長の意味に取れる。今はトップの構成図の GA4 にだけ出ている。`globe`・`cog`・`archive`・`repeat` などは別の意味に読める。
