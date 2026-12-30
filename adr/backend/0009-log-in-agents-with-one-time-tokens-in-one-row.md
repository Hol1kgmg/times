---
status: 'accepted'
date: 2026-12-20
decision-makers: 'Hol1kgmg'
---

# AI は 1 回だけ使えるトークンでログインし、登録・トークン・session を 1 行で持つ

## Context and Problem Statement

AI に運用の調査や記事の収集・解析をさせたい (issue #144、#269)。管理者の session を渡すと Digest の公開や編集までできてしまうので、権限を絞ったログインが要る (issue #280)。

issue #280 の案は、期限付きのトークンを AI がそのまま使い続ける形だった。この形では、渡した文字列が会話の記録などから漏れると、期限まで使われうる。

## Decision

**管理者が名前とロールを付けて AI を登録し、1 回だけ使えるログイン用トークンを発行する。AI はそれを session に引き換える。登録・トークン・session は `ai_agents` の 1 行に持ち、再発行で上書きする。**

- ログイン用トークンは発行から 10 分。session は 1・8・24 時間から選び、延長しない。DB には SHA-256 だけを置く
- 引き換えは 1 つの UPDATE で行う。SELECT と分けると、同時に使われたときに 2 つ成立しうる
- ログインの失敗は、理由を問わず同じ 401 にする
- ロールごとに security scheme (`operatorAuth`・`collectorAuth`・`analystAuth`・`editorAuth`) を分け、許すロールを操作に並べる。管理者の操作には `bearerAuth` だけを付ける
- 複数の scheme を並べた操作は、1 つ目が失敗しても次で通りうる。`AuthenticationFunc` は失敗を残すだけにし、応答は全部失敗した後に `ErrorHandler` で書く
- AI も frontend のサーバー関数を通る。backend を直接呼ばせない ([0003](0003-call-backend-from-server-functions-only.md))

**採らないもの**

- `sessions` テーブルに AI の session を入れる。`bearerAuth` の照合に当たり、ロールの確認を忘れると管理者として通るため
- トークンや session ごとに行を足す。再発行のたびに増え、掃除が要る
- `users.role`。AI は GitHub のアカウントを持たない

## Consequences

- Good, because 使った後のトークンが漏れても使えない
- Good, because 行は登録した名前の数から増えず、期限切れの掃除も要らない
- Good, because 再発行と無効化が 1 行の更新で済み、前の session も同時に切れる
- Good, because `openapi.yaml` に操作を足せば、AI に許すロールが契約に出る。管理者の操作に AI が届かないことは `TestAgentCannotUseAdminOperations` がすべての操作について確かめる
- Bad, because 過去のログインの履歴が残らない。AI が書いたデータは、トークンごとではなく登録の名前と日時で見つけ出す
- Bad, because 同じ名前で同時に動かせる AI は 1 つだけ
- Bad, because ログインのたびに人の発行が要り、無人の実行には使えない

## More Information

- 仕様: specs/030-ai-role-login
- ブラウザの側の決定: [adr/frontend/0014](../frontend/0014-use-webmcp-for-site-defined-page-operations.md)
- 再検討条件: 収集を無人で動かす環境が決まる (issue #274)、ログインの履歴が要る
