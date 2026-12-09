import type { Meta, StoryObj } from "@storybook/react-vite";
import { digest } from "#/shared/api";
import type { PromptAvailability } from "#/shared/lib/prompt-api";
import { fixture } from "#storybook/fixture";
import { AskView } from "./ask-page";

const article = (n: number, title: string, url: string) => ({
  id: `00000000-0000-4000-8001-${String(n).padStart(12, "0")}`,
  category: "UI系" as const,
  hot: false,
  repost: false,
  hidden: false,
  listed: true,
  originalStatus: "published" as const,
  title,
  url,
  children: [],
});

const digests = [
  fixture(digest, {
    id: "00000000-0000-4000-8000-000000000001",
    entryDate: "2026-11-20",
    status: "published",
    articles: [
      article(1, "パスキーの仕組みをちゃんと理解する", "https://example.com/passkey"),
      article(2, "CSS の @starting-style", "https://example.org/css"),
      article(3, "CSS の field-sizing で入力欄を伸ばす", "https://example.org/field-sizing"),
    ],
  }),
];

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

const meta = {
  component: AskView,
  args: { digests },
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
