import { parseDate } from "@internationalized/date";
import { z } from "zod";
import { category, TIMELINE_PAGE_SIZE } from "#/shared/api";
import type { Article, ArticleId, Category, ChildArticle, Digest } from "#/shared/api";
import { shortDescription } from "#/shared/lib/find-articles";
import { groupByCategory } from "#/shared/lib/group-by-category";
import type { TitleHit } from "./timeline";

// registerTool が toJSONSchema に通すので、transform と default を使わない (findArticlesInput と同じ)
export const readDigestsInput = z
  .object({
    from: z.iso
      .date()
      .optional()
      .describe("Digest の日付がこの日以降のものだけを読む (YYYY-MM-DD)"),
    to: z.iso
      .date()
      .optional()
      .describe("Digest の日付がこの日以前のものだけを読む (YYYY-MM-DD)。続きは next.to を渡す"),
    category: category.optional().describe("指定するとこのカテゴリの記事だけを返す"),
  })
  .refine(({ from, to }) => from === undefined || to === undefined || from <= to, {
    error: "from は to より前の日付にしてください",
    path: ["from"],
  });
export type ReadDigestsInput = z.infer<typeof readDigestsInput>;

interface ToolChild {
  id: ArticleId;
  title: string;
  url: string;
  category: Category;
  hot: boolean;
  description?: string;
}

type ToolArticle =
  | (ToolChild & { repost: boolean; children: ToolChild[] })
  | { concealed: true; category: Category; children: ToolChild[] };

export interface ReadDigestsResult {
  loaded: { from: string; to: string } | null;
  digests: { entryDate: string; articles: ToolArticle[] }[];
  next: { to: string } | null;
}

const toChild = ({ id, title, url, category: c, hot, description }: ChildArticle): ToolChild => ({
  id,
  title,
  url,
  category: c,
  hot,
  ...(description === undefined ? {} : { description: shortDescription(description) }),
});

// 印は DigestPost と同じ式で作り、画面と食い違わせない (specs/018 FR-010)
const toArticle = (a: Article): ToolArticle => {
  const children = a.children.map(toChild);
  if (a.concealed === true) {
    return { concealed: true, category: a.category, children };
  }
  return {
    ...toChild({ ...a, hot: !a.repost && a.hot }),
    repost: a.firstPublishedOn !== undefined,
    children,
  };
};

export const readDigests = (
  digests: Digest[],
  { from, to, category: only }: ReadDigestsInput,
): ReadDigestsResult => {
  const first = digests.at(0);
  const last = digests.at(-1);
  const matched = digests
    .toReversed()
    .filter(({ entryDate }) => (from ?? entryDate) <= entryDate && entryDate <= (to ?? entryDate))
    .map(({ entryDate, articles }) => ({
      entryDate,
      articles: groupByCategory(articles)
        .filter(([c]) => only === undefined || c === only)
        .flatMap(([, as]) => as.map(toArticle)),
    }))
    .filter(({ articles }) => articles.length > 0);
  const page = matched.slice(0, TIMELINE_PAGE_SIZE);
  const oldest = page.at(-1);
  return {
    loaded:
      first === undefined || last === undefined
        ? null
        : { from: first.entryDate, to: last.entryDate },
    digests: page,
    next:
      matched.length > page.length && oldest !== undefined
        ? { to: parseDate(oldest.entryDate).subtract({ days: 1 }).toString() }
        : null,
  };
};

export const showArticleInput = z.object({
  id: z.uuid().describe("記事の id。read_digests か search_articles の返り値をそのまま渡す"),
  entryDate: z.iso
    .date()
    .describe("記事が載っている Digest の日付 (YYYY-MM-DD)。再掲載の記事は日付で行が決まる"),
});
export type ShowArticleInput = z.infer<typeof showArticleInput>;

export const findShown = (
  digests: Digest[],
  { id, entryDate }: ShowArticleInput,
): TitleHit | undefined => {
  const found = digests
    .find((d) => d.entryDate === entryDate)
    ?.articles.flatMap((a) => (a.concealed === true ? a.children : [a, ...a.children]))
    .find((a) => a.id === id && !a.hidden);
  return found === undefined
    ? undefined
    : { entryDate, url: found.url, title: found.title, category: found.category };
};
