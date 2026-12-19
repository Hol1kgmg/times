# UI Contract: トップの活動ログ

backend の契約 (`openapi.yaml` の `GET /digests/index`) は変えない。ここではフロントの内部の受け渡しだけを決める。

## サーバー関数 `getDigestIndex` (`shared/api`)

- 入力: なし
- 出力: `DigestIndex | null` (`schemas.ts` の `digestIndex` で parse 済み)。backend を読めないときは `null`
- キャッシュ: `loadDigestIndex` のキャッシュ (キー 1 つ、TTL 300 秒) をそのまま使う

## `/` の loader

`{ digest: Digest | null, index: DigestIndex | null }` を返す。`index` が `null` か `digests` が空なら活動ログの面を出さない (FR-012)。

## 画面 (`pages/home/ui/activity-log.tsx`)

- 見出し + 月の目盛り + マス目 (`GridList`、`aria-label` 付き) + 範囲の枠 + ホバーのパネル + 合計と凡例の欄
- マスの読み上げ: 「12月17日(木) 12 件」+ 範囲外は「、公開範囲の外」
- Tab の止まる先: 今日のマス (右端の列の最後。常にある)
- マスは押せない (移動しない)
