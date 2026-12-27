---

description: "Task list for 033-ai-session-analytics-exclusion"
---

# Tasks: AI 専用ロールのセッションによる閲覧を GA4 の計測から除外する

**Input**: `/specs/033-ai-session-analytics-exclusion/` の plan.md・spec.md・research.md・contracts/open.md・quickstart.md

**Tests**: plan.md の Constitution Check V と quickstart.md が求める `shared/api/open.server.test.ts` の 2 件だけ書く。e2e は回さない (新しいつながりを作らない)。

**Organization**: US1 と US2 はどちらも P1 で、同じ受付の分岐の表と裏。受付の分岐 (US1 の受付側) が US2 の前提になる。

## Format: `[ID] [P?] [Story] Description`

- パスはリポジトリのルートから。frontend のソースは `frontend/src/`。

---

## Phase 1: Setup

なし。新しい依存・設定・API はない (plan.md Technical Context)。

---

## Phase 2: Foundational (照合を shared に移す)

**Purpose**: 受付 (`shared/api`) と root (`shared/auth` の `getCurrentAdmin`) の両方から AI セッションを照合できるようにする。FSD では shared から pages を import できないため (research R1)。

**⚠️ CRITICAL**: US1・US2 の実装はこの Phase の後。

- [X] T001 `frontend/src/pages/ai-login/api/ai-session.server.ts` の `runGetAiSession` をそのまま (Cookie がなければ backend を呼ばず `undefined`、`SessionExpiredError` なら `clearAiToken()` して `undefined`、それ以外は `aiSession.parse(await unwrapBackend(result).json())`) 既存の `frontend/src/shared/auth/ai-session.server.ts` に移す。`backendFetch` / `unwrapBackend` / `SessionExpiredError` は `#/shared/api/index.server`、`aiSession` は `#/shared/api/schemas`、`AiSession` は `#/shared/api` から import する (`shared/auth/session.server.ts` と同じ向き)。元のファイルからは関数を消す
- [X] T002 `frontend/src/shared/auth/index.server.ts` の `./ai-session.server` の export に `runGetAiSession` を足し、`frontend/src/pages/ai-login/api/ai-session.ts` の import を `#/shared/auth/index.server` からに替える
- [X] T003 `frontend/src/pages/ai-login/api/ai-session.test.ts` の `describe(runGetAiSession, ...)` ("forgets a session that was revoked or expired") を新しい `frontend/src/shared/auth/ai-session.test.ts` に移す。`@tanstack/react-start/server` の `vi.mock` (cookies の Map)・`stubFetch`・`failure` は移した先でも使うので写す。元のファイルの import から `runGetAiSession` を外す

**Checkpoint**: `just test` と `just fe-typecheck` が今までどおり通る (振る舞いは変わらない)。

---

## Phase 3: User Story 1 - AI セッションでの閲覧が、読み手の指標に混ざらない (Priority: P1) 🎯 MVP

**Goal**: 有効な AI セッションのとき、受付は GA4 に転送せず 204 を返し、ブラウザは `/open` を送らない (FR-001〜005)。

**Independent Test**: 有効な `times_ai` Cookie 付きの `POST /open` が GA4 へ fetch しないこと (Vitest)。手元では AI セッションでトップ・タイムラインを開いて記事を押し、DevTools の Network に `/open` が出ないこと (quickstart.md)。

### Tests for User Story 1

- [X] T004 [US1] `frontend/src/shared/api/open.server.test.ts` に `@tanstack/react-start/server` の `vi.mock` (`getCookie` を cookies の Map から返す。`shared/auth/ai-session.test.ts` と同じ形) を足し、`beforeEach` で Map を空にする。テスト 1 件: `times_ai` に値を入れ、`fetch` を URL で振り分けて backend の `/auth/ai-sessions/current` には `Response.json({ name: "調査", role: "operator", expiresAt: "2026-12-20T01:00:00Z" })` を返し、`open(valid)` が 204 で `google-analytics.com` への fetch がないことを確かめる。テスト名は仕様の言葉で (例: `it("does not forward a record from a valid AI session")`)。backend の URL の組み立てに要る env は `shared/api/backend.server.test.ts` の stub を見て合わせる

### Implementation for User Story 1

- [X] T005 [US1] `frontend/src/shared/api/open.server.ts` の `handleOpen` で、`!ga.success || BOT.test(userAgent)` の 204 の後 (bot と GA4 の設定がない環境では backend を呼ばない、research R2) に `if ((await runGetAiSession()) !== undefined) return new Response(null, { status: 204 });` を足す。`runGetAiSession` は `#/shared/auth/index.server` から import。照合先の 401 以外の失敗は例外のまま 500 にする (contracts/open.md、捕まえない)。T004 が通ることを確かめる
- [X] T006 [P] [US1] `frontend/src/shared/auth/get-current-admin.ts` の `Viewer` に `aiSession?: AiSession` を足し、handler で `admin` と並べて `aiSession: await runGetAiSession()` を返す (`Promise.all` で往復を 1 回分にする)。`AiSession` は `#/shared/api` から、`runGetAiSession` は `./ai-session.server` から import。トークンは持たせない (既存のコメントの方針のまま)
- [X] T007 [P] [US1] `frontend/src/shared/api/report.ts` にモジュール変数 `let muted = false` と `export const muteReports = (next: boolean) => { muted = next; }` を置き、`post` の先頭で `if (muted) return;` にする。`frontend/src/shared/api/index.ts` の `./report` の export に `muteReports` を足す
- [X] T008 [US1] `frontend/src/app/routes/__root.tsx` の `PageView` で root の context の `viewer.aiSession` を読み (`Route.useRouteContext` か `useRouterState` の root match の context)、`useEffect` の中で `reportPageView()` の前に `muteReports(aiSession !== undefined)` を呼ぶ。effect の依存に AI セッションの有無を入れる。`muteReports` は `#/shared/api` から import (T006・T007 の後)

