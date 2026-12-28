import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { loadLinkPreviewCached } from "./link-preview.server";
import type { LinkPreview } from "#/shared/lib/parse-link-preview";
import { digestsHaveUrl } from "./digest-urls";
import { loadRecentDigests } from "./recent-digests";

// トップの最新の日も範囲に入るので、トップとタイムラインで同じ確認を使う (specs/016 FR-004)
export const getLinkPreview = createServerFn({ method: "GET" })
  .validator(z.url({ protocol: /^https?$/u }).max(2000))
  .handler(async ({ data: url }): Promise<LinkPreview | null> => {
    // 公開エンドポイントなので、任意の URL を受けるとクローラーや踏み台利用で外部 fetch が青天井になる
    const { digests } = await loadRecentDigests();
    if (!digestsHaveUrl(digests, url)) {
      return null;
    }
    const preview = await loadLinkPreviewCached(url);
    // 公開ページの記事カードは見つからないページでも出し方を変えない
    return preview === "missing" ? null : preview;
  });
