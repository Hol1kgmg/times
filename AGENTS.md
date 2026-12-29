# First Run
If README.md still contains `{app name}`, this repository was just generated from the template.
Run the `init-from-template` skill before any other work.

# Project Overview
記事リンクを日付・カテゴリごとにまとめた Digest を公開する個人サイト。

# Setup and Basic Usage
Setup instructions and basic usage are documented in [README.md](./README.md).

# Work Rules
0. Feature development follows spec-kit: `/speckit-specify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement` (constitution: `.specify/memory/constitution.md`)
1. Propose implementation plan
2. Wait for approval
3. Start implementation

# Official Docs
Google 製品の API・設定と、Web 仕様・ブラウザー互換性は記憶で判断せず、公式ドキュメント (Google Developer Knowledge MCP・MDN MCP) で確かめる ([official-docs.instructions.md](./packages/project/.apm/instructions/official-docs.instructions.md)、MCP の設定は [docs/agent-mcp.md](./docs/agent-mcp.md))。

# UI Design
`frontend/src` の見た目・動き・UI の文言を変える前と、それをレビューする前に、`frontend-ui-design` skill を読む。画面ごとの決まりは、skill の案内に従って該当するファイルだけを読む。

# Comment Policy
- Code: How
- Test code: What
- Commit log: Why
- Code comments: Why not

Code comment rules:
- Write only the reasons (why / why not) that cannot be read from the code. Do not describe what it does or how it works.
- Before writing, ask "if this line were deleted, would the code still make it clear?" If yes, do not write it.
- Keep only background and constraints: external library behavior, browser compatibility, preventing regressions of past bugs, etc.
- Keep it to one line. If it gets longer, that is a design problem, so fix the code instead.

# Tool Usage Policy
**Prefer dedicated tools for file operations by default** (not enforced via `permissions.deny` — occasional Bash use is fine when it's genuinely more convenient):
- `ls`, `find` → `Glob` tool
- `cat`, `head`, `tail` → `Read` tool
- `grep` → `Grep` tool
- `sed`, `awk` → `Edit` tool
- File writing → `Write` tool
- `curl` → `WebFetch` tool

調査では先に検索で位置を特定し、必要な行だけ読む。数百行を超えるファイルや大きな出力を全文で読まない (コンテキストを使い切り、実装に残らなくなるため)。

# Language Settings
- Responses: Japanese
- Thinking: English (for token reduction)
