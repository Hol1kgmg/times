# Research: 解析のロールの AI が、登録済みの記事を期間で読み、検索・絞り込みする

## R1. backend の口: 新しい操作を 1 つ足す

- **Decision**: `GET /digests/range?after=&before=` (`listDigestsInRange`) を足し、`security` は `analystAuth` だけにする。応答は既存の `DigestPage` (`{digests: Digest[]}`) をそのまま使い、記事は `toDigest(..., public=false)` で表示しない記事も中身ごと返す (`getDigestByDate` と同じ)。
- **Rationale**: 期間で全状態の Digest を返す操作がない。`listPublishedDigests` は公開だけ、`getDigestByDate` は 1 日ずつ、`listDigests` は記事を含まない。`DigestPage` と `Digest` は状態 (`status`)・`hidden`・`repost`・`hot`・`children`・`description`・`listed` を持つので、新しいスキーマは要らない。
- **Alternatives considered**:
  - 既存の `listDigests` と `getDigestByDate` に `analystAuth` を足す: handler を変えずに済むが、1 年分で最大 366 回呼ぶことになる。却下。
  - `listPublishedDigests` に `status` の引数を足す: `after` を渡すと `before` を見ないページ送りの意味と、範囲の意味が混ざる。管理者のタイムラインの操作を AI に開くことにもなる。却下。
  - 管理者 (`bearerAuth`) にも付ける: 今の画面で読めるので要らない (spec Assumptions)。

## R2. 期間の検証の置き場所

- **Decision**: `after`・`before` は OpenAPI で `required` かつ `format: date` にする (抜け・形の違いは validator が 400)。`after < before` と「間に入る日付が 366 日以内」は形式で書けないので、handler の業務ルールとして純粋な関数で判定し `apperr.ValidationFailed` を返す。frontend はサーバー関数とツールの入力の zod で同じ判定を `refine` で行う。
- **Rationale**: quality.md の層の分担 (形式は OpenAPI、形式で書けない規則は handler) と、2 つの信頼境界を両方通す規則に従う。
- **数え方**: 間に入る日付 = `before − after − 1` 日。366 日以内なら、うるう年を含む暦の 1 年 (`after=2027-12-31`、`before=2029-01-01` で 366 日) が収まる。

## R3. SQL

- **Decision**: `ListDigestsInRange` を `digests.sql` に足す。`entry_date > after AND entry_date < before`、管理者の Digest (`created_by IN (... lower(login) = lower(admin_login))`、`ListPublishedDigests` と同じ)、`ORDER BY entry_date DESC`。記事は既存の `ListArticlesByDigests` で 1 回にまとめて引く。
- **Rationale**: `publishedWithArticles` → `toDigests` の流れをそのまま使える。`toDigests` は `public=true` に固定なので、`public` を引数にする (呼び出し 3 か所に `true` を渡す)。
- **Alternatives considered**: `created_by` を見ない (`GetDigestByDate` の ponytail と同じ): 管理者でない利用者が増えたときに他人の下書きが混ざる。条件は 1 行で足りるので入れる。

## R4. ツールの置き場所と ADR 0014

- **Decision**: 新しいページ `/ai/articles` を作り、解析のロールのセッションのときだけツール `find_registered_articles` を 1 つ登録する。`/ai/login` には置かない。
- **Rationale**:
  - quality.md の「閲覧だけのツールは書き込みのツールと同じ画面に登録しない」に合わせる。`/ai/login` には `login_with_token`・`logout` がある。
  - ツールの出し分けは認可ではない (ADR 0014 Decision 3)。認可は backend の `analystAuth` が行う。出し分けは、ほかのロールの AI に使えないツールを見せないためにする。
- **ADR 0014 Decision 1 (サーバー関数を包むだけのツールは作らない) の例外**: このツールはサーバー関数を呼ぶ。ADR の Non-goals は「画面に出していない**公開**データを読むツール (HTML と RSS で足りる)」を外すが、下書き・非公開・隠した記事は HTML にも RSS にも出ない。AI のセッションは HttpOnly Cookie にしかなく、ヘッドレスブラウザの AI が読む手段はブラウザの中のツールだけになる。`/ai/login` の例外と同じ理由なので、ADR 0014 に節を足して記録する。
- **Alternatives considered**: 画面に期間の入力欄と一覧を出し、ツールは画面の state を読む: Decision 1 には沿うが、人が使わない画面を作ることになる。却下。

## R5. 検索と絞り込み

- **Decision**: `pages/ai-articles/model` に、`Digest[]` を掲載の行に平らにする関数と、検索語・条件で絞る関数を置く。概要の切り詰めは `shared/lib/find-articles.ts` の `shortDescription` を使う。
- **Rationale**: タイムラインの `findArticles` / `listedArticles` は公開ページ用で、`hidden`・再掲載・非公開の場所を除き、Digest の状態も持たず、検索はタイトルだけ。意味が違うので、共通にせず別に書く。当たった語の数を数える処理は 2 行なので共通化しない。
- **掲載の数え方**: `listed=false` の親 (子のために呼び出しただけの親) は、その日の掲載ではないので行にしない。子の `parentId` には入れる。再掲載は掲載ごとに 1 行にする。
- **ドメイン**: URL のホストが指定と同じか、そのサブドメイン (`host === d || host.endsWith("." + d)`) なら当たる。大文字小文字は区別しない。
- **件数**: 既定 20・最大 50 (タイムラインのツールと同じ)。上限を超えたら `truncated: true`。

## R6. 受け取る量

- **Decision**: 1 年分の Digest を一度に受け取る。ponytail コメントで上限を残す。
- **Rationale**: 1 日の記事は数十件で、1 年でも数 MB に収まる見込み。重くなったら、検索と絞り込みを SQL に移す。
