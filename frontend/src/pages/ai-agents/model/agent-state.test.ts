import { describe, expect, it } from "vitest";
import { agentState } from "./agent-state";

describe(agentState, () => {
  it("shows revoked before used, and used only once the current token logged in", () => {
    const at = "2026-12-22T10:00:00+09:00";
    expect(agentState({ revoked: true, loggedInAt: at })).toBe("revoked");
    expect(agentState({ revoked: false, loggedInAt: at })).toBe("used");
    expect(agentState({ revoked: false, loggedInAt: undefined })).toBe("unused");
  });
});
