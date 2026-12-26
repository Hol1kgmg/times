import { Result } from "@praha/byethrow";
import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import type { AiSession } from "#/shared/api";
import { SessionExpiredError, backendFetch, unwrapBackend } from "#/shared/api/index.server";
import { aiSession } from "#/shared/api/schemas";
import type { AiToken } from "./ai-token";
import { aiToken } from "./ai-token";

const AI_COOKIE = "times_ai";
const attrs = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

export const readAiToken = () => aiToken.safeParse(getCookie(AI_COOKIE)).data;
export const writeAiToken = (token: AiToken, expiresAt: string) => {
  setCookie(AI_COOKIE, token, { ...attrs, expires: new Date(expiresAt) });
};
export const clearAiToken = () => {
  deleteCookie(AI_COOKIE, attrs);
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
