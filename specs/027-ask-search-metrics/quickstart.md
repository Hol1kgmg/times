# Quickstart: /ask と timeline の検索の効果を測る

## 自動の確認

```sh
just lint && just test
just fe-typecheck
```

## 手で確かめる (ブラウザの DevTools の Network で `/open` を見る)

前提: `just be-dev` と frontend の開発サーバー。`/ask` は内蔵 AI を使える Chrome で。

| 操作 | `/open` に出る本文 |
|---|---|
| トップで記事を開く | `article_click` + `placement: "top"` |
| `/timeline` で検索を開き 1 文字打つ (続けて打つ) | `timeline_search` が 1 回だけ |
| 検索で候補を選び、移った先の記事を開く | `article_click` + `placement: "timeline_search"` |
| 続けて別の記事を開く | `placement: "timeline"` |
| `/ask` で問いを送り、答えを待つ | (待つ間は何も出ない) |
| 答えが出る | `ask_search` + `outcome: "answered"`, `durationBand`, `recommendedCount`, `away: false` / 続けて `ask_answer_view` |
| 推薦の記事を開く | `article_click` + `placement: "ask"` |
| 問いを送り、止めるボタンで止める | `ask_search` + `outcome: "stopped"` |
| 問いを送り、`#timeline` へ移って答えを待つ | `ask_search` + `outcome: "answered"`, `away: true` |
| 問いを送り、リロードする | `ask_search` + `outcome: "left"` (Preserve log を付けて見る) |
| リロード後に履歴から前のやりとりを開き、記事を開く | `ask_answer_view` は出ず、`placement: "ask_history"` |

本番の GA4 に届いたかは、GA4 の DebugView で確かめる (カスタムディメンションの登録はコンソールで別に行う)。
