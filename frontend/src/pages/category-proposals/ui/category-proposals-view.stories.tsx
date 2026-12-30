import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo, useState } from "react";
import type { ComponentProps } from "react";
import { fn, screen, userEvent } from "storybook/test";
import type { z } from "zod";
import { categoryProposal } from "#/shared/api";
import type { FailedCategoryProposal } from "#/shared/api";
import { categoryProposalState } from "#/shared/api/schemas";
import { toast, Toaster } from "#/shared/ui/toast";
import { fixture } from "#storybook/fixture";
import { withRouter } from "#storybook/with-router";
import { CategoryProposalsView } from "./category-proposals-view";

type Input = z.input<typeof categoryProposal>;
type Decide = ComponentProps<typeof CategoryProposalsView>["onApply"];

const base = (n: number) => ({
  articleId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  url: `https://example.com/articles/${n}`,
  from: "開発技術" as const,
  to: "チーム・キャリア" as const,
  currentCategory: "開発技術" as const,
  agentName: "カテゴリの見直し",
  proposedAt: "2026-12-29T12:34:00+09:00",
});

const proposal = (value: Input) => fixture(categoryProposal, value);

const ready = [
  proposal({
    ...base(1),
    state: "ready",
    title: "コードレビューを速く回すために、チームで決めた 5 つのこと",
    reason: "レビューの技術ではなく、チームでの進め方と合意の取り方が中心のため",
    placements: [
      { entryDate: "2026-10-20", repost: false },
      { entryDate: "2026-11-17", repost: true },
    ],
    followers: ["レビューの待ち時間を測ってみた", "小さな PR に分けるコツ"],
  }),
  proposal({
    ...base(2),
    state: "ready",
    title: "エンジニアの評価制度を 1 年かけて作り直した話",
    reason: "評価制度の記事で、開発の技術は扱っていないため",
    placements: [{ entryDate: "2026-11-04", repost: false }],
    followers: [],
  }),
  proposal({
    ...base(3),
    state: "ready",
    title:
      "Staff Engineer として働く: 技術の深さと組織への広がりを両立させるために、最初の半年でやったこととやらなかったこと",
    reason:
      "役割とキャリアの話が中心のため。技術の深さにも触れているが、設計や実装の手順は出てこず、組織の中でどう動いて信頼を得たか、周りをどう巻き込んだかの振り返りがほとんどを占めている",
    placements: [
      { entryDate: "2025-12-02", repost: false },
      { entryDate: "2026-03-10", repost: true },
      { entryDate: "2026-06-16", repost: true },
      { entryDate: "2026-09-08", repost: true },
      { entryDate: "2026-12-01", repost: true },
    ],
    followers: [],
  }),
  proposal({
    ...base(4),
    state: "ready",
    from: "その他",
    to: "AI",
    currentCategory: "その他",
    title: "ローカルで動く小さな言語モデルを比べる",
    reason: "言語モデルの比較が主題のため",
    placements: [{ entryDate: "2026-12-08", repost: false }],
    followers: [],
  }),
];

const blocked = [
  proposal({
    ...base(5),
    state: "blocked",
    title: "スクラムをやめて良かったこと",
    reason: "開発の進め方が中心のため",
    blocked: {
      reason: "follows-parent",
      parent: { title: "アジャイル開発の現在地", entryDate: "2026-11-10" },
    },
  }),
  proposal({
    ...base(6),
    state: "blocked",
    from: "その他",
    to: "AI",
    currentCategory: "面白そうなツール・サービス",
    title: "議事録を自動でまとめるサービスを試した",
    reason: "AI を使った機能の紹介のため",
    blocked: { reason: "category-changed" },
  }),
];

const dismissed = [
  proposal({
    ...base(7),
    state: "dismissed",
    title: "モノレポの CI を 3 分の 1 に縮める",
    reason: "チームの生産性の話が含まれるため",
    decidedAt: "2026-12-29T15:20:00+09:00",
  }),
];

const applied = [
  proposal({
    ...base(8),
    state: "applied",
    currentCategory: "チーム・キャリア",
    title: "リモートでのオンボーディングを見直す",
    reason: "新しく入った人の受け入れ方が主題のため",
    decidedAt: "2026-12-29T15:18:00+09:00",
  }),
];

const all = [...ready, ...blocked, ...dismissed, ...applied];

