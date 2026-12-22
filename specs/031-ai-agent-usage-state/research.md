# Research: AI の登録の状態を、使ったかどうかで表す

## R1. 無効を日時でなく boolean で持つ

- **Decision**: `revoked_at timestamptz` を `revoked boolean NOT NULL DEFAULT false` に替える
- **Rationale**: 止めた日時はどこからも読まれていない (issue #385)。持つのは画面の判定に要る事実だけ
- **Alternatives considered**: `revoked_at` を残して状態の判定にだけ使う。読まれない日時を持ち続けることになり、記録を事実だけにする方針と合わない

## R2. 使った日時を再発行で消す

- **Decision**: `ReissueAiAgentToken` で `logged_in_at = NULL`。`RevokeAiAgent` は `logged_in_at` に触らない
- **Rationale**: 管理者が知りたいのは、最後に渡したトークンが使われたか。前のトークンの日時が残ると、再発行した直後に「使用済み」と出て渡したものが届いたか分からない。無効にした後は、止める前に使われたかを見るので残す
- **Alternatives considered**: 「トークンを発行した後にログインしたか」を `logged_in_at > issued_at` で判定する。比較を画面に持ち込むことになり、事実をそのまま出す形にならない

## R3. 状態を画面で決める

- **Decision**: `pages/ai-agents/model/agent-state.ts` に `agentState({ revoked, loggedInAt })` を置き、`revoked` → 無効、`loggedInAt` あり → 使用済み、ほか → 未使用 を返す。Vitest 1 件で順序を押さえる
- **Rationale**: 見せ方は画面の都合 (issue #385)。backend の `toAiAgent` は写すだけになり、`now` も要らない
- **Alternatives considered**: backend で `state` を返し続け、`active`/`ended` を `used` にまとめる。見せ方を API の契約に焼き込むことになり、後の画面の整理 (範囲外) のたびに API を変える

## R4. 物理削除

- **Decision**: `DELETE /ai-agents/{id}` (bearerAuth、204、ない登録は 404)。sqlc `DeleteAiAgent :execrows` で 0 行なら 404
- **Rationale**: `ai_agents` を参照する FK はないので、行を消すだけで済む。照合 (`GetAiAgentBySession`・`LogInAiAgent`) は行がなければ当たらないので、トークンもセッションも次の要求から断られる。名前の UNIQUE も行と一緒に消えるので、同じ名前で登録し直せる
- **Alternatives considered**: 論理削除 (`deleted` を足す)。一覧から外すだけなら同じだが、名前の UNIQUE と照合の WHERE に条件が増える。履歴を残す要求はない (spec の範囲外)

## R5. 既存の行の移し替え

- **Decision**: up で `revoked = revoked_at IS NOT NULL` を入れてから `revoked_at` を消す。`logged_in_at` は触らない。down は `revoked_at = CASE WHEN revoked THEN now() END` で戻す
- **Rationale**: 本番の登録は数件。前のトークンで使った日時が残る行は、再発行すれば正しくなる (spec Assumptions)
- **Alternatives considered**: up で全行の `logged_in_at` を消す。今のトークンで使った行の日時まで消える

## R6. テストの置き場所

- **Decision**: `TestAiAgentState` を消し、置き換えない。router テストに `DELETE /ai-agents/{id}` の 1 件 (uuid でない id は 400) を足す。e2e `ai-login` で「使用済み」の表示と、削除で行が消え AI が未ログインになるところを確かめる
- **Rationale**: `toAiAgent` は分岐のない写しになり、型が保証する (quality.md「型が保証するものはテストしない」)。DB を通る削除は e2e にしか通らない
- **Alternatives considered**: 削除だけの e2e を新しく 1 本書く。既存の 1 本がログイン状態を持った登録を作っているので、その最後に足す方が短く、セッションが切れることまで確かめられる

## R7. 削除の操作の形

- **Decision**: 行の操作にゴミ箱のアイコンボタン (`shared/ui/icons/trash.ts`、lucide の trash-2 の線) を足し、`ConfirmDialog` で「「名前」を削除する」と確かめる。成功は `toast.success("削除しました")`、失敗は `toast.error`
- **Rationale**: 再発行・停止と同じ形の操作に並べる。既存の `ConfirmDialog` と `ActionButton` をそのまま使える
- **Alternatives considered**: 無効の行にだけ出す。消せる条件を絞る理由がない (spec Assumptions)
