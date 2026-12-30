import { createFileRoute } from "@tanstack/react-router";
import { AiCategoryProposalsPage } from "#/pages/ai-category-proposals";

const Page = () => {
  const editor = Route.useRouteContext({
    select: (c) => c.viewer.aiSession?.role === "editor",
  });
  return <AiCategoryProposalsPage editor={editor} />;
};

export const Route = createFileRoute("/_shell/ai/category-proposals")({
  component: Page,
});
