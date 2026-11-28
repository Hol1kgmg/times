import { describe, expect, it } from "vitest";
import { pageOf } from "./recent-digests";
import { digest } from "./schemas";

const day = (n: number) =>
  digest.parse({
    id: `0b2a2f3e-0000-4000-8000-${String(n).padStart(12, "0")}`,
    entryDate: `2026-10-${String(n).padStart(2, "0")}`,
    status: "published",
    articles: [],
  });

// 新しい順
const range = { digests: [day(20), day(15), day(10)] };

describe(pageOf, () => {
  it("returns the digests strictly before the given date, newest first, up to the limit", () => {
    expect(pageOf(range, { before: "2026-10-20", limit: 1 })).toStrictEqual({ digests: [day(15)] });
  });

  it("returns nothing for a before at or past the start of the range", () => {
    expect(pageOf(range, { before: "2026-10-10" })).toStrictEqual({ digests: [] });
  });
});
