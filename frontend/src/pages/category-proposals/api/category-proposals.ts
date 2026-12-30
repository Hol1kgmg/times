import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  appliedCategoryProposals,
  articleId,
  categoryProposalDecisions,
  categoryProposalList,
  categoryProposalState,
  dismissedCategoryProposals,
} from "#/shared/api/schemas";
import { backendFetch, purgeDigestCaches, unwrapBackend } from "#/shared/api/index.server";
import { requireAdminToken } from "#/shared/auth/index.server";

const post = (items: z.infer<typeof categoryProposalDecisions>) => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ items }),
});

export const listCategoryProposals = createServerFn({ method: "GET" })
  .validator(z.object({ states: categoryProposalState.array().min(1) }))
  .handler(async ({ data: { states } }) => {
    const query = new URLSearchParams(states.map((s) => ["state", s]));
    const res = unwrapBackend(
      await backendFetch(`/category-proposals?${query}`, {}, { token: requireAdminToken() }),
    );
    return categoryProposalList.parse(await res.json());
  });

export const applyCategoryProposals = createServerFn({ method: "POST" })
  .validator(z.object({ items: categoryProposalDecisions }))
  .handler(async ({ data: { items } }) => {
    const res = unwrapBackend(
      await backendFetch("/category-proposals/apply", post(items), { token: requireAdminToken() }),
    );
    const { entryDates, failed } = appliedCategoryProposals.parse(await res.json());
    if (entryDates.length > 0) {
      await purgeDigestCaches(entryDates);
    }
    return failed;
  });

export const dismissCategoryProposals = createServerFn({ method: "POST" })
  .validator(z.object({ items: categoryProposalDecisions }))
  .handler(async ({ data: { items } }) => {
    const res = unwrapBackend(
      await backendFetch("/category-proposals/dismiss", post(items), {
        token: requireAdminToken(),
      }),
    );
    return dismissedCategoryProposals.parse(await res.json()).failed;
  });

export const reopenCategoryProposal = createServerFn({ method: "POST" })
  .validator(z.object({ id: articleId }))
  .handler(async ({ data: { id } }) => {
    unwrapBackend(
      await backendFetch(
        `/category-proposals/${id}/reopen`,
        { method: "POST" },
        { token: requireAdminToken() },
      ),
    );
  });
