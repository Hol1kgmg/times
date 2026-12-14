import { describe, expect, it } from "vitest";
import { durationBand } from "./metrics";

describe("問いにかかった時間の帯", () => {
  it("puts each boundary into the band above it", () => {
    expect([4999, 5000, 14_999, 15_000, 30_000, 59_999, 60_000].map(durationBand)).toStrictEqual([
      "lt5s",
      "5to15s",
      "5to15s",
      "15to30s",
      "30to60s",
      "30to60s",
      "60s_plus",
    ]);
  });
});
