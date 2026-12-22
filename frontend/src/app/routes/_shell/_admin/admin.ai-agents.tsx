import { createFileRoute } from "@tanstack/react-router";
import { AiAgentsPage, listAiAgents } from "#/pages/ai-agents";

export const Route = createFileRoute("/_shell/_admin/admin/ai-agents")({
  loader: async () => await listAiAgents(),
  component: AiAgentsPage,
});
