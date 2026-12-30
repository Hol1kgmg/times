import { createFileRoute } from "@tanstack/react-router";
import { AiArticlesPage } from "#/pages/ai-articles";

const Page = () => {
  const role = Route.useRouteContext({ select: (c) => c.viewer.aiSession?.role });
  return <AiArticlesPage role={role} />;
};

export const Route = createFileRoute("/_shell/ai/articles")({
  component: Page,
});
