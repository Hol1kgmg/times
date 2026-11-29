import { createServerOnlyFn } from "@tanstack/react-start";
import { backendFetchRaw } from "./backend.server";
import { cacheKey, cachedJson } from "./cache.server";
import { recentDigestPage } from "./schemas";

const TTL_SECONDS = 300;

// 31 日分を 1 キーで載せる。before ごとに載せるとキーが増え、日付を変えるだけでキャッシュを外される (specs/016 FR-010)
export const loadRecentDigests = createServerOnlyFn(
  async () =>
    await cachedJson(cacheKey.recentDigests, recentDigestPage, TTL_SECONDS, async () => {
      const res = await backendFetchRaw("/digests/recent");
      if (!res.ok) {
        throw new Error(`backend ${res.status}: GET /digests/recent`);
      }
      return recentDigestPage.parse(await res.json());
    }),
);
