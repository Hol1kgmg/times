import { Result } from "@praha/byethrow";
import { z } from "zod";
import type { AiSession, ApiResponse } from "#/shared/api";
import { aiSession } from "#/shared/api/schemas";
import { SessionExpiredError, backendFetch, unwrapBackend } from "#/shared/api/index.server";
import { aiToken } from "#/shared/auth/ai-token";
import { clearAiToken, readAiToken, writeAiToken } from "#/shared/auth/index.server";

// openapi.yaml と乖離したら typecheck で落ちる
const createdAiSession = z.object({ token: aiToken, session: aiSession }) satisfies z.ZodType<
  ApiResponse<"createAiSession", 201>
>;

// トークンが使えなければ undefined。セッションの識別子は Cookie にだけ入れ、返さない
export const runLoginAsAi = async (token: string): Promise<AiSession | undefined> => {
  const result = await backendFetch("/auth/ai-sessions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (
    Result.isFailure(result) &&
    !(result.error instanceof SessionExpiredError) &&
    result.error.problem?.type === "/problems/unauthorized"
  ) {
    return undefined;
  }
  const created = createdAiSession.parse(await unwrapBackend(result).json());
  writeAiToken(created.token, created.session.expiresAt);
  return created.session;
};

export const runGetAiSession = async (): Promise<AiSession | undefined> => {
  const token = readAiToken();
  if (token === undefined) {
    return undefined;
  }
  const result = await backendFetch("/auth/ai-sessions/current", {}, { token });
  if (Result.isFailure(result) && result.error instanceof SessionExpiredError) {
    clearAiToken();
    return undefined;
  }
  return aiSession.parse(await unwrapBackend(result).json());
};

// 消せなかったら Cookie を残して例外にする。消したつもりのセッションが期限まで生き続けるため
export const runLogoutAi = async () => {
  const token = readAiToken();
  if (token === undefined) {
    return;
  }
  const result = await backendFetch("/auth/ai-sessions/current", { method: "DELETE" }, { token });
  if (Result.isFailure(result) && !(result.error instanceof SessionExpiredError)) {
    throw result.error;
  }
  clearAiToken();
};
