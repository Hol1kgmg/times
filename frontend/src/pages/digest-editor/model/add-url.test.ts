import { notFound } from "@tanstack/react-router";
import { describe, expect, it, vi } from "vitest";
import type { Category } from "#/shared/api";
import { SESSION_EXPIRED } from "#/shared/auth";
import type { LinkResult } from "#/shared/lib/parse-link-preview";
import { fillLink, loadLink, suggestFor } from "./add-url";
import { addUntitled, emptyBoard, hasFetchingTitle, UNSORTED } from "./board";

const page = (title: string) => ({
  preview: { title, altTitle: null, description: null, image: null, siteName: null },
  missing: false,
});
const gone = { preview: null, missing: true };

const load = async (results: Record<string, LinkResult>) =>
  await loadLink(
    "https://example.test/a/?id=1",
    async (l) => await Promise.resolve(results[l] ?? gone),
    async () => await Promise.resolve(null),
  );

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

  it("drops the trailing slash of the path when the page opens without it", async () => {
    await expect(load({ "https://example.test/a?id=1": page("a") })).resolves.toMatchObject({
      source: { title: "a" },
      slashless: true,
    });
  });

  it("drops the trailing slash when the site refuses the fetch for another reason than 404", async () => {
    await expect(
      load({ "https://example.test/a?id=1": { preview: null, missing: false } }),
    ).resolves.toMatchObject({ source: { title: "" }, slashless: true });
  });

  it("keeps the trailing slash when the page is found only with it", async () => {
    const loaded = await load({ "https://example.test/a/?id=1": page("a") });

    expect(loaded.source.title).toBe("a");
    expect(loaded.slashless).toBeUndefined();
  });

  it("drops the trailing slash when the check itself fails", async () => {
    await expect(
      loadLink(
        "https://example.test/a/",
        async () => await Promise.reject(new Error("offline")),
        async () => await Promise.resolve(null),
      ),
    ).resolves.toStrictEqual({ source: { title: "", translation: null }, slashless: true });
  });

  it("keeps the trailing slash when the check fails after the page is not found without it", async () => {
    await expect(
      loadLink(
        "https://example.test/a/",
        async (l) =>
          await (l.endsWith("/") ? Promise.reject(new Error("offline")) : Promise.resolve(gone)),
        async () => await Promise.resolve(null),
      ),
    ).resolves.toStrictEqual({ source: { title: "", translation: null } });
  });

  it("treats the page as missing when it is not found with or without the slash", async () => {
    await expect(load({})).resolves.toStrictEqual({
      source: { title: "", translation: null },
      missing: true,
    });
  });
});

describe(fillLink, () => {
  it("drops the trailing slash and stops showing the fetch as in progress when the login expires", async () => {
    const url = "https://example.test/a/";
    let { board } = addUntitled(emptyBoard(), [{ id: "a", url }]);
    const expired = notFound({ data: { reason: SESSION_EXPIRED } });

    await expect(
      fillLink(
        "a",
        url,
        async () =>
          await loadLink(
            url,
            vi.fn<() => Promise<LinkResult>>().mockRejectedValue(expired),
            async () => await Promise.resolve(null),
          ),
        (f) => {
          board = f(board);
        },
      ),
    ).rejects.toBe(expired);
    expect(hasFetchingTitle(board)).toBe(false);
    expect(board[UNSORTED].map((l) => l.url)).toStrictEqual(["https://example.test/a"]);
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
