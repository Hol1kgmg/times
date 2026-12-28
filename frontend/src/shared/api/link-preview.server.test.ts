import { describe, expect, it, vi } from "vitest";
import { loadLinkPreviewCached } from "./link-preview.server";

const htmlResponse = (...chunks: string[]) => {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });
};

describe(loadLinkPreviewCached, () => {
  it("reads og tags streamed into the body after </head>", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          htmlResponse(
            "<html><head><title>shell</title></head><body>",
            '<meta property="og:title" content="streamed"/></body></html>',
          ),
        ),
    );

    await expect(loadLinkPreviewCached("https://example.test/a")).resolves.toMatchObject({
      preview: { title: "streamed" },
    });
  });

  it("gives no preview when the site cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed")));

    await expect(loadLinkPreviewCached("https://example.test/b")).resolves.toStrictEqual({
      preview: null,
      missing: false,
    });
  });

  it("tells a page that does not exist apart from one that could not be read", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(new Response("", { status: 404 })),
    );

    await expect(loadLinkPreviewCached("https://example.test/gone")).resolves.toStrictEqual({
      preview: null,
      missing: true,
    });
  });

  it("does not call a page missing when the site only refuses bots", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(new Response("", { status: 403 })),
    );

    await expect(loadLinkPreviewCached("https://example.test/refused")).resolves.toStrictEqual({
      preview: null,
      missing: false,
    });
  });

  it("asks YouTube about an embed URL by its watch page, which oEmbed does not call missing", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ title: "video" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      loadLinkPreviewCached("https://www.youtube.com/embed/dQw4w9WgXcQ"),
    ).resolves.toMatchObject({ preview: { title: "video" }, missing: false });
    expect(fetchMock.mock.calls[0]?.[0]).toContain(
      encodeURIComponent("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    );
  });

  it("keeps the thumbnail of a YouTube video that is not found", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(new Response("", { status: 404 })),
    );

    await expect(
      loadLinkPreviewCached("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    ).resolves.toMatchObject({
      preview: { image: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg" },
      missing: true,
    });
  });

  it("does not hide unexpected errors as a missing preview", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new RangeError("bug")));

    await expect(loadLinkPreviewCached("https://example.test/c")).rejects.toThrow("bug");
  });
});
