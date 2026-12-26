import { describe, expect, it } from "vitest";
import { agentState, formatRemaining } from "./agent-state";

const issuedAt = "2026-12-22T10:00:00+09:00";
const loggedInAt = "2026-12-22T10:05:00+09:00";
const base = { revoked: false, loggedOut: false, issuedAt, sessionHours: 1 } as const;
const at = (iso: string) => Date.parse(iso);

describe(agentState, () => {
  it("waits for login until 10 minutes after issuing, then ends", () => {
    expect(agentState(base, at("2026-12-22T10:09:59+09:00"))).toStrictEqual({
      state: "waiting",
      until: at("2026-12-22T10:10:00+09:00"),
    });
    expect(agentState(base, at("2026-12-22T10:10:00+09:00")).state).toBe("ended");
  });

  it("is logged in until the chosen hours after login, then ends", () => {
    const agent = { ...base, loggedInAt };

    expect(agentState(agent, at("2026-12-22T11:04:59+09:00")).state).toBe("active");
    expect(agentState(agent, at("2026-12-22T11:05:00+09:00")).state).toBe("ended");
  });

  it("ends on logout and shows revoked first, even within the deadline", () => {
    const now = at(loggedInAt);

    expect(agentState({ ...base, loggedInAt, loggedOut: true }, now).state).toBe("ended");
    expect(agentState({ ...base, loggedInAt, revoked: true }, now).state).toBe("revoked");
  });
});

describe(formatRemaining, () => {
  it("rounds up to the second and shows hours only when left", () => {
    expect(formatRemaining(599_001)).toBe("10:00");
    expect(formatRemaining(86_400_000)).toBe("24:00:00");
  });
});
