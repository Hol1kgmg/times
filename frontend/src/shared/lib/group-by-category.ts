import type { Category } from "#/shared/api";
// バレルは server function も再エクスポートしていて、Storybook で Start のサーバー実装まで引き込むため
import { category } from "#/shared/api/schemas";

// 表示順はカテゴリの固定順 = openapi.yaml の enum 順 (specs/001 FR-007) なので category.options の並びをそのまま使う
export const groupByCategory = <T extends { category: Category }>(items: readonly T[]) =>
  category.options
    .map((name): [Category, T[]] => [name, items.filter((a) => a.category === name)])
    .filter(([, articles]) => articles.length > 0);

// 非公開記事は読める記事ではないので数えない。再掲載の親は子のカテゴリごとに出るので、1 件に数える (specs/018 Revision 6)
export const countArticles = (
  items: readonly (
    | { concealed: true; children: readonly unknown[] }
    | { concealed?: false | undefined; url: string; children: readonly unknown[] }
  )[],
) =>
  new Set(items.flatMap((a) => (a.concealed === true ? [] : [a.url]))).size +
  items.reduce((n, a) => n + a.children.length, 0);
