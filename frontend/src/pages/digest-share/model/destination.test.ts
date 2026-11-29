import { describe, expect, it } from "vitest";
import { digestDestination } from "./destination";

const published = ["2026-10-20", "2026-10-19", "2026-09-01"];
const since = "2026-09-20";

describe(digestDestination, () => {
  it("sends the latest date to the top", () => {
    expect(digestDestination("2026-10-20", published, since)).toBe("/");
  });

  it("sends another recent date to that day on the timeline", () => {
    expect(digestDestination("2026-10-19", published, since)).toBe("/timeline?date=2026-10-19");
  });

  it("sends a published date before the public timeline range to the top", () => {
    expect(digestDestination("2026-09-01", published, since)).toBe("/");
  });

  it("sends an unpublished date in the range to the top", () => {
    expect(digestDestination("2026-10-01", published, since)).toBe("/");
  });
});
