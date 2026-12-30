import { createServerFn } from "@tanstack/react-start";
import { aiBackendFetch } from "#/shared/auth/index.server";
import { newCategoryProposals, savedCategoryProposals } from "../model/proposals";

export const saveCategoryProposals = createServerFn({ method: "POST" })
  .validator(newCategoryProposals)
  .handler(async ({ data }) => {
    const res = await aiBackendFetch("/category-proposals", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data),
    });
    return res && savedCategoryProposals.parse(await res.json());
  });
