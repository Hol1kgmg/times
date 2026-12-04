# 公式ドキュメントの参照ルール

設定と手順は docs/agent-mcp.md。

- Google の製品 (Google Cloud、Firebase、Chrome、Google Analytics など) の API・設定・制限・移行を判断するときは、記憶で答えず Google Developer Knowledge MCP で公式ドキュメントを確かめる。学習時点より仕様が新しくなっていることがあるため。
- Web 仕様 (HTML・CSS・JavaScript・Web API の振る舞い) とブラウザー互換性を判断するときは、記憶で答えず MDN MCP で確かめる。互換性は `get-compat` の BCD で見て、どのブラウザーのどの版からかを添える。同じ理由に加え、ブラウザーの対応は版ごとに変わるため。
- Google Developer Knowledge MCP は普段 `/mcp` で Disable にしておく。使う前にユーザーへ `/mcp` で Enable にするよう頼み、調べ終えたら同じ返答で Disable に戻すよう伝える。接続のたびに 1Password の承認を求めるため。`/mcp` の切り替えはエージェントからはできない。軽い確認は Enable を頼まず Web の公式ドキュメントで済ませてよい。MDN MCP は鍵が要らないので Enable のまま使う。
- Google Developer Knowledge MCP は `search_documents` で探し、全文が要るときだけ `get_documents` を使う。`answer_query` は割り当てが少ないので、要約が要るときだけ使う。
- 回答・レビュー・コミットログに、根拠にしたドキュメントの URL を添える。
- MCP が使えない (未接続・鍵なし・429・MDN の実験の終了) ときは作業を止めず、Web で公式ドキュメントを確かめる。
- 検索クエリ・パスに秘密情報・個人情報を入れない。MDN MCP は実験の間クエリを保存するため。
