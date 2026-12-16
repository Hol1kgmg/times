# Contract: `/open` が受け付けるイベント

`POST /open` の本文 (JSON)。`open.server.ts` の zod の `discriminatedUnion("event", ...)` が正。どれも `clientId: uuid` を持つ。列挙・範囲の外は 400 で断り、GA4 へ送らない。

| event | 本文 (clientId 以外) | GA4 のイベント名 | GA4 の params |
|---|---|---|---|
| `article_click` | `articleId`, `url`, `entryDate`, **`placement`** (`articlePlacements`) | `article_click` | 今のもの + `placement` |
| `ask_ai` | `articleId`, `service`, `entryDate`, **`placement`** (`askAiPlacements`) | `ask_ai` | 今のもの + `placement` |
| `ask_search` (新規) | `outcome` (`askOutcomes`), `durationBand` (`durationBands`), `recommendedCount?` (int 0〜5、`answered` のときだけ), `away?` (boolean、`answered` / `failed` のときだけ) | `ask_search` | `outcome`, `duration_band`, `recommended_count`, `away` |
| `ask_answer_view` (新規) | なし | `ask_answer_view` | なし |
| `timeline_search` (新規) | なし | `timeline_search` | なし |
| `page_view` | 変えない | `page_view` | 変えない |

- すべての GA4 イベントに既存と同じく `engagement_time_msec: 1` を付ける。
- `recommendedCount` と `away` は outcome との組み合わせを zod で縛る (`answered` 以外で `recommendedCount` があれば断る)。
- `away` は GA4 のパラメータに文字列 `"true"` / `"false"` で送る (カスタムディメンションで集計しやすいため)。
- 送らない値: 悩みの文、探す語、理由の文、推薦した記事の ID、やりとりの ID、ms の生の値。
