import { createServerFn } from "@tanstack/react-start";
import { categoryReviewPage } from "#/shared/api/schemas";
import { categoryCriteria } from "#/shared/api/index.server";
import { aiBackendFetch } from "#/shared/auth/index.server";
import { reviewInput } from "../model/review-input";

export const listArticlesToReview = createServerFn({ method: "GET" })
  .validator(reviewInput)
  .handler(async ({ data }) => {
    const res = await aiBackendFetch(`/articles/category-review?${new URLSearchParams(data)}`);
    return res && { ...categoryCriteria, ...categoryReviewPage.parse(await res.json()) };
  });