**Checkpoint**: 有効な AI セッションでは受付もブラウザも記録しない。

---

## Phase 4: User Story 2 - AI セッションでない閲覧は、今までどおり数える (Priority: P1)

**Goal**: Cookie がない閲覧は backend を呼ばずに今までどおり転送し、無効な Cookie (期限切れ・失効・偽の値) も転送する (FR-006・007)。

**Independent Test**: 照合で 401 になる `times_ai` 付きの `POST /open` が GA4 へ転送されること (Vitest)。Cookie がない場合は既存のテストが backend の mock なしで通ること。

### Tests for User Story 2

- [X] T009 [US2] `frontend/src/shared/api/open.server.test.ts` にテスト 1 件: `times_ai` に値を入れ、backend の `/auth/ai-sessions/current` に `/problems/unauthorized` の 401 (`application/problem+json`) を返し、`open(valid)` が 204 で `google-analytics.com` へ 1 回 fetch することを確かめる (例: `it("forwards a record whose AI session cookie no longer verifies")`)。T004 と同じ describe に置く。Cookie がない場合のテストは足さない (既存の全テストが backend の応答なしで通ることが FR-007 の確認になる)

**Checkpoint**: `just test` で既存のテストと T004・T009 が通る。

---

## Phase 5: Polish & Cross-Cutting Concerns

- [X] T010 [P] `docs/analytics.md` に、有効な AI 専用ロールのセッション (`times_ai` を `GET /auth/ai-sessions/current` で照合して通るもの) での閲覧・操作は、ブラウザが `/open` を送らず受付も GA4 に転送しないこと、ロールは区別しないこと、期限切れ・失効・偽の Cookie は通常どおり数えることを書く (FR-008)。受付の除外条件 (bot の UA) を書いている箇所に並べる
- [X] T011 [P] `docs/agent-mcp.md` の AI 専用ロール (specs/030) のセッションの説明に、そのセッションでの閲覧は GA4 で数えないことと、その前提が有効なセッションであることを 1〜2 文で書き、詳細は `docs/analytics.md` へリンクする (FR-008)
- [X] T012 `just lint && just test` と `just fe-typecheck` を回し、すべて通ることを確かめる (e2e は回さない、quickstart.md)

---

## Phase 6: 受付で backend を呼ばない (code review の指摘、FR-009)

- [X] T013 `frontend/src/shared/auth/ai-token.ts` の `aiToken` を `auth.NewToken` の形 (base64url の 43 文字) に絞る
- [X] T014 `frontend/src/shared/auth/ai-mute.server.ts` に `writeAiMute` / `clearAiMute` / `isAiMuted` を置き、`writeAiToken`・`runGetAiSession` の成功で付け、`clearAiToken` で消す (research R4)
- [X] T015 `handleOpen` の `runGetAiSession()` を `isAiMuted()` に替える。`open.server.test.ts` の AI セッションの 2 件を、印のある記録を転送しない 1 件に替える
- [X] T016 `ai-mute.test.ts` に 3 件 (照合直後は止める・10 分で数え直す・偽の印では止めない)。`shared/auth/ai-session.test.ts` に形の違う Cookie で backend を呼ばない 1 件
- [X] T017 `docs/analytics.md`・`docs/agent-mcp.md`・`docs/tech-stack.md` に印と `AI_MUTE_KEY` を書く

---

## Dependencies & Execution Order

- Phase 2 (T001 → T002 → T003) → US1 → US2 → Polish
- US1 の中: T004 → T005。T006 と T007 は別ファイルで並行できる。T008 は T006・T007 の後
- US2 の T009 は T004 の mock と T005 の分岐を前提にする
- T010・T011 は Phase 2 の後ならいつでも並行できる。T012 は最後

## Parallel Example

```text
# Phase 2 の後
T006 shared/auth/get-current-admin.ts
T007 shared/api/report.ts + index.ts
T010 docs/analytics.md
T011 docs/agent-mcp.md
```

## Implementation Strategy

- MVP: Phase 2 + T004・T005 (受付で断る)。これだけで GA4 への記録は 0 件になる (SC-001)。ブラウザの抑止 (T006〜T008) は無駄な送信を減らす層
- 続けて T009 で除外が広がりすぎないことを押さえ、docs を書いて完了
