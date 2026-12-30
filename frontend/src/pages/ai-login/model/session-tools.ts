import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { z } from "zod";
import type { AiSession } from "#/shared/api";
import { newAiSession } from "#/shared/api/schemas";
import { aiPages } from "#/shared/lib/ai-navigate-tool";
import { defineTool, registerTool } from "#/shared/lib/webmcp";
import { getAiSession, loginAsAi, logoutAi } from "../api/ai-session";

const describeSession = ({ name, role, expiresAt }: AiSession) =>
  JSON.stringify({
    name,
    role,
    expiresAt,
    pages: aiPages[role].length === 0 ? "使えるページはまだない" : aiPages[role],
  });

// AI 自身のログイン状態を始めて終える操作なので、確定の操作でもツールにする (adr/frontend/0014)
export const useSessionTools = () => {
  const router = useRouter();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void registerTool(
      defineTool({
        name: "login_with_token",
        description:
          "管理者から受け取ったログイン用トークンで z_times.dev にログインする。トークンは 1 回だけ使える。成功すると登録の名前・ロール・期限と、使えるページ (pages) を返す。ページへは navigate で移る",
        input: newAiSession,
        execute: async ({ token }) => {
          const session = await loginAsAi({ data: { token } });
          if (session === undefined) {
            return { error: "ログインできませんでした。管理者にトークンの再発行を頼んでください" };
          }
          // navigate の行き先は root の viewer で決まるので、読み直さないと前のロールのまま残る
          await router.invalidate();
          return describeSession(session);
        },
      }),
      signal,
    );
    void registerTool(
      defineTool({
        name: "get_ai_session",
        description:
          "今の AI のログイン状態 (登録の名前・ロール・期限) と、使えるページ (pages) を返す",
        input: z.object({}),
        annotations: { readOnlyHint: true },
        execute: async () => {
          const session = await getAiSession();
          return session === undefined ? "ログインしていません" : describeSession(session);
        },
      }),
      signal,
    );
    void registerTool(
      defineTool({
        name: "logout",
        description: "AI のログイン状態を終える。もう一度ログインするには新しいトークンが要る",
        input: z.object({}),
        execute: async () => {
          await logoutAi();
          await router.invalidate();
          return "ログアウトしました";
        },
      }),
      signal,
    );
    return () => {
      controller.abort();
    };
  }, [router]);
};
