import { describe, expect, it } from "vitest";
import { statesOf } from "./search";

describe(statesOf, () => {
  it("shows only ready proposals until a state is chosen", () => {
    expect(statesOf(undefined)).toStrictEqual(["ready"]);
  });

  it("keeps an emptied filter apart from an unset one", () => {
    expect(statesOf("")).toStrictEqual([]);
  });

  it("reads the chosen states and drops unknown ones", () => {
    expect(statesOf("dismissed,unknown,ready")).toStrictEqual(["ready", "dismissed"]);
  });
});
