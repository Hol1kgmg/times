import { isNotFound } from "@tanstack/react-router";
import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { SESSION_EXPIRED } from "./errors";
import type { AdminUser, AdminViewer } from "./session.server";
import {
  clearAdminToken,
  readAdminToken,
  requireAdminToken,
  requireVerifiedAdmin,
} from "./session.server";

const req = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  current: new Request("https://t.invalid"),
}));

// 本物と同じく、deleteCookie は応答に書くだけでリクエストの Cookie は変えない
vi.mock(import("@tanstack/react-start/server"), () => ({
  getCookie: (name: string) => req.cookies.get(name),
  getRequest: () => req.current,
  setCookie: vi.fn<() => void>(),
  deleteCookie: vi.fn<() => void>(),
}));

describe(requireAdminToken, () => {
  beforeEach(() => {
    req.cookies.clear();
    req.current = new Request("https://t.invalid");
  });

  it("treats a request without the session cookie as an expired login", () => {
    let err: unknown;
    try {
      requireAdminToken();
    } catch (error) {
      err = error;
    }

    expect(isNotFound(err)).toBeTruthy();
    expect(isNotFound(err) && err.data).toStrictEqual({ reason: SESSION_EXPIRED });
  });

  it("returns the token from the cookie", () => {
    req.cookies.set("times_admin", "tok");

    expect(requireAdminToken()).toBe("tok");
  });

  it("does not read the session cookie again in the request that cleared it", () => {
    req.cookies.set("times_admin", "tok");
    clearAdminToken();

    expect(readAdminToken()).toBeUndefined();
  });
});

describe(requireVerifiedAdmin, () => {
  it("treats a cookie that the backend does not know as an expired login", async () => {
    req.current = new Request("https://t.invalid");
    req.cookies.set("times_admin", "forged");
    const unauthorized = Response.json(
      { type: "/problems/unauthorized", title: "Unauthorized", status: 401 },
      { status: 401, headers: { "content-type": "application/problem+json" } },
    );
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(unauthorized));

    await expect(requireVerifiedAdmin()).rejects.toMatchObject({
      data: { reason: SESSION_EXPIRED },
    });

    vi.unstubAllGlobals();
  });
});

describe("admin viewer", () => {
  it("cannot be built without the session check", () => {
    expectTypeOf<{ user: AdminUser; loginPath?: string }>().not.toExtend<AdminViewer>();
  });
});
