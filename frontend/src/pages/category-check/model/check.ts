import type { ArticleId, Category } from "#/shared/api";
import { category } from "#/shared/api/schemas";

export interface CheckArticle {
  id: ArticleId;
  title: string;
  url: string;
  category: Category;
}

export interface Answer {
  choice: Category;
  probabilities: Record<Category, number>;
}

export type RejectReason = "not-reviewable" | "category-changed" | "same-category" | "unexpected";

export const rejectLabels: Record<RejectReason, string> = {
  "not-reviewable": "対象外の記事",
  "category-changed": "ほかで変更済み",
  "same-category": "同じカテゴリ",
  unexpected: "想定外の失敗",
};

export interface CheckRow extends CheckArticle {
  answer: Answer | "failed";
  applied?: "sending" | "applied" | RejectReason;
}

const MAX_PERIOD_DAYS = 366;

export const isTooLong = ({ from, to }: { from: string; to: string }) =>
  (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1 > MAX_PERIOD_DAYS;

export const checkStates = ["target", "below", "failed", "same"] as const;
export type CheckState = (typeof checkStates)[number];

export const stateOf = (row: CheckRow, threshold: number): CheckState => {
  if (row.answer === "failed") {
    return "failed";
  }
  if (row.answer.choice === row.category) {
    return "same";
  }
  return row.answer.probabilities[row.answer.choice] >= threshold ? "target" : "below";
};

// 四捨五入だと、しきい値に届かない確率がしきい値と同じ数字に見える
export const toPercent = (probability: number) => {
  const rounded = Math.round(probability * 100);
  return rounded / 100 > probability ? rounded - 1 : rounded;
};

export const applyStates = ["rejected", "sending", "applied", "pending", "none"] as const;
export type ApplyState = (typeof applyStates)[number];

export const applyStateOf = (row: CheckRow, threshold: number): ApplyState => {
  if (row.applied === undefined) {
    return stateOf(row, threshold) === "target" ? "pending" : "none";
  }
  return row.applied === "sending" || row.applied === "applied" ? row.applied : "rejected";
};

export type SortKey = "applied" | "title" | "status" | Category;

export interface Sort {
  key: SortKey;
  descending: boolean;
}

// 同じ見出しを 3 回押すと、最初の並び (undefined) に戻る
export const nextSort = (current: Sort | undefined, key: SortKey): Sort | undefined => {
  const first = (category.options as readonly string[]).includes(key);
  if (current?.key !== key) {
    return { key, descending: first };
  }
  return current.descending === first ? { key, descending: !first } : undefined;
};

const order = (c: Category) => category.options.indexOf(c);

const failedLast = (a: CheckRow, b: CheckRow) =>
  Number(a.answer === "failed") - Number(b.answer === "failed");

// 同じ「今 → 判定」が続くと、どの組み合わせで間違えやすいかを読み取れる
const byPair = (a: CheckRow, b: CheckRow) => {
  const current = order(a.category) - order(b.category);
  if (current !== 0 || a.answer === "failed" || b.answer === "failed") {
    return current || failedLast(a, b);
  }
  const [x, y] = [a.answer, b.answer];
  return order(x.choice) - order(y.choice) || y.probabilities[y.choice] - x.probabilities[x.choice];
};

const byKey = (a: CheckRow, b: CheckRow, key: SortKey, threshold: number) => {
  if (key === "title") {
    return a.title.localeCompare(b.title, "ja");
  }
  if (key === "status") {
    return checkStates.indexOf(stateOf(a, threshold)) - checkStates.indexOf(stateOf(b, threshold));
  }
  if (key === "applied") {
    return (
      applyStates.indexOf(applyStateOf(a, threshold)) -
      applyStates.indexOf(applyStateOf(b, threshold))
    );
  }
  return a.answer === "failed" || b.answer === "failed"
    ? 0
    : a.answer.probabilities[key] - b.answer.probabilities[key];
};

export const sortRows = (rows: CheckRow[], sort: Sort | undefined, threshold: number) => {
  if (sort === undefined) {
    return rows.toSorted(byPair);
  }
  const { key, descending } = sort;
  const byProbability = (category.options as readonly string[]).includes(key);
  return rows.toSorted(
    (a, b) =>
      (byProbability ? failedLast(a, b) : 0) ||
      (descending ? -1 : 1) * byKey(a, b, key, threshold) ||
      byPair(a, b),
  );
};

// binding の例外に番号が入るとは書かれていないので、文言でも見る (https://developers.cloudflare.com/workers-ai/platform/errors/)
export const isQuotaExhausted = (error: unknown) =>
  /\b3036\b|daily free allocation/u.test(String(error));
