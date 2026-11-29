import { describe, expect, it } from "vitest";
import { digestDestination } from "./destination";

const recent = ["2026-10-20", "2026-10-19"];

describe(digestDestination, () => {
  it("sends the latest date to the top", () => {
    expect(digestDestination("2026-10-20", recent)).toBe("/");
  });

  it("sends another recent date to that day on the timeline", () => {
    expect(digestDestination("2026-10-19", recent)).toBe("/timeline?date=2026-10-19");
  });

  it("sends a date outside the public timeline range to the top", () => {
    expect(digestDestination("2026-09-01", recent)).toBe("/");
  });
});
