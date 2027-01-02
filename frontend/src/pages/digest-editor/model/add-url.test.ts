import { describe, expect, it, vi } from "vitest";
import type { Category } from "#/shared/api";
import { fillLink, loadLink, suggestFor } from "./add-url";
import { addUntitled, emptyBoard, hasFetchingTitle } from "./board";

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

describe(fillLink, () => {
  it("stops showing the fetch as in progress even when the login expires", async () => {
    const url = "https://example.test/a";
    let { board } = addUntitled(emptyBoard(), [{ id: "a", url }]);
    const expired = new Error("expired");

    await expect(
      fillLink(
        "a",
        url,
        async () => await Promise.reject(expired),
        (f) => {
          board = f(board);
        },
      ),
    ).rejects.toBe(expired);
    expect(hasFetchingTitle(board)).toBe(false);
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
