# Quickstart: AI の登録の状態を、使ったかどうかで表す

## 自動の確認

```sh
just be-gen                  # openapi.yaml と SQL を変えたので。差分は同じコミットに含める
just lint && just test       # go test (router の削除 1 件)、Vitest (agent-state)
just fe-typecheck
just fe-test-e2e ai-login    # 手順は .agents/rules/quality.md の「完了の判定」(8081 の e2e 用 backend)
```

`ai-login` で確かめること: 発行直後は「未使用」、ログイン後は「使用済み」、停止後は「無効」、削除すると行が消えて AI は「ログインしていません」。

## 手で見ること

`just be-dev` と `just fe-dev` を起動し、管理者で `/admin/ai-agents` を開く。

1. 登録する → 「未使用」、最後のログインは「なし」、有効時間は選んだ時間 (spec US1-1, US1-7)
2. `/ai/login` でログインする → 一覧を読み直すと「使用済み」と日時 (US1-2)
3. 再発行する → 「未使用」に戻り、最後のログインは「なし」(US1-5)
4. 停止する → 「無効」、ログイン済みなら日時は残る (US1-6)
5. 削除する → 確かめのモーダルで「やめる」なら残り、「削除する」で行が消える。同じ名前で登録し直せる (US2)

migration の確かめ: `just db-migrate` の後、無効にしてあった行が「無効」のまま出る。
