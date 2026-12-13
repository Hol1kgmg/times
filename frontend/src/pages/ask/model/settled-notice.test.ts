import { describe, expect, it } from "vitest";
import { settledNotice } from "./settled-notice";

describe(settledNotice, () => {
  it("tells the answer arrived only while away from /ask", () => {
    expect(settledNotice("answered", false)).toStrictEqual({
      kind: "success",
      text: "答えが出ました。#ask で見られます",
    });
    expect(settledNotice("answered", true)).toBeUndefined();
  });

  it("tells the failure only while away from /ask and never on stop", () => {
    expect(settledNotice("failed", false)).toStrictEqual({
      kind: "error",
      text: "うまく答えられませんでした。#ask からもう一度試せます",
    });
    expect(settledNotice("stopped", false)).toBeUndefined();
  });
});
