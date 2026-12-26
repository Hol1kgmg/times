# Contract: タイムラインの WebMCP ツール

adr/frontend/0014 の `defineTool` / `registerTool` で登録する。3 つとも:

- **登録する画面**: `/timeline` のみ。1 つの effect で登録し、離れたら `AbortSignal` で外す。読み込み済みの Digest は ref で読み、読み足しのたびに登録し直さない。
- **閲覧者**: 全員 (未ログインも)。
- **入力の誤り**: `registerTool` の既定どおり、`z.prettifyError` の文を `isError: true` で返す。

各引数の説明は `.describe()` で引数に書く。

## `read_digests`

- **annotations**: `{ readOnlyHint: true, untrustedContentHint: true }`
- **description**:

  > z_times.dev のタイムラインに今読み込まれている Digest (日付ごとの記事リンク) を、新しい日から最大 7 日分読む。記事ごとにタイトル・URL・カテゴリ・HOT・概要・再掲載かどうかと、同じ話題の続報 (children) を返す。語を決めずに全体を眺めるときに使う。7 日より多ければ next.to を to に渡すと続きを読める。loaded は読み込み済みの期間で、その外の日の記事はない。

- **input**: [data-model の ReadDigestsInput](../data-model.md#readdigestsinput-読むツールの入力)

  ```json
  { "from": "2026-12-01", "to": "2026-12-26", "category": "セキュリティ" }
  ```

- **返事 (成功)**: `content[0].text` が [ReadDigestsResult](../data-model.md#readdigestsresult-読むツールの返り値) の JSON 文字列

  ```json
  {
    "loaded": { "from": "2026-11-26", "to": "2026-12-26" },
    "digests": [
      {
        "entryDate": "2026-12-26",
        "articles": [
          {
            "id": "0b6c…", "title": "…", "url": "https://…", "category": "セキュリティ",
            "hot": true, "repost": false, "description": "…",
            "children": [{ "id": "1c7d…", "title": "…", "url": "https://…", "category": "セキュリティ", "hot": false }]
          },
          { "concealed": true, "category": "その他", "children": [] }
        ]
      }
    ],
    "next": { "to": "2026-12-18" }
  }
  ```

## `search_articles` (specs/024 の契約に項目を足す)

- 入力・description・annotations は [specs/024 の契約](../../024-ask-article-chat/contracts/search-articles-tool.md) のまま。
- **返事 (成功)**: 記事ごとに `hot`・`description` (あれば)・`parentId` (子のとき) を足す。

  ```json
  {
    "articles": [
      { "id": "1c7d…", "title": "…", "url": "https://…", "entryDate": "2026-11-20", "category": "セキュリティ", "hot": false, "description": "…", "parentId": "0b6c…" }
    ],
    "truncated": false
  }
  ```

## `show_article`

- **annotations**: なし (画面のスクロールとフォーカスを変えるので `readOnlyHint` を付けない。決まった文だけを返すので `untrustedContentHint` も付けない)
- **description**:

  > z_times.dev のタイムラインで、指定した記事の行までスクロールしてフォーカスし、閲覧者に見せる。id と entryDate は read_digests か search_articles の返り値をそのまま渡す。

- **input**: [ShowArticleInput](../data-model.md#showarticleinput-示すツールの入力)

  ```json
  { "id": "0b6c…", "entryDate": "2026-12-26" }
  ```

- **返事 (成功)**: `記事を表示しました`
- **返事 (見つからない)**: `isError: true` で `読み込み済みの {entryDate} の Digest に、この id の記事はありません。read_digests か search_articles で id と entryDate を確かめてください`
- **画面内検索のモーダルが開いているとき**: 閉じてから示す。
- **計測**: 示した記事のクリック・AI に解説は `timeline` のまま記録する (`timeline_search` にしない)。
