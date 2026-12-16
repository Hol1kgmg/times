# Quickstart: 悩みに近い記事を AI と探す (specs/024)

## 自動の確認

```sh
just lint && just test     # findArticles・入力の境界・推薦の検証の Vitest
just fe-typecheck
just fe-test-e2e webmcp    # timeline の search_articles (e2e 用 backend の手順は .agents/rules/quality.md)
```

期待: すべて通る。`webmcp` に、タイムラインで `search_articles` を呼ぶと読み込み済みの記事が JSON で返る 1 本が増える。

## 手で確かめること

前提: `just be-dev` と `just fe-dev` が動き、公開の Digest が数日分ある。

| # | 環境 | 操作 | 期待 |
|---|---|---|---|
| 1 | Prompt API が使えるデスクトップの Chrome | サイドバーの `#ask` を開く | 送る操作が出る (またはモデルの準備のボタン)。開いただけではダウンロードが始まらない |
| 2 | 同上、`downloadable` | 準備のボタンを押す | 進み具合が出て、終わると送れる |
| 3 | 同上 | 読み込んだ記事に関係する悩みを送る | 1〜5 件の記事が日付・理由付きで出る。タイトルで記事を開ける |
| 4 | 同上 | 関係しない悩み (例: 料理の献立) を送る | 「近い記事は見つからなかったです」 |
| 5 | Prompt API がない環境 (モバイル、Playwright の Chromium) | `/ask` を開く | 使えないことと、外部の AI からタイムラインのツールを使えることが出て、送れない |
| 6 | 狭い画面 | モバイルヘッダーのメニューを開く | `#timeline` の次に `#ask` |
| 7 | WebMCP を有効にした Chrome | `/timeline` で `search_articles` を呼ぶ | [contracts/search-articles-tool.md](contracts/search-articles-tool.md) の形で返る。`/ask` に移るとツールがない |
| 8 | DevTools の Network | `/ask` で相談する | 相談のあいだにサイトへの通信が起きない |
