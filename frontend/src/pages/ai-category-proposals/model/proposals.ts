import { z } from "zod";
import type { components } from "#/shared/api";
import { articleId, category } from "#/shared/api";

type Schemas = components["schemas"];

export const newCategoryProposals = z.object({
  items: z
    .object({
      articleId: articleId.describe(
        "list_articles_to_review が返した記事の id か、管理者から渡された候補の ID",
      ),
      category: category.describe("変更後のカテゴリ"),
      reason: z
        .string()
        .max(200)
        .regex(/\S/u, "理由を入れてください")
        .describe("このカテゴリにした短い理由 (200 字以内)。管理者が確かめるときに読む"),
    })
    .array()
    .min(1)
    .max(100)
    .describe("保存する候補。同じ記事が 2 回以上あれば、最後のものだけを使う"),
}) satisfies z.ZodType<Schemas["NewCategoryProposals"]>;

export const savedCategoryProposals = z.object({
  skipped: z
    .object({
      articleId,
      reason: z.enum(["not-reviewable", "same-category", "dismissed"]),
    })
    .array(),
}) satisfies z.ZodType<Schemas["SavedCategoryProposals"]>;
