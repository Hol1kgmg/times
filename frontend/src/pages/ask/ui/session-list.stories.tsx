import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { parseHistory } from "../model/history";
import { fullHistory, sessions } from "./ask.fixtures";
import { SessionList } from "./session-list";

const meta = {
  component: SessionList,
  args: { sessions, onOpen: fn<(id: string) => void>(), onRemove: fn<(id: string) => void>() },
} satisfies Meta<typeof SessionList>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Sessions: Story = {};
export const Empty: Story = { args: { sessions: [] } };
// いっぱいのときに足した答えは画面にだけあり、一覧で残してないと分かる
export const WithUnsaved: Story = {
  args: {
    sessions: [
      ...parseHistory(fullHistory).map((x) => ({ ...x, saved: true })),
      { ...sessions[0], id: "00000000-0000-4000-8004-000000000001", saved: false },
    ],
  },
};
