import { z } from "zod";
import { category, digestStatus } from "#/shared/api";
import type { ArticleId, Category, ChildArticle, Digest, DigestStatus } from "#/shared/api";
import { shortDescription } from "#/shared/lib/find-articles";

const DEFAULT_LIMIT = 20;
const MAX_RANGE_DAYS = 366;
const DAY_MS = 86_400_000;

// 両端を含まないので、間に入る日付は差から 1 を引いた数
const daysBetween = (after: string, before: string) =>
  (Date.parse(before) - Date.parse(after)) / DAY_MS - 1;

const dateBound = (side: string, pass: string) =>
  z.iso
    .date()
    .describe(
      `${side} (YYYY-MM-DD)。この日を含まないので、${pass}を渡す。after と before の間は 366 日以内`,
    );

export const rangeInput = z
  .object({
    after: dateBound("この日より後の Digest を返す", "期間の初日の前日"),
    before: dateBound("この日より前の Digest を返す", "期間の最終日の翌日"),
  })
  .refine(({ after, before }) => after < before, {
    error: "after は before より前の日付にしてください",
    path: ["after"],
  })
  .refine(({ after, before }) => daysBetween(after, before) <= MAX_RANGE_DAYS, {
    error: "after と before の間は 366 日以内にしてください。期間を分けて呼び直してください",
    path: ["before"],
  });
export type RangeInput = z.infer<typeof rangeInput>;

const BARE_HOST = /^[^\s/:?#@\\*.]+(?:\.[^\s/:?#@\\*.]+)*$/u;

// registerTool が toJSONSchema に通すので、transform と default を使わない (transform は throw し、default は必須になる)
export const findRegisteredInput = rangeInput.safeExtend({
  keywords: z
    .array(z.string().max(50))
    .min(1)
    .max(10)
    .refine((ks) => ks.some((k) => k.trim() !== ""), "空白でない語を 1 つ以上入れてください")
    .optional()
    .describe(
      "タイトルか URL に含まれていそうな語。どれか 1 つを含めば当たり、当たった語の多い順に並ぶ",
    ),
  category: category.optional().describe("指定するとこのカテゴリの記事だけを返す"),
  status: digestStatus.optional().describe("指定するとこの状態の Digest の記事だけを返す"),
  hot: z.boolean().optional().describe("true で HOT の記事だけ、false で HOT でない記事だけを返す"),
  hidden: z
    .boolean()
    .optional()
    .describe("true で隠した記事だけ、false で隠していない記事だけを返す"),
  domain: z
    .string()
    .min(1)
    .max(253)
    .refine(
      (d) => BARE_HOST.test(d) && URL.canParse(`https://${d}`),
      "example.com のように、ホスト名だけを入れてください",
    )
    .optional()
    .describe(
      "ホスト名だけを入れる (例: example.com)。指定すると URL のホストがこのドメインかそのサブドメインの記事だけを返す",
    ),
  limit: z.int().min(1).max(50).optional().describe(`返す件数の上限。省略すると ${DEFAULT_LIMIT}`),
});
export type FindRegisteredInput = z.infer<typeof findRegisteredInput>;

export interface Placement {
  id: ArticleId;
  title: string;
  url: string;
  category: Category;
  description?: string;
  entryDate: string;
  status: DigestStatus;
  hot: boolean;
  hidden: boolean;
  repost: boolean;
  parentId?: ArticleId;
}

// 編集用の項目 (originalStatus・firstPublishedOn など) を混ぜないよう、項目を 1 つずつ書き出す (FR-006)
export const toPlacements = (digests: Digest[]): Placement[] =>
  digests.flatMap(({ entryDate, status, articles }) => {
    const row = (
      a: Pick<
        ChildArticle,
        "id" | "title" | "url" | "category" | "description" | "hot" | "hidden" | "repost"
      >,
      parentId?: ArticleId,
    ): Placement => ({
      id: a.id,
      title: a.title,
      url: a.url,
      category: a.category,
      ...(a.description === undefined ? {} : { description: shortDescription(a.description) }),
      entryDate,
      status,
      hot: a.hot,
      hidden: a.hidden,
      repost: a.repost,
      ...(parentId === undefined ? {} : { parentId }),
    });
    return articles.flatMap((a) => [
      // 子のために呼び出しただけの親はその日の掲載ではない。全状態で読むので concealed は来ない
      ...(a.listed && a.concealed !== true ? [row(a)] : []),
      ...a.children.map((c) => row(c, a.id)),
    ]);
  });

const hostOf = (url: string) => new URL(url).hostname;

export const findPlacements = (
  placements: Placement[],
  {
    keywords = [],
    category: only,
    status,
    hot,
    hidden,
    domain,
    limit = DEFAULT_LIMIT,
  }: FindRegisteredInput,
): { articles: Placement[]; truncated: boolean } => {
  const needles = keywords.map((k) => k.trim().toLowerCase()).filter((k) => k !== "");
  const d = domain === undefined ? undefined : hostOf(`https://${domain}`);
  const hits = placements
    .filter(
      (p) =>
        (only === undefined || p.category === only) &&
        (status === undefined || p.status === status) &&
        (hot === undefined || p.hot === hot) &&
        (hidden === undefined || p.hidden === hidden) &&
        (d === undefined || hostOf(p.url) === d || hostOf(p.url).endsWith(`.${d}`)),
    )
    .map((p) => {
      const text = `${p.title}\n${p.url}`.toLowerCase();
      return { p, score: needles.filter((n) => text.includes(n)).length };
    })
    .filter(({ score }) => needles.length === 0 || score > 0)
    // toSorted は安定なので、同点は日付と Digest の中の並びのまま残る
    .toSorted((a, b) => b.score - a.score)
    .map(({ p }) => p);
  return { articles: hits.slice(0, limit), truncated: hits.length > limit };
};
