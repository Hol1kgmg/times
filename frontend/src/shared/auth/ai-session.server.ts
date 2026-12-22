import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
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
