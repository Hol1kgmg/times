import { createFileRoute } from "@tanstack/react-router";
import { AiArticlesPage } from "#/pages/ai-articles";

const Page = () => {
  const analyst = Route.useRouteContext({
    select: (c) => c.viewer.aiSession?.role === "analyst",
  });
  return <AiArticlesPage analyst={analyst} />;
};

export const Route = createFileRoute("/_shell/ai/articles")({
  component: Page,
});
