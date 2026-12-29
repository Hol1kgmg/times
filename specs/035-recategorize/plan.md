# Implementation Plan: カテゴリの改名と「チーム・キャリア」の新設をアプリに反映する

**Branch**: `feat/recategorize` | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/035-recategorize/spec.md`

## Summary

カテゴリの固定の値を 6 つから 7 つにし、3 つを改名する。DB は CHECK 制約の張り替えと一括の `UPDATE`、API は `openapi.yaml` の enum、frontend は `schemas.ts` の `category` を変え、残りは型エラーと検索で直す。マージすると frontend だけが先に本番に出るので、frontend が応答の旧名を新名に読み替え、公開画面を止めずに切り替える (research R1〜R3)。

## Technical Context

**Language/Version**: Go (backend/go.mod)、TypeScript strict (frontend)

**Primary Dependencies**: oapi-codegen、golang-migrate、Zod。新しい依存はない

**Storage**: PostgreSQL 18。`articles.category` の CHECK 制約とデータ ([data-model.md](./data-model.md))

**Testing**: go test、Vitest、Playwright

**Target Platform**: Cloud Run (backend)、Cloudflare Workers (frontend)

**Constraints**: 切り替えのどの時点でも公開画面が開ける (FR-003)

## Constitution Check

| 原則 | 判定 | 根拠 |
|---|---|---|
| I. 仕様駆動 | ✅ | spec → plan → tasks。途中の確認なしで進めることはユーザーが承認済み |
| II. 契約ファースト | ✅ | `openapi.yaml` を変え、生成物と `docs/schema` を同じコミットに入れる |
| III. サーバー関数経由 | ✅ | 経路は変えない |
| IV. 最小実装 | ✅ | 足す仕組みは読み替えだけ。片付けの時期を `ponytail:` コメントに残す |
| V. テストとスキーマ | ✅ | 値は DB・OpenAPI・Zod の 3 か所で縛る。新しい分岐 (読み替え) に Vitest を 1 件。並び順は既存の `TestCategoryOrderMatchesSpec` |

設計の後も判定は同じ。

## 設計

### 読み替え (`frontend/src/shared/api/schemas.ts`)

`category` (`z.enum`) は新しい 7 つだけにする。その下に、応答用の `storedCategory` を `z.preprocess` で作る。旧名 → 新名の `Map` で読み替え、無ければ元の値を `category` に渡す。`export` しない。

- `storedCategory` に替える (backend の応答): `childArticle.category`、`articleBase.category`、`articleBase.originalCategory`、`articleSearchHit.category` (`repostCandidate` は `pick` で付いてくる)、`problem` の `repostable`・`hideable` の `category`
- `category` のまま (入力): `newArticle`、`repostArticle`、WebMCP のツールの引数、`categoryFromAnswer`
- コメント: `// ponytail: 本番の 000018 が済むまで旧名が届く。済んだら storedCategory ごと消す (specs/035)`

### 自動推定の基準 (`category-suggestion.server.ts`)

`instructions` に優先の順を入れ、`criteria` を次の文にする。

- `instructions`: `この記事は何について知れる記事か。複数に当てはまるときは、セキュリティ、チーム・キャリア、AI、UIデザイン、面白そうなツール・サービス、開発技術、その他の順に見て、最初に当てはまるものを選ぶ`

| カテゴリ | criteria |
|---|---|
| セキュリティ | 脆弱性、攻撃・インシデント、対策が中心の記事。セキュリティリリースの告知、認証局、漏洩したキーの対策、AI やライブラリの脆弱性も含む |
| 開発技術 | 作り方・技術の記事: 言語、フレームワーク、ライブラリ、HTML・CSS などの Web 標準、設計、テスト、DB、インフラ、CI。新登場やリリース情報、プロジェクトに組み込む開発ツール (Vite、ESLint、Docker、Terraform など)、AI で作ったものの設計や実装も含む。プロジェクトマネジメントや開発の進め方はチーム・キャリア |
| UIデザイン | 見た目や操作感の判断が中心の記事: UI・UX の考え方、デザイナー向けの解説、アイコンやフォントなどの素材。CSS の仕様や実装方法は開発技術 |
| AI | モデル、エージェント、MCP、Skill 自体が中心の記事: 仕組み、作り方、使い方、新登場。AI が部品にすぎないアプリの紹介は面白そうなツール・サービス、AI を使った開発の進め方・運用手法はチーム・キャリア |
| チーム・キャリア | 人・チーム・開発の進め方が中心の記事: 組織、開発体制、プロジェクトマネジメント、開発プロセスやチームの運用、AI を使った開発の進め方・運用手法、キャリア、働き方、学び方、登壇や執筆の工夫。AI の導入でチームや分担がどう変わったかも含む |
| 面白そうなツール・サービス | 単体で使うものの紹介と更新: アプリ、CLI、エディタ、ターミナル、Web サービス、SaaS。言語・フレームワーク・ライブラリなどコードに組み込むものは開発技術 |
| その他 | 上のどれでもない記事: ゲーム、ガジェットなど |

