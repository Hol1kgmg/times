import { createFileRoute } from "@tanstack/react-router";
import {
  CategoryProposalsPage,
  listCategoryProposals,
  proposalSearch,
  statesOf,
} from "#/pages/category-proposals";
import { categoryProposalState } from "#/shared/api";

export const Route = createFileRoute("/_shell/_admin/admin/articles/categories")({
  validateSearch: proposalSearch,
  loaderDeps: ({ search: { state } }) => ({ state }),
  // カテゴリの絞り込みで読み直すと、決めた行が動く。開き直しと状態の切り替えでは必ず読み直す (specs/036 FR-023)
  shouldReload: ({ location }) => location.state.keepLoaded !== true,
  gcTime: 0,
  loader: async ({ deps: { state } }) => {
    const states = statesOf(state);
    return await listCategoryProposals({
      data: { states: states.length === 0 ? categoryProposalState.options : states },
    });
  },
  component: CategoryProposalsPage,
});
