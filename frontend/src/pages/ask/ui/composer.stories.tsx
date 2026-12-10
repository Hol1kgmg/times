import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Composer } from "./composer";

const meta = {
  component: Composer,
  args: {
    text: "",
    disabled: false,
    button: { kind: "send", disabled: true },
    onTextChange: fn<(text: string) => void>(),
    onSubmit: fn<() => void>(),
  },
} satisfies Meta<typeof Composer>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Typed: Story = {
  args: {
    text: "CSS で入力欄を中身に合わせて伸ばしたい",
    button: { kind: "send", disabled: false },
  },
};
export const Thinking: Story = {
  args: { button: { kind: "stop", disabled: false, onStop: fn<() => void>() } },
};
export const Unavailable: Story = { args: { disabled: true } };
