import { describe, expect, it, vi } from "vitest";
import { articleId, digest } from "#/shared/api";
import type { ArticleHit } from "#/shared/lib/find-articles";
import type { PromptSession } from "#/shared/lib/prompt-api";
import { ask, pickRecommendations } from "./ask";

const hit = (n: number): ArticleHit => ({
  id: articleId.parse(`1b2a2f3e-0000-4000-8000-${String(n).padStart(12, "0")}`),
  title: `記事 ${n}`,
  url: `https://example.com/${n}`,
  entryDate: "2026-10-01",
  category: "IT系",
});

describe(pickRecommendations, () => {
  it("drops articles outside the candidates and repeats, and keeps at most five", () => {
    const candidates = Array.from({ length: 7 }, (_, i) => hit(i + 1));
    const picks = ["c9", "c1", "c1", "c2", "c3", "c4", "c5", "c6"].map((key) => ({
      key,
      reason: "理由",
    }));
    expect(pickRecommendations(candidates, picks).map((r) => r.article.url)).toStrictEqual(
      [1, 2, 3, 4, 5].map((n) => `https://example.com/${n}`),
    );
  });
});

describe(ask, () => {
  it("says nothing was found without asking for picks when the search finds no article", async () => {
    const prompts: string[] = [];
    const session: PromptSession = {
      clone: async () => await Promise.resolve(session),
      prompt: async (input) => {
        prompts.push(input);
        return await Promise.resolve(JSON.stringify({ keywords: ["献立"] }));
      },
      destroy: vi.fn<() => void>(),
    };
    const digests = [
      digest.parse({
        id: "0b2a2f3e-0000-4000-8000-000000000001",
        entryDate: "2026-10-01",
        status: "published",
        articles: [
          {
            id: "1b2a2f3e-0000-4000-8000-000000000001",
            category: "IT系",
            hot: false,
            repost: false,
            hidden: false,
            listed: true,
            originalStatus: "published",
            title: "React tips",
            url: "https://example.com/1",
            children: [],
          },
        ],
      }),
    ];
    const answer = await ask(session, "今日の夕飯", digests, new AbortController().signal);
    expect({ answer, prompts: prompts.length }).toStrictEqual({ answer: [], prompts: 1 });
  });
});
