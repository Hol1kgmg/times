import { describe, expect, it } from "vitest";
import type { ChannelPath } from "#/shared/config/channels";
import { describeDestinations } from "./navigate-tool";

const everyPath = {
  "/timeline": true,
  "/ask": true,
  "/admin/digests/new": true,
  "/admin/digests": true,
  "/admin/articles/search": true,
} satisfies Record<ChannelPath, true>;

describe(describeDestinations, () => {
  // Chrome の WebMCP ガイドの推奨上限 (adr/frontend/0014)
  it("keeps the description of every destination within 150 characters", () => {
    const paths = Object.keys(everyPath).filter((p): p is ChannelPath => p in everyPath);

    expect(describeDestinations(paths).length).toBeLessThanOrEqual(150);
  });
});
