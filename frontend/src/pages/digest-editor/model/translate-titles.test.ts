import { describe, expect, it, vi } from "vitest";
import { translateTitles } from "./translate-titles";

const failOnAlternative = async (t: string) => {
  if (t === "alt") {
    throw new Error("translation failed");
  }
  return await Promise.resolve("訳");
};

describe(translateTitles, () => {
  it("keeps the title's translation and leaves the alternative untranslated when only its translation fails", async () => {
    await expect(translateTitles("title", "alt", failOnAlternative)).resolves.toStrictEqual({
      source: { title: "title", translation: "訳" },
      alternate: { title: "alt", translation: null },
    });
  });

  it("translates only once when there is no alternative", async () => {
    const translate = vi.fn<(t: string) => Promise<string | null>>(
      async () => await Promise.resolve("訳"),
    );
    await translateTitles("title", null, translate);

    expect(translate).toHaveBeenCalledOnce();
  });
});
