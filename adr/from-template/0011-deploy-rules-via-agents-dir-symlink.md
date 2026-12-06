---
status: 'accepted'
date: 2026-12-05
decision-makers: 'Hol1kgmg'
---

# rules を .agents/rules に配置し、.claude/rules を symlink で参照する

## Context and Problem Statement

`.claude/skills` は `../.agents/skills` への symlink で、skill を Claude Code と Codex で共有している。rules は [ADR 0007](0007-manage-skills-and-rules-with-apm.md) で、apm の `claude` target が `.claude/rules` に直接配置する形にした。

apm 0.36.0 から、project scope では配置先に symlink があると配置を拒否する（[microsoft/apm#3716](https://github.com/microsoft/apm/pull/3716)、CHANGELOG「Deployment refuses symlinked primitive directories」）。検査は有効な target ごとに、その target が扱うすべての primitive の配置先に対して行われる。`claude` target なら `.claude/` の rules / agents / commands / skills / hooks が対象になるため、`.claude/skills` が symlink なだけで `apm install` が失敗する。

```
[x] Error installing dependencies: Refusing deployment through symlinked target directory: .claude/skills
```

nixpkgs-unstable の apm-cli が 0.35.0 から 0.38.0 に上がる PR（#83）の CI で、この失敗が出た。docs（`reference/cli/install.md`）は「Project scope ... keeps refusing every linked config or directory」と書いており、この挙動を変える設定はない。

## Decision

`.claude/skills` の symlink を維持し、`claude` target をやめる。

- `apm.yml` の `targets:` を `[agent-skills, antigravity]` にする
- rules は `antigravity` target で `.agents/rules/<id>.md` に配置する。`antigravity` の配置先（`.agents/rules`、`.agents/skills`、`.agents/hooks.json`）には symlink がないので、拒否されない
- `.claude/rules` を `../.agents/rules` への symlink にしてコミットする。`.claude/skills` と同じ形になる
- rules には `applyTo` を書かない。`antigravity` は `applyTo` を Antigravity 用の `trigger` / `globs` に変換する。Claude Code はこれを解釈しないので、範囲の指定が効かず、常に読み込まれる

## Consequences

- Good, because apm 0.36 以降に上げられる。`.claude/skills` と `.claude/rules` は、どちらも `.agents/` への symlink という同じ形になる
- Good, because skill の実体は `.agents/skills` の 1 か所だけにある
- Bad, because `antigravity` を、本来の用途（Antigravity CLI）とは違う目的で使う。apm が `antigravity` の配置先や変換を変えると影響を受ける
- Bad, because `applyTo` で範囲を絞った rule を Claude Code で使えない。使う必要が出たら、この ADR を見直す
- Bad, because `claude` target でしか配置できない primitive（agents、commands、hooks）を apm で配置できない
- Bad, because apm の推奨とは異なる。docs は配置先をビルド成果物として扱い、Claude Code には専用の `.claude/skills` に配置する運用を前提にしている（`consumer/choose-harnesses.mdx`）
- Bad, because 既存の clone は移行が要る。apm が `.claude/rules` に配置した実ディレクトリ（gitignore 対象）が残っていると、symlink を checkout できない

## Implementation Plan

- **Affected paths**: `apm.yml`、`apm.lock.yaml`、`.claude/rules`（symlink）、`.gitignore`、`README.md`、`justfile`
- **移行手順（既存の clone）**: `.claude/rules` を消してから pull し、`just apm` を実行する。0008 の構成で agent-rules-nix が置いた読み取り専用の `.agents/rules` が残っている場合は、それも消す
- **lock の作り直し**: `claude` target の `.claude/rules` の記録は、`.claude/rules` が実ディレクトリのうちに `targets:` を変えて `apm install` すると消える。先に symlink にすると、apm は symlink を通して古いファイルを消さず、記録が残る
- **Patterns to avoid**:
  - `targets:` に `claude` を戻すこと
  - rules の元ファイルに `applyTo` を書くこと

### Verification

- [x] apm 0.35.0 で、`.claude/rules/orca-worktree.md` の中身が、`claude` target で配置していたものと一致する
- [x] `apm.lock.yaml` から `target: claude` と `.claude/rules` の記録が消え、`apm install --frozen` が通る
- [ ] apm 0.38.0 の CI（`check`）で `apm install --frozen` が通る

## Alternatives Considered

- **`.claude/skills` を実ディレクトリにし、`agent-skills` と `claude` の両方に配置する**: apm の推奨どおりの形。skill の実体が 2 か所になり、lock の `deployed_files` が約 1,500 行増える。symlink を維持する方を選んだ
- **`targets:` を `[agent-skills]` だけにし、rules を apm の管理から外して `.claude/rules` に直接コミットする**: rules の取得元（Hol1kgmg/rules）を Dependabot で更新できなくなる
- **apm-cli を 0.35 に固定する**: 上流は project scope の拒否を続ける方針なので、更新を止め続けることになる

## More Information

- 一部置き換え: [skill / rules を Nix から APM に移す](0007-manage-skills-and-rules-with-apm.md)（「`claude` target で `.claude/rules/<id>.md` に配置する。`.claude/rules -> ../.agents/rules` の symlink はやめる」）、[skill / rules の取得元をすべてルートの apm.yml に直接書き、区画で分ける](0009-declare-all-skill-sources-in-root-apm-yml.md)（Removed の `.claude/rules`（symlink））
- apm の target の解決順と配置先: https://github.com/microsoft/apm/blob/main/docs/src/content/docs/consumer/choose-harnesses.mdx
