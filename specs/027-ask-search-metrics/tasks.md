# Tasks: /ask と timeline の検索の効果を測る

**Input**: `specs/027-ask-search-metrics/` の plan.md / spec.md / research.md / data-model.md / contracts/open-events.md

**Tests**: constitution V と quality.md に従い、境界のあるロジックにだけ Vitest を 1 件ずつ書く。e2e は足さない (research R6)。

## Phase 1: Foundational

- [X] T001 `frontend/src/shared/api/metrics.ts` を作り、`articlePlacements` (`top` / `timeline` / `timeline_search` / `ask` / `ask_history`)、`askAiPlacements` (`top` / `timeline` / `timeline_search`)、`durationBands` (`lt5s` / `5to15s` / `15to30s` / `30to60s` / `60s_plus`) を `as const` で定義し、型と `durationBand(ms)` (下側を含む: <5000 / <15000 / <30000 / <60000 / それ以上) を export する
- [X] T002 [P] `frontend/src/shared/api/metrics.test.ts` に `durationBand` の境界のテストを書く
- [X] T003 `frontend/src/shared/api/open.server.ts` の `openEvent` に `article_click` / `ask_ai` の `placement`、新しい `ask_search` (`recommendedCount` は int 0〜5 で `answered` のときだけ、`away` は boolean で `answered` / `failed` のときだけ)、`ask_answer_view`、`timeline_search` を足し、`toGa4Event` で `placement` / `outcome` / `duration_band` / `recommended_count` / `away` (文字列) に写す
- [X] T004 [P] `frontend/src/shared/api/open.server.test.ts` に、列挙外の placement と outcome の組み合わせ違反を断るテスト、`ask_search` の写し替えのテストを足す
- [X] T005 `frontend/src/shared/api/report.ts` の `reportArticleOpen` / `reportAskAi` に必須の `placement` を足し、`reportAskSearch` / `reportAskAnswerView` / `reportTimelineSearch` を足して `frontend/src/shared/api/index.ts` から export する

## Phase 2: US4 置き場所 (P2 だが US2・US3 の前提)

- [X] T006 [US4] `frontend/src/pages/home/ui/digest-card.tsx` で `placement: "top"` を渡す

## Phase 3: US1 `/ask` の問いの終わり方と時間 (P1)

- [X] T007 [US1] `frontend/src/pages/ask/model/ask-store.ts` の `send` で開始時刻を持ち、`settle` で `answered` (`recommendedCount`・`away`) / `failed` (`away`) を送る。`away` は `viewing === 0`
- [X] T008 [US1] `frontend/src/pages/ask/model/ask-store.ts` の `stop` で、問いが動いているときだけ `stopped` を送る (research R3)
- [X] T009 [US1] `frontend/src/pages/ask/model/ask-store.ts` で、答えを待つ間だけ `pagehide` を見張って `left` を送る (research R4)

## Phase 4: US2 `/ask` の答えから記事に届いたか (P1)

- [X] T010 [US2] `frontend/src/pages/ask/model/ask-store.ts` にそのタブで答えた ID と表示を送った ID の集合を持ち、`askPlacement(id)` と `viewAnswer(id)` を export する
- [X] T011 [US2] `frontend/src/pages/ask/ui/ask-page.tsx` で開いたやりとりが履歴にある (答えを描いている) ときに `viewAnswer` を呼び、`frontend/src/pages/ask/ui/chat.tsx` の推薦のリンクから `session-detail.tsx` を通して `reportArticleOpen(entryDate, placement)` を送る

## Phase 5: US3 timeline の検索 (P1)

- [X] T012 [US3] `frontend/src/pages/digest-timeline/ui/timeline-search.tsx` で、開くたびに最初の空でない入力で 1 回 `reportTimelineSearch` を送る
- [X] T013 [US3] `frontend/src/pages/digest-timeline/ui/timeline-page.tsx` で、最後に選んだ候補と次に開いた記事を比べて `timeline_search` / `timeline` を渡す (記事・AI に解説とも)。比べる関数は `frontend/src/pages/digest-timeline/model/timeline.ts` に置いてテストを 1 件書く

## Phase 6: Polish

- [X] T014 `frontend/src/pages/site-info/ui/site-info-pages.tsx` のプライバシーポリシー「アクセスの計測」に増えた計測と送らないものを書き足す
- [X] T015 `just lint && just test`、`just fe-typecheck` を通す

## Dependencies

T001 → T003・T005 → 以降すべて。US1〜US4 は T005 の後で互いに独立 (US1 と US2 は同じ `ask-store.ts` を触るので順に行う)。
