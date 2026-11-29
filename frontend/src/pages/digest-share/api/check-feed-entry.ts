import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isInFeed, loadDigestIndex, loadFeedXml } from "#/shared/api/index.server";
import { digestDestination } from "../model/destination";

// 載っていない日付の連打を backend に届けないよう、キャッシュ済みのフィードで先に判定し、載る日付だけ索引を読む (specs/010 FR-012)
// 読めないときは握りつぶさずエラーにする。200 でトップの og を返すとクローラーがそれを覚え、取り直さないため (specs/016 FR-007)
export const checkFeedEntry = createServerFn({ method: "GET" })
  .validator(z.iso.date())
  .handler(async ({ data }) => {
    if (!isInFeed(await loadFeedXml(), data)) {
      return { inFeed: false, to: "/" };
    }
    const { digests, since } = await loadDigestIndex();
    return {
      inFeed: true,
      // フィードは公開時刻の順なので、最新の日付と範囲は backend が timeline と同じ規則で出した索引から取る
      to: digestDestination(
        data,
        digests.map((d) => d.entryDate),
        since,
      ),
    };
  });
