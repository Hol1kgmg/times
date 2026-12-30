import { createServerFn } from "@tanstack/react-start";
import { categoryProposalLookup } from "#/shared/api/schemas";
import { categoryCriteria } from "#/shared/api/index.server";
import { aiBackendFetch } from "#/shared/auth/index.server";
import { proposalInput } from "../model/proposal-input";

export const getCategoryProposals = createServerFn({ method: "GET" })
  .validator(proposalInput)
  .handler(async ({ data: { ids } }) => {
    const query = new URLSearchParams(ids.map((id) => ["id", id]));
    const res = await aiBackendFetch(`/category-proposals/lookup?${query}`);
    return res && { ...categoryCriteria, ...categoryProposalLookup.parse(await res.json()) };
  });
