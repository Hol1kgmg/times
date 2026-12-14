import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import type { ArticleHit } from "#/shared/lib/find-articles";
import { resolvePicks } from "../model/history";
import { digests, sessions } from "./ask.fixtures";
import { SessionDetail, SessionMissing } from "./session-detail";

const [found, none, missing] = sessions;

const answered = (session = found, saved = true) => ({
  kind: "answered" as const,
  answer: resolvePicks(session?.picks ?? [], digests),
  askedAt: session?.askedAt ?? "",
  saved,
});

const meta = {
  component: SessionDetail,
  args: {
    question: found?.question ?? "",
    status: answered(),
    onBack: fn<() => void>(),
    onNew: fn<() => void>(),
    onRemove: fn<() => void>(),
    onStop: fn<() => void>(),
    onRetry: fn<() => void>(),
    onOpen: fn<(article: ArticleHit) => void>(),
  },
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof SessionDetail>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Answered: Story = {};
export const NoArticles: Story = {
  args: { question: none?.question ?? "", status: answered(none) },
};
export const WithUnpublished: Story = {
  args: { question: missing?.question ?? "", status: answered(missing) },
};
export const NotSaved: Story = { args: { status: answered(found, false) } };
export const Preparing: Story = { args: { status: { kind: "thinking", preparing: true } } };
export const Thinking: Story = { args: { status: { kind: "thinking", preparing: false } } };
export const Failed: Story = { args: { status: { kind: "failed" } } };
export const Missing: StoryObj<typeof SessionMissing> = {
  render: () => <SessionMissing onBack={fn<() => void>()} />,
};
