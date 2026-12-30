import { getRouteApi } from "@tanstack/react-router";
import {
  applyCategoryProposals,
  dismissCategoryProposals,
  reopenCategoryProposal,
} from "../api/category-proposals";
import { categoriesOf, statesOf } from "../model/search";
import { CategoryProposalsView } from "./category-proposals-view";

const route = getRouteApi("/_shell/_admin/admin/articles/categories");

export const CategoryProposalsPage = () => {
  const { state, from, to } = route.useSearch();
  const navigate = route.useNavigate();
  const update = (
    next: { state?: string; from?: string | undefined; to?: string | undefined },
    keepLoaded: boolean,
  ) => {
    void navigate({
      search: (prev) => ({ ...prev, ...next }),
      state: { keepLoaded },
      replace: true,
      resetScroll: false,
    });
  };
  return (
    <CategoryProposalsView
      {...route.useLoaderData()}
      categories={{ from: categoriesOf(from), to: categoriesOf(to) }}
      states={statesOf(state)}
      onApply={async (items) => await applyCategoryProposals({ data: { items } })}
      onCategoriesChange={(categories) => {
        update(
          {
            from: categories.from.join(",") || undefined,
            to: categories.to.join(",") || undefined,
          },
          true,
        );
      }}
      onDismiss={async (items) => await dismissCategoryProposals({ data: { items } })}
      onReopen={async (id) => {
        await reopenCategoryProposal({ data: { id } });
      }}
      onStatesChange={(states) => {
        update({ state: states.join(",") }, false);
      }}
    />
  );
};
