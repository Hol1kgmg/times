# Quickstart: カテゴリの改名の確かめ方

## 自動

```sh
just be-gen            # 2 回目に差分が出ないこと
just lint && just test
just fe-typecheck
just be-dev-e2e        # バックグラウンドで起動し、http://localhost:8081/health を待つ
just fe-test-e2e digest-new digest-edit digest-repost webmcp
docker compose stop api-e2e   # 結果に関わらず止める
```

## マイグレーション (使い捨ての DB)

`down` は「チーム・キャリア」の区別を失うので、開発用の `times` では試さず、写しを作って確かめる。終わったら `docker compose exec db dropdb -U times times_recat` で消す。

```sh
docker compose exec db createdb -U times times_recat
docker compose exec -T db pg_dump -U times times | docker compose exec -T db psql -q -U times times_recat
migrate() { docker compose run --rm migrate -path /migrations -database "postgres://times:times@db:5432/times_recat?sslmode=disable" "$@"; }
```

旧名のデータがある状態から始める。`000018` を適用する前に件数を控える。

```sh
docker compose exec db psql -U times times_recat -c "SELECT category, count(*) FROM articles GROUP BY 1 ORDER BY 1"
```

1. `migrate up` の後に数え直し、IT系・UI系・AI系の件数が開発技術・UIデザイン・AI にそのまま移り、総数が同じこと
2. `migrate down 1` で旧名に戻り、もう一度 `migrate up` で新名になること

`times` に適用済みなどで旧名のデータが無ければ、`migrate down 1` の後に旧名の行を入れてから 1 を行う。

## 手で確かめる (`just be-dev` と frontend の dev サーバー)

1. backend を `DATABASE_URL` で `migrate down 1` の後の `times_recat` に向けて起動し、`/` と `/timeline` を開くと、エラーにならず新名で出る (読み替え)
2. `/` のカテゴリの説明が 7 つ、表の順に並ぶ。狭い画面でも名前があふれない
3. `/digests/new` に箱が 7 つ並び、「チーム・キャリア」に入れて公開すると、`/` に仮のアイコン付きで出る

自動推定はローカルでは動かない (adr/frontend/0011)。本番で plan.md の「マージの後に人が行う手順」の 6 で確かめる。
