import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { z } from "zod";

const MUTE_COOKIE = "times_ai_mute";
// 停止されたセッションを数え直すまでの遅れの上限 (specs/033 research R2)
const MAX_SECONDS = 600;
const attrs = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;
const mark = /^(?<until>\d{1,12})\.(?<sig>[A-Za-z0-9+/]{43}=)$/u;

const secret = () => z.string().min(1).safeParse(process.env.AI_MUTE_KEY).data;

const hmacKey = async (key: string) =>
  await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );

const nowSeconds = () => Math.floor(Date.now() / 1000);

export const writeAiMute = async (expiresAt: string) => {
  const key = secret();
  if (key === undefined) {
    return;
  }
  const until = Math.min(nowSeconds() + MAX_SECONDS, Math.floor(Date.parse(expiresAt) / 1000));
  const sig = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(key),
    new TextEncoder().encode(String(until)),
  );
  const encoded = btoa(String.fromCodePoint(...new Uint8Array(sig)));
  setCookie(MUTE_COOKIE, `${until}.${encoded}`, { ...attrs, expires: new Date(until * 1000) });
};

export const clearAiMute = () => {
  deleteCookie(MUTE_COOKIE, attrs);
};

// backend に照合しに行かないので、偽の Cookie を大量に送られても backend の負荷にならない
export const isAiMuted = async (): Promise<boolean> => {
  const key = secret();
  const groups = mark.exec(getCookie(MUTE_COOKIE) ?? "")?.groups;
  if (key === undefined || groups?.until === undefined || groups.sig === undefined) {
    return false;
  }
  if (Number(groups.until) <= nowSeconds()) {
    return false;
  }
  const sig = Uint8Array.from(atob(groups.sig), (c) => c.codePointAt(0) ?? 0);
  return await crypto.subtle.verify(
    "HMAC",
    await hmacKey(key),
    sig,
    new TextEncoder().encode(groups.until),
  );
};
