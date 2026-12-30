import { z } from "zod";
import type { Category, CategoryProposalState } from "#/shared/api";
import { category, categoryProposalState } from "#/shared/api/schemas";

const list = z.string().optional().catch(undefined);

// 配列で持つと、router が JSON にして URL に書き、文字列のまま読む (app/router.tsx)
export const proposalSearch = z.object({ state: list, from: list, to: list });

const pick = <T extends string>(options: readonly T[], value: string) => {
  const values = value.split(",");
  return options.filter((o) => values.includes(o));
};

// 空文字は「全部外した」で、指定なし (最初の Ready だけ) と区別する (specs/036 FR-019)
export const statesOf = (value: string | undefined): CategoryProposalState[] =>
  value === undefined ? ["ready"] : pick(categoryProposalState.options, value);

export const toggleStates = (value: string | undefined, toggled: CategoryProposalState[]) => {
  const current = statesOf(value);
  return categoryProposalState.options
    .filter((s) => current.includes(s) !== toggled.includes(s))
    .join(",");
};

export const categoriesOf = (value: string | undefined): Category[] =>
  pick(category.options, value ?? "");
