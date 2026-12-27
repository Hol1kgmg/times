# Contracts: 解析のロールの AI が、登録済みの記事を期間で読み、検索・絞り込みする

## backend: `GET /digests/range` (`listDigestsInRange`)

```yaml
/digests/range:
  get:
    operationId: listDigestsInRange
    description: after と before の間 (どちらも含まない) の Digest を、ステータスを問わず記事ごと日付の新しい順に返す。表示しない記事も中身ごと返す。間に入る日付は 366 日以内。解析のロール専用 (specs/034)
    security:
      - analystAuth: []
    parameters:
      - { name: after, in: query, required: true, schema: { type: string, format: date } }
      - { name: before, in: query, required: true, schema: { type: string, format: date } }
    responses:
      "200": { content: { application/json: { schema: { $ref: "#/components/schemas/DigestPage" } } } }
      "400": validation-failed (抜け・形の違い、after が before より前でない、間が 366 日を超える)
      "401": 解析のロールの有効なセッションでない (管理者・ほかのロール・期限切れ・失効を含む)
```

| 入力 | 応答 |
|---|---|
| 解析のセッション、`after=2026-01-01`、`before=2026-01-10` | 200、1/2〜1/9 の Digest (全状態) |
| 期間に Digest がない | 200、`{digests: []}` |
| `before` がない | 400 |
| `after=2026-01-10`、`before=2026-01-10` | 400 |
| `after=2027-12-31`、`before=2029-01-01` (間 366 日) | 200 |
| `after=2026-01-01`、`before=2027-01-03` (間 366 日超) | 400 |
| 運用・収集のセッション、管理者のセッション、なし | 401 |

## frontend: サーバー関数 `listRegisteredDigests`

- `GET`。入力は `{ after, before }` を zod で検証 (期間の規則を `refine`)。
- AI の Cookie (`readAiToken`) の `AiToken` で backend を呼ぶ。返り値は `digestPage.parse` を通す。
- Cookie がない・401 (期限切れ・ロール違い) は `undefined`。ツールが「解析のロールでログインし直してください」を返す。

## WebMCP: `/ai/articles` の `find_registered_articles`

- 登録するのは、`__root.tsx` の `beforeLoad` で照合した AI のセッションのロールが `analyst` のときだけ。
- `annotations: { readOnlyHint: true, untrustedContentHint: true }`。タイトルと概要は外部のサイト由来。
- 入力と返り値は [data-model.md](../data-model.md) のとおり。入力の誤りは `isError` で直し方を返す (ADR 0014 Decision 5)。
