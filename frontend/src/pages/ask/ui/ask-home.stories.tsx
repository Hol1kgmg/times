import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { AskHome } from "./ask-home";
import { sessions } from "./ask.fixtures";
import { Composer } from "./composer";
import { HistoryBanner, SessionList } from "./session-list";

const GUIDE =
  "探している記事の情報 (テーマ・キーワード・覚えている内容など) を書いてくれたら、#timeline の記事から近いものを探してきます。ローカル AI で動いているため、ここでの会話はサーバーで保存されず、学習されません。";

const composer = (disabled = false) => (
  <Composer
    button={{ kind: "send", disabled: true }}
    disabled={disabled}
    text=""
    onSubmit={fn<() => void>()}
    onTextChange={fn<(text: string) => void>()}
  />
);

const history = (list = sessions) => (
  <>
    <HistoryBanner
      count={list.length}
      dropOldest={false}
      empty={list.length === 0}
      persist="storage"
      onClear={fn<() => void>()}
      onDropOldest={fn<(on: boolean) => void>()}
    />
    <SessionList
      sessions={list}
      onOpen={fn<(id: string) => void>()}
      onRemove={fn<(id: string) => void>()}
    />
  </>
);

const meta = {
  component: AskHome,
  args: { status: GUIDE, composer: composer(), history: history() },
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AskHome>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Ready: Story = {};
export const FirstVisit: Story = { args: { history: history([]) } };
export const Downloadable: Story = {
  args: {
    status: "AI のモデルをダウンロードすると相談できます",
    action: { label: "AI を準備する", onPress: fn<() => void>() },
    composer: composer(true),
  },
};
// AI が使えなくても、前の履歴は見られて消せる
export const Unavailable: Story = {
  args: {
    status:
      "この環境ではブラウザに内蔵の AI が使えないです。外部の AI からは #timeline のツール (search_articles) で記事を探せます",
    composer: composer(true),
  },
};
