import { describe, expect, it } from "vitest";
import { digest } from "./schemas";
import { timelineNotice } from "./timeline-notice";

const on = (entryDate: string) =>
  digest.parse({
    id: "0b2a2f3e-0000-4000-8000-000000000001",
    entryDate,
    status: "published",
    articles: [],
  });

describe(timelineNotice, () => {
  it("says nothing when the requested day is shown", () => {
    expect(timelineNotice([on("2026-11-20")], "2026-11-20", "2026-10-21")).toBeUndefined();
  });

  it("tells that the day has no digest when it is inside the range", () => {
    expect(timelineNotice([on("2026-11-20")], "2026-11-19", "2026-10-21")).toBe("missing");
  });

  it("tells that the day is out of range without revealing whether it has a digest", () => {
    expect(timelineNotice([on("2026-10-20")], "2026-10-20", "2026-10-21")).toBe("outOfRange");
  });
});
