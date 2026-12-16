import { z } from "zod";
import { category } from "#/shared/api";
import type { ArticleId, Category, Digest } from "#/shared/api";

const DEFAULT_LIMIT = 20;

// registerTool が toJSONSchema に通すので、transform と default を使わない (transform は throw し、default は必須になる)
export const findArticlesInput = z
  .object({
    keywords: z
      .array(z.string().max(50))
      .min(1)
      .max(10)
      .refine((ks) => ks.some((k) => k.trim() !== ""), "空白でない語を 1 つ以上入れてください")
      .describe(
        "タイトルに含まれていそうな語。どれか 1 つを含めば当たる。類義語や英語の語を並べると広く探せる",
      ),
    category: category.optional().describe("指定するとこのカテゴリの記事だけを返す"),
    from: z.iso
      .date()
      .optional()
      .describe("Digest の日付がこの日以降の記事だけを返す (YYYY-MM-DD)"),
    to: z.iso.date().optional().describe("Digest の日付がこの日以前の記事だけを返す (YYYY-MM-DD)"),
    limit: z
      .int()
      .min(1)
      .max(50)
      .optional()
      .describe(`返す件数の上限。省略すると ${DEFAULT_LIMIT}`),
  })
  .refine(({ from, to }) => from === undefined || to === undefined || from <= to, {
    message: "from は to より前の日付にしてください",
    path: ["from"],
  });
export type FindArticlesInput = z.infer<typeof findArticlesInput>;

export interface ArticleHit {
  id: ArticleId;
  title: string;
  url: string;
  entryDate: string;
  category: Category;
}

export interface FindArticlesResult {
  articles: ArticleHit[];
  truncated: boolean;
}

// 再掲載は元の掲載の日に数え、隠した記事は載っていない扱いにして、同じ記事を 1 回だけ返す
export const listedArticles = (digests: Digest[]): ArticleHit[] =>
  digests.flatMap(({ entryDate, articles }) =>
    articles
      .flatMap((a) => (a.concealed === true ? a.children : [a, ...a.children]))
      .filter((a) => !a.repost && !a.hidden)
      .map(({ id, title, url, category: c }) => ({ id, title, url, entryDate, category: c })),
  );

export const findArticles = (
  digests: Digest[],
  { keywords, category: only, from, to, limit = DEFAULT_LIMIT }: FindArticlesInput,
): FindArticlesResult => {
  const needles = keywords.map((k) => k.trim().toLowerCase()).filter((k) => k !== "");
  const hits = listedArticles(digests)
    .filter(
      ({ entryDate, category: c }) =>
        (from ?? entryDate) <= entryDate &&
        entryDate <= (to ?? entryDate) &&
        (only === undefined || c === only),
    )
    .map((hit) => {
      const title = hit.title.toLowerCase();
      return { hit, score: needles.filter((n) => title.includes(n)).length };
    })
    .filter(({ score }) => score > 0)
    // toSorted は安定なので、同点・同じ日はページの並び順のまま残る
    .toSorted((a, b) => b.score - a.score || b.hit.entryDate.localeCompare(a.hit.entryDate))
    .map(({ hit }) => hit);
  return { articles: hits.slice(0, limit), truncated: hits.length > limit };
};
