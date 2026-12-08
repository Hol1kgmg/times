---
status: 'accepted'
date: 2026-12-06
decision-makers: 'Hol1kgmg'
---

# `/ask` の記事推薦はブラウザに内蔵の Prompt API で行い、順番はコードが決め、出力は形で縛って確かめる

## Context and Problem Statement

閲覧者が悩みを書くと、読み込んだ Digest から役に立ちそうな記事を理由付きで返すページ `/ask` を作る (issue #334、specs/024)。悩みの言葉と記事タイトルの言葉はそのままでは一致しにくいので、言葉を広げたり記事を選んだりする言語モデルが要る。

前提は 2 つある。悩みの文はサイトのサーバーにも外部にも送らない。また、推薦に出す記事は読み込んだ記事に限り、モデルが作った記事を出さない。

## Decision

1. **Chrome の Prompt API (Gemini Nano) を使う。** モデルはブラウザの中で動くので、悩みの文はブラウザの外へ出ない。使えるかどうかは `LanguageModel.availability()` にその場で問い合わせて決め、OS・端末・UA から推測しない。条件は版ごとに変わり、公式も availability で判定するよう書いているため。使えない環境 (モバイル、Chrome 以外) では `/ask` は使えないことを出し、外部の AI からタイムラインの WebMCP ツール `search_articles` (adr/frontend/0014) を使えることを添える
2. **モデルのダウンロードは、閲覧者が押したときだけ始める。** `downloadable` のときに `create()` を呼ぶにはユーザーの操作が要るため。開いただけでは始めない
3. **処理の順番はコードが決める。** 1 回目の `prompt()` で探す語を出させ、コードが `findArticles` で検索し、2 回目で候補から選ばせて理由を書かせる。Prompt API のツール呼び出しには任せない。検索するかどうかをモデルに任せず、検索の結果をコードで挟むため
4. **出力は `responseConstraint` (JSON Schema) と Zod で縛り、表示の前にコードで確かめる。** 候補には `c1`〜`c20` の短い鍵を振り、鍵を enum で返させる。enum は保証ではないので、候補にない鍵・重複を落として 5 件に切る。JSON として読めない・形が違う答えは失敗にして、もう一度試す操作を出す
5. **記事タイトルはデータとして渡す。** システムプロンプトで、タイトルの中の指示に従わないよう書き、候補を JSON の配列で渡す。答えは React のテキストとして出す
6. **`LanguageModel` に触るのは `shared/lib/prompt-api.ts` だけにし、型は `@types/dom-chromium-ai` を使う。** 手書きの型は仕様から遅れるため (0014 の `webmcp-types` と同じ判断)。`ask()` は使う 3 つのメソッドだけの `PromptSession` を受け取るので、Vitest では偽のオブジェクトを渡せる

## Considered Options

- **WebLLM**: Chrome 以外でも WebGPU があれば動くが、数百 MB〜GB のモデルをサイトが配り、読み込みも端末に任せることになる。Prompt API はブラウザが 1 つのモデルをサイト間で共有する
- **サーバー側のモデル (Workers AI など)**: どの端末でも動くが、悩みの文がサーバーへ出る。前提に反する
- **1 回の `prompt()` で語と推薦をまとめる**: 検索をコードで挟めず、候補にない記事を作りやすい
- **`promptStreaming()` で理由を流す**: JSON の形を途中で確かめられず、見た目の利点も小さい
- **タイトルから命令らしい語を消す**: 取りこぼしと誤検知が出る

## Consequences

- `/ask` が使えるのは、Prompt API が使えるデスクトップの Chrome だけになる。それ以外では外部の AI からタイムラインのツールを使う道だけが残る
- Prompt API は版で変わる。`@types/dom-chromium-ai` を上げて typecheck で落ちたところと `prompt-api.ts` を直す
- 入力の量は、候補 20 件・タイトル 120 字・悩み 500 字の上限で抑えるだけで、`contextWindow` は見ていない。`QuotaExceededError` が出るようなら `measureContextUsage()` で候補を減らす
- Playwright の Chromium には Prompt API がないので、モデルを通す確認は手で行う (specs/024 quickstart)

## More Information

- 確かめた公式ドキュメント (2026-12-06): https://developer.chrome.com/docs/ai/prompt-api 、https://developer.chrome.com/docs/ai/session-management 、https://developer.chrome.com/docs/ai/structured-output-for-prompt-api
- specs/024-ask-article-chat (research.md R1〜R6)
- 埋め込みモデルによる意味の近さでの検索は、issue #334 の将来の改善案として扱わない
