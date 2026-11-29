import { createServerOnlyFn } from "@tanstack/react-start";
import { backendFetchRaw } from "./backend.server";
import { cacheKey, cachedJson } from "./cache.server";
import { digestIndex } from "./schemas";

const TTL_SECONDS = 300;

export const loadDigestIndex = createServerOnlyFn(
  async () =>
    await cachedJson(cacheKey.digestIndex, digestIndex, TTL_SECONDS, async () => {
      const res = await backendFetchRaw("/digests/index");
      if (!res.ok) {
        throw new Error(`backend ${res.status}: GET /digests/index`);
      }
      return digestIndex.parse(await res.json());
    }),
);
