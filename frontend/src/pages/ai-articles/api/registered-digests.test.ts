import { beforeEach, describe, expect, it, vi } from "vitest";
import { runListRegisteredDigests } from "./registered-digests.server";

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

const token = "a".repeat(43);
const range = { after: "2026-01-01", before: "2026-01-10" };

const stubFetch = (response: Response) => {
  vi.stubGlobal("fetch", vi.fn<() => Promise<Response>>().mockResolvedValue(response));
};

const failure = (status: number, type: string) =>
  Response.json(
    { type, title: "t", status },
    { status, headers: { "content-type": "application/problem+json" } },
  );

describe(runListRegisteredDigests, () => {
  beforeEach(() => {
    cookies.clear();
    cookies.set("times_ai", token);
  });

  it("asks to log in again without ending another role's session when refused", async () => {
    stubFetch(failure(401, "/problems/unauthorized"));

    await expect(runListRegisteredDigests(range)).resolves.toBeUndefined();
    expect(cookies.get("times_ai")).toBe(token);
  });

  it("fails loudly when the backend breaks", async () => {
    stubFetch(failure(500, "about:blank"));

    await expect(runListRegisteredDigests(range)).rejects.toThrow("backend 500");
  });
});
