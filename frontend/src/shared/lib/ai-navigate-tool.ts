import { useRouteContext, useRouter } from "@tanstack/react-router";
import type { AnyRouter, RegisteredRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { z } from "zod";
import type { AiRole } from "#/shared/api";
import type { Viewer } from "#/shared/auth";
import { defineTool, registerTool } from "./webmcp";

type RoutePath = RegisteredRouter["routeTree"]["types"]["fileRouteTypes"]["to"];

interface AiPage {
  path: Extract<RoutePath, `/ai/${string}`>;
  use: string;
}

// 案内だけで、認可は backend が行う (adr/frontend/0014)
export const aiPages: Record<AiRole, readonly AiPage[]> = {
  operator: [],
  collector: [],
  analyst: [{ path: "/ai/articles", use: "登録した記事を読む" }],
  editor: [
    { path: "/ai/articles", use: "見直す記事と変更候補を読む" },
    { path: "/ai/category-proposals", use: "変更候補を保存する" },
  ],
};

const loginPage: AiPage = {
  path: "/ai/login",
  use: "ログイン・ログアウトと、ログイン状態の確認",
};

export const aiDestinations = (role?: AiRole): [AiPage, ...AiPage[]] => [
  loginPage,
  ...(role === undefined ? [] : aiPages[role]),
];

export const describeAiPages = (pages: readonly AiPage[]) =>
  pages.map(({ path, use }) => `${path}: ${use}`).join("\n");

// await の後の execute は描画時の role を閉じ込めているので、最新は router から読む
export const currentViewer = (router: AnyRouter) => {
  // root の beforeLoad が失敗すると、型に反して context に viewer が入らない
  const context: { viewer?: Viewer } | undefined = router.state.matches.find(
    (m) => m.routeId === "__root__",
  )?.context;
  return context?.viewer;
};

export const useAiNavigateTool = () => {
  const role = useRouteContext({
    from: "__root__",
    select: (c) => c.viewer.aiSession?.role,
  });
  const router = useRouter();
  useEffect(() => {
    const [first, ...rest] = aiDestinations(role);
    const controller = new AbortController();
    void registerTool(
      defineTool({
        name: "navigate",
        description:
          "今のログイン状態で使えるページへ移る。移った先でできることは、そのページのツールの説明で分かる",
        input: z.object({
          to: z
            .enum([first.path, ...rest.map((p) => p.path)])
            .describe(describeAiPages([first, ...rest])),
        }),
        execute: async ({ to }) => {
          await router.navigate({ to });
          const viewer = currentViewer(router);
          if (
            viewer === undefined ||
            !aiDestinations(viewer.aiSession?.role).some((p) => p.path === to)
          ) {
            return {
              error: `${to} に移りましたが、ログイン状態を確かめられないので使えません。navigate で ${loginPage.path} に移り、get_ai_session で確かめてください。ツールがなければ ${loginPage.path} を開き直してください`,
            };
          }
          return `${to} に移りました`;
        },
      }),
      controller.signal,
    );
    return () => {
      controller.abort();
    };
  }, [role, router]);
};
