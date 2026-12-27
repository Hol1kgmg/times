import { beforeEach, describe, expect, it, vi } from "vitest";
import { runGetAiSession } from "./ai-session.server";

const cookies = vi.hoisted(() => new Map<string, string>());

vi.mock(import("@tanstack/react-start/server"), () => ({
  getCookie: (name: string) => cookies.get(name),
  getRequest: () => new Request("https://t.invalid"),
  setCookie: (name: string, value: string) => {
    cookies.set(name, value);
  },
  deleteCookie: (name: string) => {
    cookies.delete(name);
  },
}));

describe(runGetAiSession, () => {
  beforeEach(() => {
    cookies.clear();
  });

  it("forgets a session that was revoked or expired", async () => {
    cookies.set("times_ai", "x".repeat(43));
    vi.stubGlobal(
      "fetch",
      vi
        .fn<() => Promise<Response>>()
        .mockResolvedValue(
          Response.json(
            { type: "/problems/unauthorized", title: "t", status: 401 },
            { status: 401, headers: { "content-type": "application/problem+json" } },
          ),
        ),
    );

    await expect(runGetAiSession()).resolves.toBeUndefined();
    expect(cookies.has("times_ai")).toBeFalsy();
  });

  it("does not ask the backend about a cookie that is not an issued token", async () => {
    cookies.set("times_ai", "forged");
    const fetch = vi.fn<() => Promise<Response>>();
    vi.stubGlobal("fetch", fetch);

    await expect(runGetAiSession()).resolves.toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });
});
