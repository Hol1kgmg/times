import type { Meta, StoryObj } from "@storybook/react-vite";
import type { DigestStatus } from "#/shared/api";
import { digestSummary } from "#/shared/api";
import { fixture } from "#storybook/fixture";
import { withRouter } from "#storybook/with-router";
import { DigestListView } from "./digest-list-page";

const digest = (entryDate: string, status: DigestStatus = "published") =>
  fixture(digestSummary, {
    id: `00000000-0000-4000-8000-0000${entryDate.replaceAll("-", "")}`,
    entryDate,
    status,
  });

const meta = {
  component: DigestListView,
  decorators: [withRouter],
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof DigestListView>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    digests: [
      digest("2026-12-29", "draft"),
      digest("2026-12-28", "draft"),
      digest("2026-12-25"),
      digest("2026-12-24", "private"),
      digest("2026-12-23"),
      digest("2026-12-22"),
      digest("2026-11-30"),
      digest("2026-11-20", "private"),
      digest("2025-12-31"),
    ],
  },
};
export const Empty: Story = { args: { digests: [] } };
