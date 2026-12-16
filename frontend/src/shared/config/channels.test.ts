import { describe, expect, it } from "vitest";
import { channelsFor } from "./channels";

describe(channelsFor, () => {
  it("offers only the public channels to a viewer who is not logged in", () => {
    expect(channelsFor({}).map((c) => c.to)).toStrictEqual(["/timeline", "/ask"]);
  });
});
