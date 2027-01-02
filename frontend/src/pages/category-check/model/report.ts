import type { Category } from "#/shared/api";
import { category } from "#/shared/api/schemas";
import type { Answer, CheckArticle, CheckRow } from "./check";

export interface Ratio {
  count: number;
  total: number;
}

interface JudgedRow extends CheckArticle {
  answer: Answer;
}

export const judgedRows = (rows: CheckRow[]): JudgedRow[] =>
  rows.flatMap(({ answer, ...row }) => (answer === "failed" ? [] : [{ ...row, answer }]));

const agrees = (row: JudgedRow) => row.answer.choice === row.category;

export const thresholdReport = (rows: JudgedRow[], threshold: number) => {
  const assigned = rows.filter((r) => r.answer.probabilities[r.answer.choice] >= threshold);
  return {
    assigned: { count: assigned.length, total: rows.length },
    agreed: { count: assigned.filter(agrees).length, total: assigned.length },
  };
};

export const categoryReport = (rows: JudgedRow[], target: Category) => {
  const current = rows.filter((r) => r.category === target);
  const chosen = rows.filter((r) => r.answer.choice === target);
  const count = current.filter(agrees).length;
  const miss = category.options
    .filter((c) => c !== target)
    .map((c) => ({ category: c, count: current.filter((r) => r.answer.choice === c).length }))
    .filter((m) => m.count > 0)
    .toSorted((a, b) => b.count - a.count)
    .at(0);
  return {
    found: { count, total: current.length },
    correct: { count, total: chosen.length },
    miss,
  };
};
