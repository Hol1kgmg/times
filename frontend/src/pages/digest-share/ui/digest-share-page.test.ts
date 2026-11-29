import { describe, expect, it } from "vitest";
import { digestShareHead } from "./digest-share-page";

const ogImage = (inFeed: boolean) =>
  digestShareHead({ date: "2026-10-20", to: "/", inFeed }).meta.find(
    (m) => "property" in m && m.property === "og:image",
  );

describe(digestShareHead, () => {
  it("points og:image at the date image for a date in the feed", () => {
    expect(ogImage(true)?.content).toContain("/feed/images/2026-10-20.png");
  });

  it("leaves og:image to the top page's for a date not in the feed", () => {
    expect(ogImage(false)).toBeUndefined();
  });
});
