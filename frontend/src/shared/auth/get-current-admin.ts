import { createServerFn } from "@tanstack/react-start";
import type { AiSession } from "#/shared/api";
import { runGetAiSession } from "./ai-session.server";
import { readAuthConfig } from "./config.server";
import type { AdminViewer } from "./session.server";
import { currentAdminViewer } from "./session.server";

export type { AdminUser, AdminViewer } from "./session.server";
// 権限は kind ではなく照合済みの値の有無で表す (adr/frontend/0013)。トークンはクライアントに渡さないので持たせない
export interface Viewer {
  admin?: AdminViewer;
  aiSession?: AiSession;
}

export const getCurrentAdmin = createServerFn({ method: "GET" }).handler(
  async (): Promise<Viewer> => {
    const [admin, aiSession] = await Promise.all([
      // 秘匿パスは照合が通った AdminViewer にだけ載る。未ログインに渡すと FR-014 に反する
      currentAdminViewer(readAuthConfig(process.env)?.loginPath),
      // 計測の停止と AI の行き先の案内に使うだけの照合なので、失敗で全画面を落とさない。印が有効な間の記録は受付が断る
      runGetAiSession().catch(() => null),
    ]);
    return { admin, aiSession: aiSession ?? undefined };
  },
);
