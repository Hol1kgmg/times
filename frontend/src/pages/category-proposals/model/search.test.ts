import { describe, expect, it } from "vitest";
import { statesOf, toggleStates } from "./search";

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

describe(toggleStates, () => {
  it("keeps the state chosen just before when another one is toggled", () => {
    const first = toggleStates(undefined, ["applied"]);

    expect(toggleStates(first, ["dismissed"])).toBe("ready,applied,dismissed");
  });

  it("stays emptied when the last state is turned off", () => {
    expect(toggleStates(undefined, ["ready"])).toBe("");
  });
});
