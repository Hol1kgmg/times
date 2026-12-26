# Research: タイムラインの WebMCP ツールの強化

## R1: 1 回で返す日数と、概要の長さ

- **Decision**: `read_digests` は 1 回で 7 日分まで。概要 (`description`) は読むツールと探すツールで共通に 100 字で切り、切ったら末尾に「…」を付ける。
- **Rationale**: ローカルの DB (2026-12-26 時点) では 1 日の記事は多くて 21 件、タイトル + URL で約 3 KB。概要はローカルに 1 件もなく、OG の概要は長いものだと数百字ある。1 記事は概要 100 字・タイトル・URL・項目名で JSON にして約 0.6 KB (日本語は 1 字 3 バイト)、1 日 20 件の 7 日で約 85 KB。切らないと記事のサイト次第で倍以上になる。100 字は OG の概要の冒頭 1〜2 文で、何の記事かを判断するには足りる。7 日はタイムラインが 1 回に読み足す日数 (`TIMELINE_PAGE_SIZE`) と同じで、公開範囲の 31 日を 5 回で読める。
- **Alternatives considered**:
  - 件数で区切る: 日の途中で切れると「その日に何があったか」を読み違える。
  - 概要を入力で出し入れする: 入力が増え、AI が付け忘れると判断の材料が欠ける。
  - 概要を切らない: 返り値の上限が記事のサイト次第になる。
- **確かめること**: 本番で 7 日分の返り値の大きさを測る (quickstart 6)。

## R2: 示した記事を計測でどう扱うか

- **Decision**: `show_article` で示した記事は「検索から移った」(`timeline_search`) として記録しない。今の `timeline` のまま。
- **Rationale**: 到達率は「選んだ記事のクリック ÷ 画面内検索を開いた回数」(specs/027)。示すツールは画面内検索を開かないので、`timeline_search` に数えると分母のないクリックが増え、1 を超えうる。spec の FR-014 を直した。
- **Alternatives considered**: placement に `webmcp` を足す: backend の enum と計測の集計まで変わる。WebMCP 経由の利用を測る要望はまだない。要るときに足す。

## R3: 示すツールの入力

- **Decision**: `{ id, entryDate }` の 2 つを必須にする。
- **Rationale**: 再掲載の親は同じ記事が複数の日に出るので、ID だけでは行が決まらない。探すツールも読むツールも日付を返すので、AI はそのまま渡せる。画面の行は今の `moveTo` が日付と URL で探すので、ID と日付から URL を引いて渡す。
- **Alternatives considered**: ID だけで、複数あれば新しい日を示す: 再掲載の親を指したつもりの日と違う行へ飛ぶ。

## R4: 画面内検索のモーダルが開いているとき

- **Decision**: 示すツールは、モーダルを閉じてから示す。閉じ方は画面内検索で記事を選んだときと同じ (`flushSync` で閉じてから `moveTo`)。
- **Rationale**: モーダルの後ろでスクロールしても閲覧者に見えない。今の `onClose` が同じ順で閉じてから移している (`timeline-page.tsx` のコメントのとおり、閉じる前に移すとフォーカスが引き戻される)。

## R5: 注釈

- **Decision**: `read_digests` と `search_articles` は `readOnlyHint: true` と `untrustedContentHint: true`。`show_article` はどちらも付けない。
- **Rationale**: webmcp-types の定義では `readOnlyHint` は「状態を変えず読むだけ」。示すツールは画面のスクロールとフォーカスを変える。返すのは決まった文だけで、外部の内容を返さないので `untrustedContentHint` も要らない。データは変えず、取り消しの効かない操作でもないので `destructiveHint` も付けない。

## R6: 登録の形

- **Decision**: `search-articles-tool.ts` を `timeline-tools.ts` に改め、1 つのフックで 3 つのツールを登録する。読み込み済みの Digest と「示す」の処理は ref で最新を読み、登録は 1 回。
- **Rationale**: 3 つとも同じ状態 (読み込み済みの Digest) を読み、同じ画面の寿命で外す (adr/frontend/0014 Decision 7)。読み足しのたびに登録し直すと、呼ばれている途中のツールまで外れる (今のフックのコメント)。
- **Alternatives considered**: ツールごとにフックとファイルを分ける: ref と登録の型が 3 回並ぶだけで、分ける理由がない。

## R7: 読むツールの返り値の形

- **Decision**: 構造化した JSON。記事は画面と同じく、カテゴリの固定順 (`groupByCategory`) → 日付の中の並び順。再掲載の印と HOT は `DigestPost` と同じ条件 (`firstPublishedOn` があるか、`!repost && hot`) で付ける。
- **Rationale**: SC-002 (画面と食い違う記事が 0 件) を満たすには、画面と同じ条件で印を作るしかない。トップの `get_latest_digest` の Markdown は概要と ID を持たず、HOT を先頭に抜き出すので親子の位置が画面と変わる。
- **Alternatives considered**: `digestMarkdown` を広げる: コピーボタンの Markdown まで変わる。
