import { Result } from "@praha/byethrow";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isInFeed, loadFeedXml, loadRecentDigests } from "#/shared/api/index.server";
import { digestDestination } from "../model/destination";

class BackendReadError extends Error {
  override readonly name = "BackendReadError";
}

const backendRead = (error: unknown) =>
  new BackendReadError("backend read failed", { cause: error });

// 載っていない日付の連打を backend に届けないよう、キャッシュ済みのフィードと直近の Digest だけで判定する (specs/010 research R7)
// 読めなくてもトップと同じ og で応えれば仕様を満たすので、失敗はページのエラーにしない (specs/016 FR-007)
export const checkFeedEntry = createServerFn({ method: "GET" })
  .validator(z.iso.date())
  .handler(async ({ data }) => {
    const [feed, recent] = await Promise.all([
      Result.try({ try: async () => isInFeed(await loadFeedXml(), data), catch: backendRead }),
      Result.try({ try: async () => await loadRecentDigests(), catch: backendRead }),
    ]);
    return {
      inFeed: Result.isSuccess(feed) && feed.value,
      // フィードは公開時刻の順なので、最新の日付と範囲は timeline と同じ行から取る
      to: Result.isSuccess(recent)
        ? digestDestination(
            data,
            recent.value.digests.map((d) => d.entryDate),
          )
        : "/",
    };
  });
