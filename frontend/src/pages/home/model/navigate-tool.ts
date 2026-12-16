import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { useEffect } from "react";
import { z } from "zod";
import type { ChannelPath } from "#/shared/config/channels";
import { channelsFor } from "#/shared/config/channels";
import { defineTool, registerTool } from "#/shared/lib/webmcp";

const descriptions: Record<ChannelPath, string> = {
  "/timeline": "過去の Digest を読む",
  "/ask": "記事を AI と探す",
  "/admin/digests/new": "Digest を登録する",
  "/admin/digests": "Digest を編集する",
  "/admin/articles/search": "過去の記事をタイトルと URL から探す",
};

export const describeDestinations = (paths: readonly ChannelPath[]) =>
  paths.map((to) => `${to}: ${descriptions[to]}`).join("\n");

// adr/frontend/0014
export const useNavigateTool = () => {
  const { viewer } = useRouteContext({ from: "__root__" });
  const navigate = useNavigate();
  useEffect(() => {
    const channels = channelsFor(viewer);
    const [first, ...rest] = channels;
    const controller = new AbortController();
    if (first !== undefined) {
      void registerTool(
        defineTool({
          name: "navigate",
          description: "z_times.dev の中のページへ移る",
          // 選択肢の説明はツールではなく引数に書く (developer.chrome.com/docs/modern-web-guidance/guides/webmcp/webmcp)
          input: z.object({
            to: z
              .enum([first.to, ...rest.map((c) => c.to)])
              .describe(describeDestinations(channels.map((c) => c.to))),
          }),
          execute: async ({ to }) => {
            const channel = channels.find((c) => c.to === to);
            await navigate({ to, resetScroll: channel?.resetScroll });
            return `${to} に移りました`;
          },
        }),
        controller.signal,
      );
    }
    return () => {
      controller.abort();
    };
  }, [viewer, navigate]);
};
