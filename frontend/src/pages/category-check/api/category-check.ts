import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  articleId,
  categoryChanges,
  categoryCheckPage,
  recategorizedArticles,
} from "#/shared/api/schemas";
import {
  askCategory,
  backendFetch,
  fullAnswer,
  purgeDigestCaches,
  unwrapBackend,
} from "#/shared/api/index.server";
import { requireAdminToken, requireVerifiedAdmin } from "#/shared/auth/index.server";
import { isQuotaExhausted, isTooLong } from "../model/check";
import type { Answer } from "../model/check";

const DAY_MS = 86_400_000;
const shiftDay = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

export const loadCheckPage = createServerFn({ method: "GET" })
  .validator(
    z
      .object({ from: z.iso.date(), to: z.iso.date(), cursor: articleId.optional() })
      .refine((period) => period.from <= period.to && !isTooLong(period)),
  )
  .handler(async ({ data: { from, to, cursor } }) => {
    // API の after と before は、その日を含まない
    const query = new URLSearchParams({ after: shiftDay(from, -1), before: shiftDay(to, 1) });
    if (cursor !== undefined) {
      query.set("cursor", cursor);
    }
    const res = unwrapBackend(
      await backendFetch(`/articles/category-check?${query}`, {}, { token: requireAdminToken() }),
    );
    return categoryCheckPage.parse(await res.json());
  });

const judge = async (article: { url: string; title: string }): Promise<Answer | "failed"> => {
  try {
    const parsed = fullAnswer.safeParse(await askCategory(article));
    return parsed.success ? parsed.data : "failed";
  } catch (error) {
    // 続けても残りがすべて失敗する (specs/037 research R3)
    if (isQuotaExhausted(error)) {
      throw error;
    }
    console.error({ judgeArticle: article.url, error: String(error) });
    return "failed";
  }
};

export const judgeArticles = createServerFn({ method: "POST" })
  .validator(
    z.object({
      articles: z
        .object({ url: z.url().max(2000), title: z.string().max(500) })
        .array()
        .min(1)
        .max(10),
    }),
  )
  .handler(async ({ data: { articles } }) => {
    await requireVerifiedAdmin();
    return await Promise.all(articles.map(judge));
  });

export const recategorizeArticles = createServerFn({ method: "POST" })
  .validator(z.object({ items: categoryChanges }))
  .handler(async ({ data: { items } }) => {
    const res = unwrapBackend(
      await backendFetch(
        "/articles/recategorize",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ items }),
        },
        { token: requireAdminToken() },
      ),
    );
    const { entryDates, failed } = recategorizedArticles.parse(await res.json());
    if (entryDates.length > 0) {
      await purgeDigestCaches(entryDates);
    }
    return failed;
  });
