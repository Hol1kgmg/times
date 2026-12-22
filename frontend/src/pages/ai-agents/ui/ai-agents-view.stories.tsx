import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { fn, screen, userEvent } from "storybook/test";
import type { z } from "zod";
import { aiAgent } from "#/shared/api";
import { fixture } from "#storybook/fixture";
import { withRouter } from "#storybook/with-router";
import { AiAgentsView } from "./ai-agents-view";

type OnCreate = ComponentProps<typeof AiAgentsView>["onCreate"];

// 残り時間は今の時刻から数えるので、開いた時刻からさかのぼって作る
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const agent = (n: number, extra: Partial<z.input<typeof aiAgent>> = {}) =>
  fixture(aiAgent, {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    name: `本番の調査 ${n}`,
    role: "operator",
    revoked: false,
    loggedOut: false,
    sessionHours: 1,
    issuedAt: "2026-12-20T10:00:00+09:00",
    createdBy: "Hol1kgmg",
    ...extra,
  });

const meta = {
  component: AiAgentsView,
  args: {
    agents: [
      agent(1, { issuedAt: ago(1) }),
      agent(2, { role: "analyst", sessionHours: 8, issuedAt: ago(35), loggedInAt: ago(30) }),
      agent(3, {
        name: "記事の収集を毎朝まわす AI。名前が長いと、広い画面では名前の列の中で省略し、操作のメニューで全文を出す",
        role: "collector",
        sessionHours: 24,
        issuedAt: "2025-12-19T07:55:00+09:00",
        loggedInAt: "2025-12-19T08:00:00+09:00",
      }),
      agent(4, { issuedAt: ago(15), loggedInAt: ago(10), loggedOut: true }),
      agent(6, { revoked: true }),
      agent(5, { revoked: true, loggedInAt: "2026-12-20T10:05:00+09:00" }),
    ],
    onCreate: fn<OnCreate>(
      async () =>
        await Promise.resolve({
          nameTaken: false,
          token: `ai_${"x".repeat(32)}`,
        }),
    ),
    onReissue: fn(async () => await Promise.resolve(`ai_${"y".repeat(32)}`)),
    onRevoke: fn(async () => {
      await Promise.resolve();
    }),
    onDelete: fn(async () => {
      await Promise.resolve();
    }),
  },
  decorators: [withRouter],
} satisfies Meta<typeof AiAgentsView>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { agents: [] } };

const openCreate = async () => {
  await userEvent.click(screen.getByRole("button", { name: "登録" }));
};

const submitCreate = async () => {
  await openCreate();
  await userEvent.type(await screen.findByRole("textbox", { name: "名前" }), "本番の調査 1");
  await userEvent.click(screen.getByRole("button", { name: "発行" }));
};

export const Create: Story = { play: openCreate };
export const NameTaken: Story = {
  args: { onCreate: fn<OnCreate>(async () => await Promise.resolve({ nameTaken: true })) },
  play: submitCreate,
};
const chooseAction = async (name: string, item: string) => {
  await userEvent.click(screen.getByRole("button", { name: `${name} の操作` }));
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
};

export const Token: Story = { play: submitCreate };
export const Reissue: Story = {
  play: async () => {
    await chooseAction("本番の調査 2", "トークンを再発行");
  },
};
export const Revoke: Story = {
  play: async () => {
    await chooseAction("本番の調査 2", "停止する");
  },
};
export const Delete: Story = {
  play: async () => {
    await chooseAction("本番の調査 4", "削除する");
  },
};
