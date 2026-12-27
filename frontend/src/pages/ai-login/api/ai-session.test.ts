import { beforeEach, describe, expect, it, vi } from "vitest";
import { runLoginAsAi, runLogoutAi } from "./ai-session.server";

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

const token = (c: string) => c.repeat(43);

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
    stubFetch(Response.json({ token: token("s"), session }, { status: 201 }));

    await expect(runLoginAsAi("login")).resolves.toStrictEqual(session);
    expect(cookies.get("times_ai")).toBe(token("s"));
  });

  it("leaves the current login alone when the token is refused", async () => {
    cookies.set("times_ai", token("c"));
    stubFetch(failure(401, "/problems/unauthorized"));

    await expect(runLoginAsAi("used")).resolves.toBeUndefined();
    expect(cookies.get("times_ai")).toBe(token("c"));
  });

  it("does not blame the token when the backend itself is misconfigured", async () => {
    stubFetch(failure(401, "/problems/invalid-backend-token"));

    await expect(runLoginAsAi("login")).rejects.toThrow("backend 401");
  });
});

describe(runLogoutAi, () => {
  beforeEach(() => {
    cookies.clear();
  });

  it("succeeds when the session is already gone", async () => {
    cookies.set("times_ai", token("x"));
    stubFetch(failure(401, "/problems/unauthorized"));
    await runLogoutAi();

    expect(cookies.has("times_ai")).toBeFalsy();
  });

  it("keeps the cookie when the backend could not end the session", async () => {
    cookies.set("times_ai", token("a"));
    stubFetch(failure(500, "about:blank"));

    await expect(runLogoutAi()).rejects.toThrow("backend 500");
    expect(cookies.get("times_ai")).toBe(token("a"));
  });
});
