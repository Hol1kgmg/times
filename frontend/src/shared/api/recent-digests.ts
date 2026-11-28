import { createServerOnlyFn } from "@tanstack/react-start";
import { backendFetchRaw } from "./backend.server";
import { cacheKey, cachedJson } from "./cache.server";
import type { Digest } from "./schemas";
import { digestPage } from "./schemas";

const TTL_SECONDS = 300;

// 31 日分を 1 キーで載せ、ページは切り出す。before ごとに載せるとキーが増え、日付を変えるだけでキャッシュを外される (specs/016 FR-010)
export const loadRecentDigests = createServerOnlyFn(
  async () =>
    await cachedJson(cacheKey.recentDigests, digestPage, TTL_SECONDS, async () => {
      const res = await backendFetchRaw("/digests/recent");
      if (!res.ok) {
        throw new Error(`backend ${res.status}: GET /digests/recent`);
      }
      return digestPage.parse(await res.json());
    }),
);

// backend の /digests/published と同じ切り方 (before は含まない、limit の既定は 7)
export const pageOf = (
  { digests }: { digests: Digest[] },
  { before, limit = 7 }: { before?: string; limit?: number },
) => ({
  digests: digests.filter((d) => before === undefined || d.entryDate < before).slice(0, limit),
});
