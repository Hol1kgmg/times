import { DragDropProvider } from "@dnd-kit/react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import type { Draft, Link } from "../model/board";
import { Box } from "./box";
import { DraftCard } from "./draft-card";
import type { CardActions } from "./draft-card";

const link = (url: string, title: string, extra: Partial<Link> = {}): Link => ({
  id: url,
  url,
  title,
  initialUrl: url,
  source: { title, translation: null },
  translated: false,
  hot: false,
  ...extra,
});
const draft = (extra: Partial<Draft> = {}): Draft => ({
  ...link("https://nextjs.org/blog/security", "Next.js Security News | Next.js"),
  suggested: false,
  category: "セキュリティ",
  children: [],
  ...extra,
});
const child = link("https://nextjs.org/blog/next-15", "Next.js 15", { category: "セキュリティ" });

const meta = {
  component: DraftCard,
  decorators: [
    (Story) => (
      <DragDropProvider>
        <Box count={1} id="セキュリティ">
          <Story />
        </Box>
      </DragDropProvider>
    ),
  ],
  args: {
    draft: draft(),
    index: 0,
    box: "セキュリティ",
    actions: {
      atLimit: false,
      submitting: false,
      registered: new Set(),
      converted: new Set(),
      unavailable: new Set(),
      edit: fn<CardActions["edit"]>(() => null),
      revert: fn<CardActions["revert"]>(),
      swapTitle: fn<CardActions["swapTitle"]>(),
      toggleHot: fn<CardActions["toggleHot"]>(),
      remove: fn<CardActions["remove"]>(),
      canMakeChild: () => false,
      makeChild: fn<CardActions["makeChild"]>(),
      unmakeChild: fn<CardActions["unmakeChild"]>(),
      moveChild: fn<CardActions["moveChild"]>(),
      unhide: fn<CardActions["unhide"]>(),
      canLink: () => true,
      startLink: fn<CardActions["startLink"]>(),
      unlink: fn<CardActions["unlink"]>(),
      canUnlist: () => true,
      setListed: fn<CardActions["setListed"]>(),
    },
  },
} satisfies Meta<typeof DraftCard>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Hot: Story = { args: { draft: draft({ hot: true }) } };
export const WithAlternateTitle: Story = {
  args: {
    draft: draft({ alternate: { title: "Next.js Security News", translation: null } }),
  },
};
export const WithChildren: Story = { args: { draft: draft({ children: [child] }) } };
export const Repost: Story = {
  args: {
    draft: draft({
      repost: { category: "セキュリティ", firstPublishedOn: "2026-11-10", listed: true },
      children: [child],
    }),
  },
};
export const RepostOtherCategory: Story = {
  args: {
    box: "開発技術",
    draft: draft({
      repost: { category: "セキュリティ", firstPublishedOn: "2026-11-10", listed: true },
    }),
  },
};
export const Linked: Story = {
  args: {
    draft: draft({
      repost: { category: "セキュリティ", firstPublishedOn: "2026-11-10", listed: false },
      children: [child],
    }),
  },
};
export const Ghost: Story = {
  args: {
    box: "開発技術",
    draft: draft({ repost: { category: "セキュリティ", listed: false } }),
  },
};
export const RepostUnpublished: Story = {
  args: {
    draft: draft({
      repost: { category: "セキュリティ", listed: true },
      unpublished: true,
      children: [child],
    }),
  },
};
export const Missing: Story = {
  args: {
    draft: draft({
      url: "https://nextjs.org/blog/gone",
      title: "",
      source: { title: "", translation: null },
      category: undefined,
      missing: true,
    }),
  },
};
const untitled = { title: "", source: { title: "", translation: null }, category: undefined };
export const Fetching: Story = { args: { draft: draft({ ...untitled, checking: true }) } };
export const FetchingChild: Story = {
  args: { draft: draft({ children: [{ ...child, ...untitled, checking: true }] }) },
};
export const FetchFailed: Story = { args: { draft: draft(untitled) } };
export const MissingTitled: Story = { args: { draft: draft({ missing: true }) } };
export const Checking: Story = { args: { draft: draft({ checking: true }) } };
export const MissingChild: Story = {
  args: { draft: draft({ children: [{ ...child, title: "", missing: true }] }) },
};
export const Hidden: Story = { args: { draft: draft({ hidden: true }) } };
export const HiddenRepost: Story = {
  args: {
    draft: draft({
      hidden: true,
      repost: { category: "セキュリティ", listed: true },
      children: [child],
    }),
  },
};
export const HiddenChild: Story = {
  args: { draft: draft({ children: [{ ...child, hidden: true }] }) },
};
