import { getRouteApi } from "@tanstack/react-router";
import { createAiAgent, reissueAiAgentToken, revokeAiAgent } from "../api/ai-agents";
import { AiAgentsView } from "./ai-agents-view";

const route = getRouteApi("/_shell/_admin/admin/ai-agents");

export const AiAgentsPage = () => (
  <AiAgentsView
    agents={route.useLoaderData()}
    onCreate={async (data) => await createAiAgent({ data })}
    onReissue={async (id, sessionHours) => {
      const { token } = await reissueAiAgentToken({ data: { id, sessionHours } });
      return token;
    }}
    onRevoke={async (id) => {
      await revokeAiAgent({ data: { id } });
    }}
  />
);
