import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isInFeed, loadFeedXml, loadRecentDigests } from "#/shared/api/index.server";
import { digestDestination } from "../model/destination";

// 載っていない日付の連打を backend に届けないよう、キャッシュ済みのフィードで判定する (specs/010 research R7)
// フィードは公開時刻の順なので、最新の日付と範囲は timeline と同じ行から取る
export const checkFeedEntry = createServerFn({ method: "GET" })
  .validator(z.iso.date())
  .handler(async ({ data }) => {
    if (!isInFeed(await loadFeedXml(), data)) {
      throw notFound();
    }
    const { digests } = await loadRecentDigests();
    return digestDestination(
      data,
      digests.map((d) => d.entryDate),
    );
  });