const decide = fn<Decide>(async () => await Promise.resolve([]));

// 絞り込みはサーバー側で行うので、story では同じ結果になるよう手元で絞る
const Filterable = ({
  items,
  states: initial,
  categories: initialCategories,
  ...args
}: ComponentProps<typeof CategoryProposalsView>) => {
  const [states, setStates] = useState(initial);
  const [categories, setCategories] = useState(initialCategories);
  // 配列を作り直すと候補を読み直したと見なされ、操作の結果が消える
  const shown = useMemo(
    () => items.filter((i) => states.length === 0 || states.includes(i.state)),
    [items, states],
  );
  // キューはモジュールに 1 つなので、前の story の失敗のトーストが残らないように消す
  useEffect(() => toast.clear, []);
  return (
    <>
      <CategoryProposalsView
        {...args}
        categories={categories}
        items={shown}
        states={states}
        onCategoriesChange={setCategories}
        onStatesToggle={(toggled) => {
          setStates((prev) =>
            categoryProposalState.options.filter((s) => prev.includes(s) !== toggled.includes(s)),
          );
        }}
      />
      <Toaster />
    </>
  );
};

const meta = {
  component: CategoryProposalsView,
  args: {
    items: all,
    counts: { ready: 4, blocked: 2, applied: 1, dismissed: 1 },
    states: ["ready"],
    categories: { from: [], to: [] },
    onCategoriesChange: fn<ComponentProps<typeof CategoryProposalsView>["onCategoriesChange"]>(),
    onStatesToggle: fn<ComponentProps<typeof CategoryProposalsView>["onStatesToggle"]>(),
    onApply: decide,
    onDismiss: decide,
    onReopen: fn<ComponentProps<typeof CategoryProposalsView>["onReopen"]>(async () => {
      await Promise.resolve();
    }),
  },
  decorators: [withRouter],
  render: (args) => <Filterable {...args} />,
} satisfies Meta<typeof CategoryProposalsView>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const AllStates: Story = { args: { states: ["ready", "blocked", "applied", "dismissed"] } };
export const Unfiltered: Story = { args: { states: [] } };
export const FilteredByCategory: Story = {
  args: { states: [], categories: { from: ["その他"], to: ["AI"] } },
};
export const CategoryMenuOpen: Story = {
  args: { states: [] },
  play: async () => {
    await userEvent.click(screen.getByRole("button", { name: /^変更後のカテゴリで絞り込む/u }));
  },
};
export const Blocked: Story = { args: { states: ["blocked"] } };
export const Empty: Story = {
  args: { items: [], counts: { ready: 0, blocked: 0, applied: 30, dismissed: 8 } },
};

const selectAll = async () => {
  await userEvent.click(screen.getByRole("checkbox", { name: "表示中の Ready をすべて選ぶ" }));
};

export const Selected: Story = { play: selectAll };

export const Expanded: Story = {
  play: async () => {
    await userEvent.click(
      screen.getByRole("button", { name: `掲載 2 日・子 2 件、「${ready[0].title}」の詳細` }),
    );
  },
};

export const ReasonExpanded: Story = {
  play: async () => {
    await userEvent.click(await screen.findByRole("button", { name: ready[2].reason }));
  },
};

export const Reopened: Story = {
  args: { states: ["dismissed"] },
  play: async () => {
    await userEvent.click(
      screen.getByRole("button", { name: `「${dismissed[0].title}」の見送りを取り消す` }),
    );
  },
};

export const Decided: Story = {
  play: async () => {
    await userEvent.click(screen.getByRole("button", { name: `「${ready[0].title}」を反映` }));
    await userEvent.click(screen.getByRole("button", { name: `「${ready[1].title}」を見送り` }));
  },
};

export const IdCopied: Story = {
  args: { states: [] },
  play: async () => {
    await userEvent.click(
      screen.getByRole("button", { name: `「${ready[1].title}」の ID をコピー` }),
    );
  },
};

const failed: FailedCategoryProposal[] = [
  { articleId: ready[1].articleId, reason: "category-changed" },
];

export const PartlyFailed: Story = {
  args: { onApply: fn<Decide>(async () => await Promise.resolve(failed)) },
  play: async () => {
    await selectAll();
    await userEvent.click(screen.getByRole("button", { name: "まとめて反映" }));
  },
};
