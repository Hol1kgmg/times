import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAiMuted, writeAiMute } from "./ai-mute.server";

const cookies = vi.hoisted(() => new Map<string, string>());

vi.mock(import("@tanstack/react-start/server"), () => ({
  getCookie: (name: string) => cookies.get(name),
  setCookie: (name: string, value: string) => {
    cookies.set(name, value);
  },
  deleteCookie: (name: string) => {
    cookies.delete(name);
  },
}));

const NOW = new Date("2026-12-20T00:00:00Z");

describe(isAiMuted, () => {
  beforeEach(() => {
    cookies.clear();
    vi.useFakeTimers({ now: NOW });
    vi.stubEnv("AI_MUTE_KEY", "key");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("stops counting a browser whose AI session was just verified", async () => {
    await writeAiMute("2026-12-20T08:00:00Z");

    await expect(isAiMuted()).resolves.toBeTruthy();
  });

  it("counts again within 10 minutes even when the session lasts longer, so a stopped session is not muted for hours", async () => {
    await writeAiMute("2026-12-20T08:00:00Z");
    vi.setSystemTime(NOW.getTime() + 600_000);

    await expect(isAiMuted()).resolves.toBeFalsy();
  });

  it("does not let a forged mark stop counting", async () => {
    await writeAiMute("2026-12-20T08:00:00Z");
    const [, sig] = cookies.get("times_ai_mute")?.split(".") ?? [];
    cookies.set("times_ai_mute", `${Math.floor(NOW.getTime() / 1000) + 86_400}.${sig}`);

    await expect(isAiMuted()).resolves.toBeFalsy();
  });
});
