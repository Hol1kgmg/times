import { beforeEach, describe, expect, it, vi } from "vitest";
import { runGetAiSession, runLoginAsAi, runLogoutAi } from "./ai-session.server";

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

const session = { name: "調査", role: "operator", expiresAt: "2026-12-20T01:00:00Z" };

const stubFetch = (response: Response) => {
  vi.stubGlobal("fetch", vi.fn<() => Promise<Response>>().mockResolvedValue(response));
};

const failure = (status: number, type: string) =>
  Response.json(
    { type, title: "t", status },
    { status, headers: { "content-type": "application/problem+json" } },
  );

describe(runLoginAsAi, () => {
  beforeEach(() => {
    cookies.clear();
  });

  it("keeps the session identifier in the cookie and out of the result", async () => {
    stubFetch(Response.json({ token: "session-secret", session }, { status: 201 }));

    await expect(runLoginAsAi("login")).resolves.toStrictEqual(session);
    expect(cookies.get("times_ai")).toBe("session-secret");
  });

  it("leaves the current login alone when the token is refused", async () => {
    cookies.set("times_ai", "current");
    stubFetch(failure(401, "/problems/unauthorized"));

    await expect(runLoginAsAi("used")).resolves.toBeUndefined();
    expect(cookies.get("times_ai")).toBe("current");
  });

  it("does not blame the token when the backend itself is misconfigured", async () => {
    stubFetch(failure(401, "/problems/invalid-backend-token"));

    await expect(runLoginAsAi("login")).rejects.toThrow("backend 401");
  });
});

describe(runGetAiSession, () => {
  beforeEach(() => {
    cookies.clear();
  });

  it("forgets a session that was revoked or expired", async () => {
    cookies.set("times_ai", "stale");
    stubFetch(failure(401, "/problems/unauthorized"));

    await expect(runGetAiSession()).resolves.toBeUndefined();
    expect(cookies.has("times_ai")).toBeFalsy();
  });
});

describe(runLogoutAi, () => {
  beforeEach(() => {
    cookies.clear();
  });

  it("succeeds when the session is already gone", async () => {
    cookies.set("times_ai", "stale");
    stubFetch(failure(401, "/problems/unauthorized"));
    await runLogoutAi();

    expect(cookies.has("times_ai")).toBeFalsy();
  });

  it("keeps the cookie when the backend could not end the session", async () => {
    cookies.set("times_ai", "alive");
    stubFetch(failure(500, "about:blank"));

    await expect(runLogoutAi()).rejects.toThrow("backend 500");
    expect(cookies.get("times_ai")).toBe("alive");
  });
});
