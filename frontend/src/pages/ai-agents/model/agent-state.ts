import type { AiAgent } from "#/shared/api";

export const agentState = ({ revoked, loggedInAt }: Pick<AiAgent, "revoked" | "loggedInAt">) => {
  if (revoked) {
    return "revoked";
  }
  return loggedInAt === undefined ? "unused" : "used";
};

export type AgentState = ReturnType<typeof agentState>;
