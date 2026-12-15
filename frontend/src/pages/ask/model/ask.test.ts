import { describe, expect, it, vi } from "vitest";
import { digest } from "#/shared/api";
import type { PromptSession } from "#/shared/lib/prompt-api";
import { ask } from "./ask";

const digests = [
  digest.parse({
    id: "0b2a2f3e-0000-4000-8000-000000000001",
    entryDate: "2026-10-01",
    status: "published",
    articles: Array.from({ length: 7 }, (_, i) => ({
      id: `1b2a2f3e-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      category: "IT系",
      hot: false,
      repost: false,
      hidden: false,
      listed: true,
      originalStatus: "published",
      title: `React tips ${i + 1}`,
      url: `https://example.com/${i + 1}`,
      children: [],
    })),
  }),
];

// 答えを順に返し、送られたプロンプトを数える
const sessionAnswering = (...answers: unknown[]) => {
  const prompts: string[] = [];
  const session: PromptSession = {
    clone: async () => await Promise.resolve(session),
    prompt: async (input) => {
      prompts.push(input);
      return await Promise.resolve(JSON.stringify(answers.at(prompts.length - 1)));
    },
    destroy: vi.fn<() => void>(),
  };
  return { session, prompts };
};

const { signal } = new AbortController();

describe(ask, () => {
  it("says nothing was found without asking for picks when the search finds no article", async () => {
    const { session, prompts } = sessionAnswering({ keywords: ["献立"] });
    const answer = await ask(session, "今日の夕飯", digests, signal);
    expect({ answer, prompts: prompts.length }).toStrictEqual({ answer: [], prompts: 1 });
  });

  it("says nothing was found when every keyword is blank", async () => {
    const { session } = sessionAnswering({ keywords: [" "] });
    await expect(ask(session, "React", digests, signal)).resolves.toStrictEqual([]);
  });

  it("drops picks outside the candidates and repeats, and keeps the first five", async () => {
    const picks = ["c9", "c1", "c1", "c2", "c3", "c4", "c5", "c6"].map((key) => ({
      key,
      reason: "理由",
    }));
    const { session } = sessionAnswering({ keywords: ["react"] }, { picks });
    const answer = await ask(session, "React", digests, signal);
    expect(answer.map((r) => r.article.url)).toStrictEqual(
      [1, 2, 3, 4, 5].map((n) => `https://example.com/${n}`),
    );
  });
});
