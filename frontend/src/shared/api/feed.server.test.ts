import { describe, expect, it } from "vitest";
import { feedImageAlt, isInFeed } from "./feed.server";

const xml =
  "<rss><channel><link>https://z-times.dev/</link><item><link>https://z-times.dev/digest/2026-10-20</link></item></channel></rss>";

describe(isInFeed, () => {
  it("accepts a date listed in the feed but not a prefix of one", () => {
    expect(isInFeed(xml, "2026-10-20")).toBeTruthy();
    expect(isInFeed(xml, "2026-10-2")).toBeFalsy();
  });
});

describe(feedImageAlt, () => {
  it("reads the alt of the date's image with HTML escapes undone", () => {
    const item = `<description><![CDATA[<img src="https://z-times.dev/feed/images/2026-10-20.png?v=2" alt="10月20日(火)。「A &amp; &#34;B&#34; &lt;C&gt;」" width="1200">]]></description>`;

    expect(feedImageAlt(item, "2026-10-20")).toBe('10月20日(火)。「A & "B" <C>」');
    expect(feedImageAlt(item, "2026-10-21")).toBeUndefined();
  });
});