### トップの説明 (`about.tsx` の `categoryTexts`)

| カテゴリ | 文 |
|---|---|
| 開発技術 | 設計や開発まわりの記事・スライド (今の IT系の文のまま) |
| UIデザイン | 見た目や操作感、アイコンやフォントの話 (CSS の実装は開発技術に入るので「フロントエンドの表現」をやめる) |
| AI | AI とかエージェントまわり (今のまま) |
| チーム・キャリア | チームや開発の進め方、働き方、学び方の話 |

ほかの 3 つは変えない。文字が増えるので `just fe-font-subset` で固定文字のフォントを作り直す (足りない字があり、`fixed-chars.test.ts` が落ちる)。

### シード

`backend/db/seed.md` の見出しを改名し、1 日目の「その他」にある「仕事を任される人」のチャットの記事を、新しい「チーム・キャリア」の見出しへ移す。手元で新しいカテゴリを見られるようにするため。ほかの記事は動かさない。

## デプロイの順番

**frontend → DB → backend。** 契機と食い違いの表は research R1・R2。

| 時点 | 公開画面 | 登録・編集の保存 |
|---|---|---|
| マージ直後 (frontend の新旧が切り替わるまで) | 出る | 今までどおり |
| 新 frontend + 旧 DB + 旧 backend | 出る (旧名を新名に読み替え) | 名前の変わる 3 つと「チーム・キャリア」は 400 |
| 新 frontend + 新 DB + 旧 backend | 出る | 同上 |
| すべて新 | 出る | 通る |

**許容する食い違い**: 途中の時点で保存が断られること。使うのは管理者 1 人で、断られるだけでデータは壊れず、数分〜数十分で終わる。塞ぐには backend に新旧両方の名前を受けさせて後で外す段が要り、見合わない。RSS の画像のタイトルの選び方が一時的に変わりうること、切り替えの前から開いているタブが読み込み直すまで古いことも許容する。

**守ること**: 新しい frontend が本番に出る前にマイグレーションを実行しない。旧 frontend は新名を読めず、公開画面が落ちる。

### マージの後に人が行う手順

操作の詳細は `docs/deploy.md`。始める前に編集中の Digest を保存し、終わるまで登録・編集をしない。

1. PR をマージする
2. Workers & Pages → `times` → デプロイ で、マージコミットのバージョンがビルドに成功して有効になったことを確かめ、`https://z-times.dev/` と `/timeline` が新しいカテゴリ名で開くことを見る。**ビルドが失敗したらここで止める** (この時点では何も壊れていない)
3. Cloud Build の `times-migrate` を実行してから、Cloud Run のジョブ `times-migrate` を実行し、ログに `18/u recategorize` が出ることを確かめる
4. Cloud Build の `times-api` を実行し、新しいリビジョンが 100% を受けていることを確かめる
5. `/` と `/timeline` を読み込み直し、開けることを見る
6. 登録画面で「チーム・キャリア」に入る記事と、AI で作ったものの実装の記事を追加し、推定の箱を見る。下書きで保存できれば完了
7. #414 を始める。アイコンの専用 PR で読み替えを消す (tasks の T023)

### 戻し方

適用と逆に、backend → DB → frontend の順に戻す。frontend を先に戻すと新名を読めず公開画面が落ちる。

1. 止まったのが 3 の前なら: frontend を前のバージョンにロールバックするだけでよい
2. 3 の後なら: Cloud Run の `times-api` を前のリビジョンに 100% → ジョブ `times-migrate` を引数 `down` `1` で実行 → frontend をロールバック
3. ジョブが途中で失敗して dirty になったら: `docs/deploy.md` 3 節の手順 (`force` `17`)。公開画面は読み替えで開いたままなので急がない

- `down` で「チーム・キャリア」の記事は「その他」になる。#414 を始めた後は、戻さずに前へ直す。
- マージを revert すると `000018` のファイルも消える。revert するのは `down` を実行した後にする。

## Project Structure

```text
specs/035-recategorize/   spec.md・plan.md・research.md・data-model.md・quickstart.md・tasks.md
backend/                  api/openapi.yaml、db/migrations/000018_*、internal/handler/feed.go、生成物、シード、テスト
frontend/                 src/shared/api、src/shared/ui/category-icons.ts、src/pages/home、src/pages/digest-editor、public/llms.txt、テスト、stories、e2e
docs/schema/              just db-doc の生成物
```

`contracts/` は作らない。操作は変わらず、値は data-model.md にある。

## Complexity Tracking

違反なし。
