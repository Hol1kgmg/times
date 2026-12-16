import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { useState } from "react";
import { fn } from "storybook/test";
import type { PromptAvailability } from "#/shared/lib/prompt-api";
import { AskView } from "./ask-page";
import { digests, fullHistory, storedHistory as history } from "./ask.fixtures";

const THINK_MS = 3000;

const wait = async (ms: number, signal?: AbortSignal) => {
  // oxlint-disable-next-line promise/avoid-new -- 止められる待ちは setTimeout を包むほかなく、Promise.withResolvers は lib の対象外
  await new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("止めました", "AbortError"));
      },
      { once: true },
    );
  });
};

// 探す語の問いか記事を選ぶ問いかは、答えの形 (responseConstraint) で見分ける
const answer = (constraint: Record<string, unknown>) => {
  const schema = JSON.stringify(constraint);
  if (schema.includes('"keywords"')) {
    return { keywords: ["CSS", "パスキー"] };
  }
  const keys = [...new Set(schema.match(/c\d+/gu))].slice(0, 2);
  return { picks: keys.map((key) => ({ key, reason: `${key} の記事が近そうです` })) };
};

interface FakeSession {
  clone: (options: { signal: AbortSignal }) => Promise<FakeSession>;
  prompt: (
    input: string,
    options: { responseConstraint: Record<string, unknown>; signal: AbortSignal },
  ) => Promise<string>;
  destroy: () => void;
}

const session = (fails: boolean): FakeSession => ({
  clone: async ({ signal }) => {
    await wait(0, signal);
    return session(fails);
  },
  prompt: async (_input, { responseConstraint, signal }) => {
    await wait(THINK_MS, signal);
    if (fails) {
      throw new Error("偽の AI の失敗");
    }
    return JSON.stringify(answer(responseConstraint));
  },
  // oxlint-disable-next-line eslint/no-empty-function -- 偽物は手放す資源を持たない
  destroy: () => {},
});

// 本物の Chrome で開いても内蔵の AI を呼ばないよう、どの story でも偽物に差し替える
const fakeAi =
  (availability: PromptAvailability, { fails = false } = {}) =>
  () => {
    const fake = {
      // 確かめている間の表示も見られるよう、少し待ってから答える
      availability: async () => {
        await wait(500);
        return availability;
      },
      create: async ({ monitor }: { monitor?: (m: EventTarget) => void }): Promise<FakeSession> => {
        const progress = new EventTarget();
        monitor?.(progress);
        if (availability === "downloadable") {
          await Promise.all(
            [0.25, 0.5, 0.75, 1].map(async (loaded, i) => {
              await wait(700 * (i + 1));
              progress.dispatchEvent(Object.assign(new Event("downloadprogress"), { loaded }));
            }),
          );
        }
        return session(fails);
      },
    };
    const real = Object.getOwnPropertyDescriptor(globalThis, "LanguageModel");
    Object.defineProperty(globalThis, "LanguageModel", { value: fake, configurable: true });
    return () => {
      if (real === undefined) {
        Reflect.deleteProperty(globalThis, "LanguageModel");
      } else {
        Object.defineProperty(globalThis, "LanguageModel", real);
      }
    };
  };

const HISTORY_KEY = "times.ask.history";
const DROP_OLDEST_KEY = "times.ask.dropOldest";

// story の前の中身に戻し、ほかの story や本物の /ask の履歴を消さない
const seedHistory =
  (entries: unknown[], { dropOldest = false } = {}) =>
  () => {
    const before = [HISTORY_KEY, DROP_OLDEST_KEY].map(
      (key) => [key, localStorage.getItem(key)] as const,
    );
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries));
    if (dropOldest) {
      localStorage.setItem(DROP_OLDEST_KEY, "true");
    } else {
      localStorage.removeItem(DROP_OLDEST_KEY);
    }
    return () => {
      for (const [key, value] of before) {
        if (value === null) {
          localStorage.removeItem(key);
        } else {
          localStorage.setItem(key, value);
        }
      }
    };
  };

// 保存を止めたブラウザと同じく、localStorage に触ると SecurityError を投げる
const blockStorage = () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get: () => {
      throw new DOMException("保存できません", "SecurityError");
    },
  });
  return () => {
    if (real !== undefined) {
      Object.defineProperty(globalThis, "localStorage", real);
    }
  };
};

// URL の search param の代わりに story の中で開いているやりとりを持ち、一覧と詳細を行き来できるようにする
const Routed = ({ onSession, ...args }: ComponentProps<typeof AskView>) => {
  const [opened, setOpened] = useState(args.session);
  return (
    <AskView
      {...args}
      session={opened}
      onSession={(next) => {
        onSession(next);
        setOpened(next);
      }}
    />
  );
};

// 履歴はタブのストアが 1 回だけ読むので、story を切り替えたらブラウザを読み直す
const meta = {
  component: AskView,
  args: { digests, session: undefined, onSession: fn<(session: string | undefined) => void>() },
  render: (args) => <Routed {...args} />,
  // 履歴を指定しない story は空の履歴から始める
  beforeEach: seedHistory([]),
  // シェルのメインと同じく余白なしで描かないと、送信欄の区切り線が両端まで届かない
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AskView>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Ready: Story = { beforeEach: fakeAi("available") };
export const Downloadable: Story = { beforeEach: fakeAi("downloadable") };
export const Unavailable: Story = { beforeEach: fakeAi("unavailable") };
export const NoArticles: Story = { args: { digests: [] }, beforeEach: fakeAi("available") };
export const Failed: Story = { beforeEach: fakeAi("available", { fails: true }) };
export const WithHistory: Story = { beforeEach: [fakeAi("available"), seedHistory(history)] };
export const HistoryFull: Story = { beforeEach: [fakeAi("available"), seedHistory(fullHistory)] };
export const HistoryFullDropOldest: Story = {
  beforeEach: [fakeAi("available"), seedHistory(fullHistory, { dropOldest: true })],
};
export const HistoryUnavailableAi: Story = {
  beforeEach: [fakeAi("unavailable"), seedHistory(history)],
};
export const StorageBlocked: Story = { beforeEach: [fakeAi("available"), blockStorage] };
export const OpenedSession: Story = {
  args: { session: history[0]?.id },
  beforeEach: [fakeAi("available"), seedHistory(history)],
};
export const MissingSession: Story = {
  args: { session: "00000000-0000-4000-8002-999999999999" },
  beforeEach: [fakeAi("available"), seedHistory(history)],
};
