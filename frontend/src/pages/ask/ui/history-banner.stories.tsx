import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { HistoryBanner } from "./session-list";

const meta = {
  component: HistoryBanner,
  args: {
    persist: "storage",
    count: 3,
    empty: false,
    dropOldest: false,
    onDropOldest: fn<(on: boolean) => void>(),
    onClear: fn<() => void>(),
  },
} satisfies Meta<typeof HistoryBanner>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Saving: Story = {};
export const DropOldest: Story = { args: { count: 30, dropOldest: true } };
export const Empty: Story = { args: { count: 0, empty: true } };
export const Loading: Story = { args: { persist: "loading" } };
export const Memory: Story = { args: { persist: "memory" } };
