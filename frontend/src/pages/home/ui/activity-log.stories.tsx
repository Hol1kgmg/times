import type { Meta, StoryObj } from "@storybook/react-vite";
import { Temporal } from "temporal-polyfill/implementation";
import { digestIndex } from "#/shared/api/schemas";
import { fixture } from "#storybook/fixture";
import { withRouter } from "#storybook/with-router";
import { ActivityLog } from "./activity-log";

// 部品は今日をブラウザで決めるので、固定の日付だと表示範囲から外れる
const today = Temporal.Now.plainDateISO("Asia/Tokyo");

// backend と同じく、新しい順に並べ、範囲は最新の公開日の 30 日前から
const indexOf = (daysAgoToCount: [number, number][]) => {
  const days = [...new Map(daysAgoToCount)].toSorted(([a], [b]) => a - b);
  return fixture(digestIndex, {
    digests: days.map(([daysAgo, articleCount], i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      entryDate: today.subtract({ days: daysAgo }).toString(),
      articleCount,
    })),
    since: today.subtract({ days: (days[0]?.[0] ?? 0) + 30 }).toString(),
  });
};

const daily = Array.from({ length: 35 }, (_, i) => i)
  .filter((i) => i % 6 !== 5)
  .map((i): [number, number] => [i, 3 + ((i * 7) % 15)]);
const sparse = [40, 55, 63, 90, 120, 150, 200, 230, 280, 330].map((i): [number, number] => [
  i,
  4 + (i % 9),
]);

const meta = {
  component: ActivityLog,
  decorators: [withRouter],
  args: { index: indexOf([...daily, ...sparse]), showRange: true },
} satisfies Meta<typeof ActivityLog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sparse: Story = {
  args: {
    index: indexOf([
      [14, 6],
      [16, 3],
      [30, 9],
      [44, 2],
    ]),
  },
};

export const Skewed: Story = {
  args: { index: indexOf([...daily, [3, 120]]) },
};

export const Admin: Story = {
  args: { showRange: false },
};

export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 375 }}>
        <Story />
      </div>
    ),
  ],
};
