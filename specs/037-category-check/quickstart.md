# Quickstart: AI の判定との比較とまとめて反映を確かめる

## 自動

```sh
just lint && just test && just fe-typecheck
just be-dev-e2e                    # 別の端末。8081 の health を待つ
just fe-test-e2e category-check
docker compose stop api-e2e
```

e2e では、偽の AI (`frontend/e2e/cloudflare-workers.ts`) がタイトルの印のとおりに判定し、反映して公開画面のカテゴリが変わるところまで通す。印のない記事は「判定できず」になる。

## 反映の API (実 DB)

e2e 用の backend に対して、`backend/api/http/` の例で `recategorizeArticles` を呼ぶ。

| 確かめること | 期待する結果 |
|---|---|
| 一緒に変わる子のある記事を変える | 記事と子が変わり、載っているすべての日付が `entryDates` に入る |
| 同じ要求をもう一度送る | `failed` は空で、同じ日付が返る |
| `from` が今と違い、`category` とも違う | `category-changed` で、記事は変わらない |
| 下書きにしかない記事を混ぜる | その記事だけ `not-reviewable` で、残りは変わる |

## 本番 (デプロイの後)

1. メニューの「AI の判定とのズレ」を開き、1 か月分を判定する。記事と公開画面が変わらないことを確かめる
2. 途中で中止し、続きから判定する
3. まとめと記事ごとの件数を見比べ、CSV を保存する。表計算ソフトで文字化けせず、しきい値ごとの割合を同じ値で計算できることを確かめる
4. しきい値を上げて対象を数件に絞り、反映する。公開画面にすぐ出ることを確かめる
5. Workers AI のダッシュボードで使用量を見て、1 日に判定できる件数を research.md の R3 に書く
