# Research: 記事の再掲載と関連記事

## R1. 記事と掲載を分ける

- **Decision**: `articles` を記事そのもの (url, title, description, category, created_by, created_at) に絞り、掲載を `digest_articles (digest_id, article_id, parent_id, position, is_hot)` に移す。`article_links` は `digest_articles.parent_id` に吸収して消す。
- **Rationale**: 再掲載は「同じ記事がもう 1 つの Digest に載る」ことで、記事の行を増やさずに表せる (FR-001)。並び・HOT・親子が日ごとに変わる (FR-002)。日をまたいだ関連記事は `article_id` で引ける。
- **Alternatives considered**:
  - 再掲載の行を `articles` に複製し、`reposted_from` で元を指す: URL の一意性を部分 index に弱める必要があり、タイトルが日ごとにずれる
  - `article_links` の親を過去の Digest の記事にする: migration は要らないが、再掲載がその日の並びと HOT を持てず、子が記事に固定される (v1 の子が全期間で 1 つの集合になる)
  - URL の重複を許す (issue #81 の原案): 新しい記事に出会う体験が損なわれる

## R2. 親子と孫の禁止をどこで守るか

- **Decision**: 親は `FOREIGN KEY (digest_id, parent_id) REFERENCES digest_articles (digest_id, article_id)` で同じ Digest に縛る。孫は今と同じく API の形 (`ChildArticle` / `NewChildArticle` が children を持たない) で塞ぎ、DB では縛らない。
- **Rationale**: 書き込み口は `insertArticles` の 1 か所で、入力の形が 2 階層なので孫は作れない。DB で縛るには「親の parent_id が NULL」を見る複合 FK と生成列が要り、守るものに対して重い。
- **Alternatives considered**: トリガー、生成列 + 複合 FK。どちらも書き込み口が 1 つのうちは不要。

## R3. 子の並び順

- **Decision**: `position` は今と同じ Digest 内の通し番号 (親、その子、次の親…の順) にし、子の順は `position` の順で読む。`article_links.position` (親の中の順) は持たない。
- **Rationale**: 今の保存は子を親の直後に通し番号で入れているので、`position` の順と親の中の順は常に一致する。列を 1 つ減らせる。

## R4. 保存の流れ (作成・更新)

> 2 の振り分けは R10 で置き換えた。1・3〜5 の流れは残る。

- **Decision**: トランザクションの中で次の順に行う。
  1. 送られた URL のうち、登録済みで、この Digest にまだ載っていない記事を引く (`ListNewlyAddedRegisteredArticles`)。あわせて、この Digest 以外の公開済み Digest に載っているかを引く
  2. 分類する (純粋関数 `classifyReposts`): 子として入れた → `url-already-registered`、公開済みの掲載がない → `url-already-registered`、子がない → `repost-needs-child`、子に登録済みの URL がある → その子が `url-already-registered`。どれにも当たらない親は再掲載
  3. この Digest の `digest_articles` を全部消す
  4. 記事を `articles` に upsert (`ON CONFLICT (created_by, url) DO UPDATE SET category, title`) し、`digest_articles` を入れ直す
  5. どの掲載もなくなった記事を消す (`DeleteOrphanArticles`)
- **Rationale**: `digest_articles` は外から id で参照されないので、全消しして入れ直してよい (今の `article_links` と同じ扱い)。記事の行は upsert で残るので id は保たれる (issue #114)。判定は 1 で「この Digest にまだ載っていない」記事に限るので、FR-009 (載っている再掲載は確かめ直さない) をそのまま満たす。
- **Alternatives considered**: 掲載を行ごとに upsert する。並べ替えの途中で position の unique がぶつかり、今と同じ DEFERRABLE の工夫が要る。全消しなら不要。
- **ponytail**: 判定 (1) と書き込み (4) の間に、別の保存が同じ URL を新規に入れると、その URL は判定を通らずに掲載される。管理者 1 人の前提で許容し、`ponytail:` コメントに残す。並行の保存が要るなら `LockDigestDates` と同じ advisory lock を URL にもかける。
- **ponytail**: 編集で、すでに載っている再掲載を子へ動かすと、2 の判定を通らない (FR-009 のため)。表示は子として正しく出るので許容する。

## R5. 「〜に掲載」の日付 (FR-010)

- **Decision**: 記事を読むクエリで、その記事が載っている公開済み Digest のうち、表示中の Digest より前の日付の最小値を `first_published_on` として返す。OpenAPI では `Article.firstPublishedOn` (date、任意)。子 (`ChildArticle`) には持たせない。
- **Rationale**: 保存せずに導けるので、元の Digest を非公開にした・削除した場合 (Edge Cases) も自動で追従する。下書き・非公開を数えないのは、一般の閲覧者に見えない掲載を根拠にしないため (R14)。前の日付に限ることで、元の日の Digest に後の再掲載の日付が出ない。子は新規の記事に限るので、前の掲載を持たない。

## R6. 再掲載したことを伝える (FR-006)

> R11 で置き換えた。`SavedDigest` と `?reposted` は消す。

- **Decision**: 作成・更新のレスポンスを `SavedDigest` (`Digest` + `repostedUrls`) にする。サーバー関数は `repostedUrls` が空でなければ、いつもの遷移先 (トップ・一覧) ではなく、その Digest の編集画面へ `?reposted=<URL>...` 付きで移す。編集画面は該当の記事行のメタ行に「再掲載として登録しました」を出す。
- **Rationale**: 保存は成功時に redirect する作りで、遷移先のトップや一覧には記事行がない。編集画面に戻せば、案内を見たその場で行を外して保存し直せる (spec の「不要なら外す」)。どれが今回の保存で再掲載になったかは backend だけが知っている (R4 の 1) ので、レスポンスで返す。
- **Alternatives considered**:
  - 保存前に「再掲載になります」と出す: 確認の API が 1 つ増える。会話で後から伝える方に決めた
  - トースト 1 つで件数だけ伝える: どの行か分からず、外すときに探す必要がある
  - `Article.firstPublishedOn` から frontend で導く: 更新では、保存前から載っていた再掲載と区別できない

## R7. 表示の印の置き場所

> 公開ページの印は R12 で置き換えた。編集画面のメタ行の置き場所は残る。

- **Decision**: 公開ページ (`DigestPost`) では、再掲載の親の記事行のタイトルの下に、メタ行として「再掲載」(`.t-meta`、`--color-text-faint`) を出す。編集画面 (`LinkMeta`) では、ホスト名の後ろに「再掲載 · 10月3日(土)に初掲載」を faint で出し、保存直後の行には「再掲載として登録しました」(`--color-accent`、`AI が振り分けました` と同じ扱い) を足す。子がないための拒否は「再掲載には新しい記事を子に付けてください」(`--color-danger`、`既に登録済みです` と同じ扱い) で出す。
- **Rationale**: 公開ページの記事行のタイトルの後ろには、AI のアイコン・炎・吹き出しの幅の決まりがあり (frontend-ui-design のホットトピック・AI のアイコンの項)、そこへ文字を足すと折り返しとホバーの範囲の決まりが崩れる。下の行にすれば、それらに触れない。編集画面はもともとメタ行を持つので、そこに足す。
- **Storybook**: 見た目は `digest-post.stories.tsx` に `Repost` を、`link-meta.stories.tsx` に `Reposted` / `RepostNotice` / `RepostNeedsChild` を足して確かめる (contracts/ui.md)。

## R8. 件数とドメインの集計

- **Decision**: 件数 (`countArticles`、索引の記事数) は掲載の数で数える。再掲載も 1 件。ドメインの候補 (`ListArticleDomains`) は記事の数で数える (再掲載で同じ記事を 2 回数えない)。
- **Rationale**: 件数は「その日に載っている数」(spec Assumptions)。ドメインの候補は「よく登録するサイト」で、同じ記事の再掲載で増えるのは意味がない。

## R9. 移行と戻し

- **Decision**: `000013_split_digest_articles` で、今の `articles` の行ごとに `digest_articles` を 1 行作り (`parent_id` は `article_links` から)、その後で `article_links` と `articles.digest_id / position / is_hot` を消す。down は各記事のいちばん古い掲載を `articles` に戻し、ほかの掲載 (再掲載) は捨てる。
- **Rationale**: 今は記事 1 つにつき掲載 1 つなので、up は情報を失わない (FR-015)。down は再掲載を表せない形に戻すので、失うことを migration のコメントに 1 行残す。

## R10. 再掲載を明示的な参照にする (2026-11-17 の見直し)

> 保存先 (`digest_articles.is_repost`) は R14 で置き換えた。`RepostArticle` で送ること、記事を書き換えないことは残る。

- **Decision**: 再掲載は `RepostArticle` (`repostOf` + `category` + `children`) として送り、`digest_articles.is_repost` に持つ。記事の行は書き換えない。登録済みの URL を普通の親・子として送ったら、カテゴリやタイトルが同じでも断る。子は必須にしない。再掲載できるのは、保存する Digest より前の日付の公開済み Digest に載っている記事だけ。
- **Rationale**: 初版は URL から再掲載を導き、同じ upsert で元の記事のタイトル・カテゴリを書き換えていた。過去の日の表示が再掲載のたびに変わる。参照として分ければ、記事を書き換える経路が元の日の編集だけになる。前の日付に限るのは、表示の「〜に初掲載」と保存の条件を同じ基準にするため (後の日付を参照すると、前の日に「後の日に初掲載」と出るねじれが起きる)。子を必須にすると、前後の日付の判定と合わせて制御が増える割に守るものが少ない。
- **Alternatives considered**:
  - 普通の親でカテゴリが違うときだけ断る: 同じカテゴリならタイトルの書き換えが通ってしまう
  - 掲載にカテゴリの列を持つ: 元の日の掲載と記事のカテゴリが二重になり、元の日の編集で揃え直す処理が要る。表示のカテゴリは子から導ける (FR-014)
  - `NewArticle` に `repost: boolean` を足す: 再掲載では使わない `title` が必須のまま残る

## R11. 断られた行を自動で再掲載に切り替える

- **Decision**: `url-already-registered` の Problem に `repostable` (URL・元のタイトル・カテゴリ・初掲載日) を足す。編集画面はその行を再掲載に切り替え、「再掲載にしました」と出す。保存し直しは管理者が押す。
- **Rationale**: 登録済みかどうかは保存して初めて分かる (確認の API を増やさない)。切り替えに要る元の記事の情報を同じレスポンスで返せば、行の見た目 (タイトル・日付) をすぐ再掲載の形にできる。自動で保存し直すと、どの行が変わったかを見ないまま公開されうる。
- **Alternatives considered**: 行のメニューに「再掲載にする」を置く。押す前に一度断られる必要があるのは同じで、手数だけ増える。

## R12. 再掲載の行と投稿のカテゴリ

- **Decision**: 子のある再掲載の親は細い行 (小さな favicon・「再掲載」の印を前に・`.t-body` の muted のタイトル) で出し、投稿のカテゴリは子があれば子のカテゴリにする。HOT は付けない。
- **Rationale**: 再掲載の日の主役は続報の子で、親は「何の続きか」を示すだけ。子のない再掲載はその行自体を読ませたいので、普通の大きさのまま印だけ付ける。子の都合でカテゴリを選べないと、続報が話題と違うカテゴリに入る。

## R13. 子の HOT

- **Decision**: `digest_articles.is_hot` を子でも独立に使う。保存は「親の HOT か、子自身の HOT か」。印は HOT の親か、HOT でない親の下の HOT の子に出す。
- **Revision 5 (2026-11-28, issue #265)**: 子の HOT に親の HOT を写すのをやめ、子自身の HOT だけを保存する。印は HOT の親と HOT の子の行にそれぞれ出す。写していると、日付の変更で親が再掲載になって HOT を落とすときに子の HOT も読むたびに落とす必要があり、子が自分で HOT だったかも区別できない。既存の写した値は migration 000014 で落とす
- **Revision 6 (2026-12-28)**: 投稿のカテゴリを組に 1 つと決めるのをやめ、子のカテゴリごとに組を分ける。分け方は保存せず、読むときに子のカテゴリから導くので、スキーマの変更はない
  - 却下: 保存でカテゴリが変わることを行に出す。変わること自体は残り、文言を読まないと気付けない
  - 却下: その日に初めて載せた子のカテゴリで組ごと出す。再掲載の子が自分と違うカテゴリの投稿に出たままになる
  - 却下: 再掲載の子だけを親なしで出す。何の続報か分からなくなる
- **Rationale**: 列はもうある (子は親の値を写していただけ)。○× (親 HOT・子は HOT でない) は ○○ と表示が同じで区別する意味がないので作らない。既存のデータは子が親の値を写しているので、移行なしで表示が変わらない (FR-015)。

## R14. 再掲載を保存せず、掲載の日付と公開状態から導く (2026-11-18 の見直し)

- **Decision**: `digest_articles.is_repost` と、それに掛けた CHECK・部分 UNIQUE を消す。記事の掲載のうち Digest の日付がいちばん古いもの (下書き・非公開を含む) を元の掲載、それ以外を再掲載の掲載として読むたびに導く。公開ページの「再掲載」の印と細い行は、表示中の Digest より前の日付の公開の掲載 (`first_published_on`) があるときだけ出す。再掲載の掲載の形 (親だけ・HOT なし) は handler が保存のたびに確かめる。
- **Rationale**: 保存した `is_repost` は、元の掲載を外す・元の Digest の日付を後ろへずらす・元の掲載を再掲載に変える操作のあとも残り、元の掲載のない記事 (タイトル・カテゴリを編集できず、URL を元の掲載に戻せない) や、元より前の日付の再掲載ができる。日付から導けば、どの操作のあとも元の掲載が 1 つに決まる。印を公開の掲載だけで決めるのは、一般の閲覧者が下書き・非公開の Digest を見られず、元の Digest を非公開にすると前の記事が見当たらない「再掲載」が出るため。編集の範囲 (元の掲載) と閲覧者に見せる根拠 (公開の掲載) は決めることが違うので、別の値にする。
- **Alternatives considered**:
  - `is_repost` を残し、元の掲載を外す・日付を変える・非公開にする操作で再掲載があれば断る: 状態を変える操作がすべて再掲載を見に行き、仕様の「後から状態が変わっても再掲載を取り消さない」と合わない
  - 元の掲載を「いちばん古い公開の掲載」にする: 下書き・非公開にしか載っていない記事に元の掲載がなくなり、タイトルを編集できる行が消える
  - 登録済みの URL を普通の親で送ったら、そのまま再掲載として保存する: 初版の振り分けに戻り、送った title・category の扱いが曖昧になる (R10)
