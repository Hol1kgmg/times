# Quickstart: タイムラインの WebMCP ツールの強化

## 自動の確認

```sh
just lint && just test   # Vitest: read-digests.test.ts と find-articles.test.ts
just fe-typecheck
just fe-test-e2e webmcp  # e2e 用 backend の手順は .agents/rules/quality.md
```

期待: すべて通る。`webmcp.spec.ts` のタイムラインの 1 本で、`search_articles` の返り値に `hot`・`parentId` が増え、同じ記事を `read_digests` で読めて、`show_article` で行にフォーカスが移る。

## 手で確かめること

前提: WebMCP を有効にした Chrome (`--enable-features=WebMCP`) か、kitesurf の `list_webmcp_tools` / `execute_webmcp_tool`。

| # | 操作 | 期待 |
|---|---|---|
| 1 | 未ログインで `/timeline` を開き、ツールの一覧を見る | `read_digests`・`search_articles`・`show_article` がある。[契約](contracts/timeline-tools.md) の注釈どおり |
| 2 | `read_digests` を `{}` で呼ぶ | 新しい日から 7 日分。`loaded` は公開範囲、8 日以上あれば `next.to` がある |
| 3 | 2 の `next.to` を `to` に渡して呼び直す | 続きの 7 日分が重ならずに返る |
| 4 | HOT・再掲載・子のある日を 2 の結果と画面で見比べる | 炎・「再掲載」の印・子の並びが一致する |
| 5 | `search_articles` で当たった子の `id` と `entryDate` を `show_article` に渡す | その行が画面の中ほどに来て、フォーカスが移る |
| 6 | 本番で 2 の返り値の文字数を測る (investigate-production skill) | 7 日分が 100 KB 前後に収まる。大きく超えたら research R1 を見直す |
| 7 | 画面内検索のモーダルを開いたまま 5 を行う | モーダルが閉じてから行が示される |
| 8 | 5 の後に記事を開く | 記事を開いた記録 (`reportArticleOpen`) の placement が `timeline` (`timeline_search` ではない) |
| 9 | `/` へ移ってツールの一覧を見る | 3 つともない |
