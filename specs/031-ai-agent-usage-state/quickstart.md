# Quickstart: AI の登録の状態を、使ったかどうかで表す

## 自動の確認

```sh
just be-gen                  # openapi.yaml と SQL を変えたので。差分は同じコミットに含める
just lint && just test       # go test (router の削除 1 件)、Vitest (agent-state)
just fe-typecheck
just fe-test-e2e ai-login    # 手順は .agents/rules/quality.md の「完了の判定」(8081 の e2e 用 backend)
```

`ai-login` で確かめること: 発行直後は「未ログイン」、ログイン後は「ログイン中」、停止後は「無効」、削除すると行が消えて AI は「ログインしていません」。

## 手で見ること

`just be-dev` と `just fe-dev` を起動し、管理者で `/admin/ai-agents` を開く。

1. 登録する → 「未ログイン」と残り 10:00 からの数え下げ、ログインは「なし」、有効時間は選んだ時間 (spec US1-1, US1-7)
2. `/ai/login` でログインする → 一覧を読み直すと「ログイン中」と日時、残りはログイン状態の期限まで (US1-2)
3. `/ai/login` でログアウトする → 一覧を読み直すと「終了」、残りは「--」(US1-3)
4. 再発行する → 「未ログイン」に戻り、ログインは「なし」(US1-5)
5. 停止する → 「無効」、ログイン済みなら日時は残る (US1-6)
6. 削除する → 確かめのモーダルで「やめる」なら残り、「削除する」で行が消える。同じ名前で登録し直せる (US2)

migration の確かめ: `just db-migrate` の後、無効にしてあった行が「無効」のまま出る。
