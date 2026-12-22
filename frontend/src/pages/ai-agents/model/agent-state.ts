import type { AiAgent } from "#/shared/api";

// backend の ai_agents.sql と同じ値。API は期限の日時を返さないので、発行の日時に足して出す
export const tokenMinutes = 10;

type Facts = Pick<AiAgent, "revoked" | "loggedOut" | "issuedAt" | "loggedInAt" | "sessionHours">;

export const agentState = (agent: Facts, now: number) => {
  if (agent.revoked) {
    return { state: "revoked" } as const;
  }
  if (agent.loggedOut) {
    return { state: "ended" } as const;
  }
  const until =
    agent.loggedInAt === undefined
      ? Date.parse(agent.issuedAt) + tokenMinutes * 60_000
      : Date.parse(agent.loggedInAt) + agent.sessionHours * 3_600_000;
  if (until <= now) {
    return { state: "ended" } as const;
  }
  return { state: agent.loggedInAt === undefined ? "waiting" : "active", until } as const;
};

export type AgentState = ReturnType<typeof agentState>["state"];

const pad = (n: number) => String(n).padStart(2, "0");

export const formatRemaining = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  const [h, m, s] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
};
