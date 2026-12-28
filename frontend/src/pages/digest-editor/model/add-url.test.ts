import { describe, expect, it, vi } from "vitest";
import type { Category } from "#/shared/api";
import { loadLink, suggestFor } from "./add-url";

describe(loadLink, () => {
  it("leaves a missing page untitled without translating", async () => {
    const translate = vi.fn<(t: string) => Promise<string | null>>();

    await expect(
      loadLink(
        "https://example.test/gone",
        async () => await Promise.resolve({ preview: null, missing: true }),
        translate,
      ),
    ).resolves.toStrictEqual({ source: { title: "", translation: null }, missing: true });
    expect(translate).not.toHaveBeenCalled();
  });
});

describe(suggestFor, () => {
  it("does not ask AI for a category of a missing page", async () => {
    const suggest = vi.fn<(a: { url: string; title: string }) => Promise<Category | null>>();

    await expect(
      suggestFor(
        "https://example.test/gone",
        { source: { title: "", translation: null }, missing: true },
        suggest,
      ),
    ).resolves.toBe("missing");
    expect(suggest).not.toHaveBeenCalled();
  });
});
