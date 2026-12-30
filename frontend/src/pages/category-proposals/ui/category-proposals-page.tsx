import { getRouteApi } from "@tanstack/react-router";
import {
  applyCategoryProposals,
  dismissCategoryProposals,
  reopenCategoryProposal,
} from "../api/category-proposals";
import { categoriesOf, statesOf, toggleStates } from "../model/search";
import { CategoryProposalsView } from "./category-proposals-view";

const route = getRouteApi("/_shell/_admin/admin/articles/categories");

export const CategoryProposalsPage = () => {
  const { state, from, to } = route.useSearch();
  const navigate = route.useNavigate();
  const update = (next: { from?: string | undefined; to?: string | undefined }) => {
    void navigate({
      search: (prev) => ({ ...prev, ...next }),
      state: { keepLoaded: true },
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
        update({
          from: categories.from.join(",") || undefined,
          to: categories.to.join(",") || undefined,
        });
      }}
      onDismiss={async (items) => await dismissCategoryProposals({ data: { items } })}
      onReopen={async (id) => {
        await reopenCategoryProposal({ data: { id } });
      }}
      onStatesToggle={(toggled) => {
        void navigate({
          // 画面の states は読み直しが終わるまで古く、続けて押すと前の選択が消える
          search: (prev) => ({ ...prev, state: toggleStates(prev.state, toggled) }),
          state: { keepLoaded: false },
          replace: true,
          resetScroll: false,
        });
      }}
    />
  );
};
