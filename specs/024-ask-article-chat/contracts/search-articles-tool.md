# Contract: WebMCP ツール `search_articles` (タイムライン)

adr/frontend/0014 の `defineTool` / `registerTool` で登録する。

- **登録する画面**: `/timeline` のみ。effect で登録し、離れたら `AbortSignal` で外す。読み込み済みの Digest は ref で読み、読み足しのたびに登録し直さない (0014 の `article-tools.ts` と同じ)。
- **閲覧者**: 全員 (未ログインも)。
- **annotations**: `{ readOnlyHint: true, untrustedContentHint: true }`

## description (500 字以内)

> z_times.dev のタイムラインに今読み込まれている記事を、タイトルで探す。本文は探せない。keywords に複数の語 (類義語や英語) を渡すと、どれかを含む記事を広く探せる。当たった語が多い順、同じなら新しい順に返す。まだ読み込んでいない日付の記事は出ない。

各引数の説明は `.describe()` で引数に書く (0014 More Information)。

## input (Zod → JSON Schema)

`shared/lib/find-articles.ts` の `findArticlesInput` をそのまま使う ([data-model](../data-model.md#findarticlesinput-検索の条件))。

```json
{ "keywords": ["認証", "OAuth"], "category": "セキュリティ", "from": "2026-11-01", "to": "2026-11-30", "limit": 20 }
```

## 返事 (成功)

`content[0].text` が次の JSON 文字列:

```json
{
  "articles": [
    { "id": "0b6c…", "title": "…", "url": "https://…", "entryDate": "2026-11-20", "category": "セキュリティ" }
  ],
  "truncated": false
}
```

## 返事 (入力の誤り)

`registerTool` の既定どおり、`z.prettifyError` の文を `isError: true` で返す。keywords が空だけのとき、`from > to` のとき、`limit` が範囲外のとき。
