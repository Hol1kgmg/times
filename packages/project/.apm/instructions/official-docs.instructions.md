# 公式ドキュメントの参照ルール

設定と手順は docs/agent-mcp.md。

- Google の製品 (Google Cloud、Firebase、Chrome、Google Analytics など) の API・設定・制限・移行を判断するときは、記憶で答えず Google Developer Knowledge MCP で公式ドキュメントを確かめる。学習時点より仕様が新しくなっていることがあるため。
- `search_documents` で探し、全文が要るときだけ `get_documents` を使う。`answer_query` は割り当てが少ないので、要約が要るときだけ使う。
- 回答・レビュー・コミットログに、根拠にしたドキュメントの URL を添える。
- MCP が使えない (未接続・鍵なし・429) ときは作業を止めず、Web で公式ドキュメントを確かめる。
- 検索クエリに秘密情報・個人情報を入れない。
