# Implementation Plan: AI 専用ロールのセッションによる閲覧を GA4 の計測から除外する

**Branch**: `033-ai-session-analytics-exclusion` | **Date**: 2026-12-26 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/033-ai-session-analytics-exclusion/spec.md`

## Summary

有効な AI セッション (specs/030 の `times_ai` Cookie を backend で照合して通るもの) のとき、受付 (`POST /open`) は GA4 に転送せず 204 を返し、ブラウザは `/open` を送らない。照合は既存の `runGetAiSession` を `shared/auth` に移して root から使い、照合に通ったら署名付きの印の Cookie を付ける。受付は backend を呼ばず印だけを確かめる (research R4)。backend・API・DB は変えない。

## Technical Context

**Language/Version**: TypeScript (strict, `erasableSyntaxOnly`)

**Primary Dependencies**: TanStack Start、Zod、@praha/byethrow (すべて導入済み)

**Storage**: N/A

**Testing**: Vitest (`shared/api/open.server.test.ts` に 2 件)

**Target Platform**: Cloudflare Workers (受付) とブラウザ

**Project Type**: web-application (frontend だけを変える)

**Performance Goals**: AI セッションの Cookie がないリクエストでは backend を呼ばない (FR-007、SC-003)

**Constraints**: 除外の根拠はサーバーの照合だけ (FR-001)。断った記録にも同じ 204 (FR-003)

**Scale/Scope**: 受付の分岐 1 つ、ブラウザの送信を止めるフラグ 1 つ、関数 1 つの移動

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 原則 | 判定 | 根拠 |
|---|---|---|
| I. 仕様駆動 | ✅ | spec → plan の順 |
| II. 契約ファースト | ✅ (該当なし) | backend の API・SQL を変えない。照合は既存の `GET /auth/ai-sessions/current` |
| III. backend はサーバー関数経由のみ | ✅ | 照合は受付 (Workers のサーバー) と `getCurrentAdmin` (サーバー関数) からだけ |
| IV. 最小実装 | ✅ | 新しい依存・API なし。既存の `runGetAiSession` を移して使い回す。送信の抑止は `post` の 1 か所 |
| V. テストとスキーマ | ✅ | 受付の分岐 (有効なら転送しない / 無効なら転送する) に Vitest を 1 件ずつ。セッションの返り値は既存の `aiSession` で `parse` |

Phase 1 の後の再確認: 違反なし。

## Project Structure

### Documentation (this feature)

```text
specs/033-ai-session-analytics-exclusion/
├── plan.md
├── research.md
├── quickstart.md
├── contracts/open.md
└── tasks.md             # /speckit-tasks で作る
```

data-model.md は作らない。新しいデータはなく、AI セッションは specs/030 の `AiSession` のまま。

### Source Code

```text
frontend/src/
├── shared/auth/
│   ├── ai-session.server.ts       # runGetAiSession を移す
│   ├── ai-session.test.ts         # runGetAiSession の既存テストを移す
│   ├── ai-mute.server.ts          # 署名付きの印の発行と確認 (research R4)
│   ├── ai-token.ts                # NewToken の形に絞る
│   ├── index.server.ts            # runGetAiSession を export
│   └── get-current-admin.ts       # Viewer に aiSession?
├── shared/api/
│   ├── open.server.ts             # 有効な AI セッションなら転送しない
│   ├── open.server.test.ts        # 2 件
│   ├── report.ts                  # muteReports と post の抑止
│   └── index.ts                   # muteReports を export
├── pages/ai-login/api/
│   ├── ai-session.server.ts       # runGetAiSession を削り shared から使う
│   └── ai-session.test.ts         # runGetAiSession の describe を削る
└── app/routes/__root.tsx          # PageView で muteReports

docs/analytics.md, docs/agent-mcp.md
```

**Structure Decision**: 照合は受付 (`shared/api`) と root (`shared/auth` の `getCurrentAdmin`) から使うので `shared/auth` に置く。FSD では shared から pages を import できない。

## Complexity Tracking

なし。
