import type { Meta, StoryObj } from "@storybook/react-vite";
import { digest } from "#/shared/api";
import { fixture } from "#storybook/fixture";
import { TimelineView } from "./timeline-page";

const day = (n: number, entryDate: string) =>
  fixture(digest, {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    entryDate,
    status: "published",
    articles: [
      {
        id: `00000000-0000-4000-8001-${String(n).padStart(12, "0")}`,
        category: "セキュリティ",
        hot: true,
        repost: false,
        hidden: false,
        listed: true,
        originalStatus: "published",
        title:
          "パスキーの仕組みをちゃんと理解する。狭い画面でも折り返しが少なくなるか確かめる長いタイトル",
        url: "https://example.com/passkey",
        children: [
          {
            id: `00000000-0000-4000-8002-${String(n).padStart(12, "0")}`,
            category: "セキュリティ",
            hot: false,
            repost: false,
            hidden: false,
            originalStatus: "published",
            title: "WebAuthn の仕様を読む",
            url: "https://example.com/webauthn",
          },
        ],
      },
      {
        id: `00000000-0000-4000-8003-${String(n).padStart(12, "0")}`,
        category: "UIデザイン",
        hot: false,
        repost: false,
        hidden: false,
        listed: true,
        originalStatus: "published",
        title: "CSS の @starting-style",
        url: "https://example.org/css",
        children: [],
      },
      {
        id: `00000000-0000-4000-8004-${String(n).padStart(12, "0")}`,
        category: "AI",
        hot: false,
        repost: false,
        hidden: true,
        listed: true,
        originalStatus: "published",
        concealed: true,
        children: [
          {
            id: `00000000-0000-4000-8005-${String(n).padStart(12, "0")}`,
            category: "AI",
            hot: false,
            repost: false,
            hidden: false,
            originalStatus: "published",
            title: "非公開の親の下に残る子",
            url: "https://example.net/child",
          },
        ],
      },
      {
        id: `00000000-0000-4000-8006-${String(n).padStart(12, "0")}`,
        category: "UIデザイン",
        hot: false,
        repost: true,
        hidden: false,
        listed: true,
        originalStatus: "published",
        firstPublishedOn: "2026-10-01",
        title: "前に載せた記事を親として載せ直す。細い行は 1 行に収めて末尾を省略する",
        url: "https://example.org/repost",
        children: [
          {
            id: `00000000-0000-4000-8007-${String(n).padStart(12, "0")}`,
            category: "UIデザイン",
            hot: false,
            repost: false,
            hidden: false,
            originalStatus: "published",
            title: "再掲載の親に付いた続報",
            url: "https://example.org/follow-up",
          },
        ],
      },
    ],
  });

// 届く一覧は新しい順
const digests = [day(3, "2026-11-20"), day(2, "2026-11-19"), day(1, "2026-11-18")];

const meta = {
  component: TimelineView,
  args: {
    first: { digests, olderDone: true, newerDone: true },
    date: undefined,
    admin: undefined,
  },
} satisfies Meta<typeof TimelineView>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Searching: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "読み込んだ記事を探す" }));
  },
};
export const Empty: Story = {
  args: { first: { digests: [], olderDone: true, newerDone: true } },
};
