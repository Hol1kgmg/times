import { category } from "#/shared/api/schemas";
import { rejectLabels } from "./check";
import type { CheckRow } from "./check";

const header = [
  "URL",
  "タイトル",
  "判定したときのカテゴリ",
  "AI の判定",
  "しきい値を通した後のカテゴリ",
  ...category.options,
  "判定",
  "反映",
  "反映できなかった理由",
];

const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;

// 表計算ソフトが数式として実行する (https://owasp.org/www-community/attacks/CSV_Injection)
const withoutFormula = (value: string) =>
  /^[=+\-@＝＋－＠\t\r\n]/u.test(value) ? `'${value}` : value;

const answerCells = ({ answer }: CheckRow, threshold: number) => {
  if (answer === "failed") {
    return ["", "", ...category.options.map(() => "")];
  }
  const { choice, probabilities } = answer;
  return [
    choice,
    probabilities[choice] >= threshold ? choice : "未分類",
    ...category.options.map((c) => String(probabilities[c])),
  ];
};

const applyCells = ({ applied }: CheckRow) => {
  if (applied === undefined || applied === "sending") {
    return ["", ""];
  }
  return applied === "applied" ? ["済み", ""] : ["できず", rejectLabels[applied]];
};

export const toCsv = (rows: CheckRow[], threshold: number) => {
  const lines = rows.map((row) => [
    row.url,
    withoutFormula(row.title),
    row.category,
    ...answerCells(row, threshold),
    row.answer === "failed" ? "できず" : "できた",
    ...applyCells(row),
  ]);
  // BOM がないと、Excel が UTF-8 と判断せず文字化けする
  return `\uFEFF${[header, ...lines].map((cells) => `${cells.map(quote).join(",")}\r\n`).join("")}`;
};
