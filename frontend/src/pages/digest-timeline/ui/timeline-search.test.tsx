import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { digest } from "#/shared/api";
import { TimelineSearch } from "./timeline-search";

const digests = [
  digest.parse({
    id: "0b2a2f3e-0000-4000-8000-000000000001",
    entryDate: "2026-10-01",
    status: "published",
    articles: [
      {
        id: "1b2a2f3e-0000-4000-8000-000000000001",
        category: "開発技術",
        hot: false,
        repost: false,
        hidden: false,
        listed: true,
        originalStatus: "published",
        title: "TypeScript 7 released",
        url: "https://example.com/ts",
        children: [],
      },
    ],
  }),
];

const open = () => {
  const onPick = vi.fn<() => void>();
  const onClose = vi.fn<() => void>();
  render(<TimelineSearch digests={digests} onClose={onClose} onPick={onPick} />);
  return { onPick, onClose, input: screen.getByRole("searchbox", { name: "タイトル" }) };
};

describe(TimelineSearch, () => {
  beforeAll(() => {
    // jsdom has no Web Animations API
    Element.prototype.getAnimations = () => [];
  });

  it("shows neither a count nor candidates when just opened or cleared", async () => {
    const user = userEvent.setup();
    const { input } = open();

    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    await user.type(input, "type");

    expect(screen.getByRole("status")).toHaveTextContent("1 件見つかりました");

    await user.clear(input);

    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("says nothing was found for a query that matches no title", async () => {
    const user = userEvent.setup();
    const { input } = open();
    await user.type(input, "rust");

    expect(screen.getByRole("status")).toHaveTextContent("見つかりませんでした");
  });

  it("closes from the close button", async () => {
    const user = userEvent.setup();
    const { onClose, onPick } = open();
    await user.click(screen.getByRole("button", { name: "閉じる" }));
    await waitFor(() => {
      expect(onClose).toHaveBeenCalledOnce();
    });

    expect(onPick).not.toHaveBeenCalled();
  });

  it("passes the picked candidate", async () => {
    const user = userEvent.setup();
    const { input, onPick } = open();
    await user.type(input, "TYPESCRIPT");
    await user.click(screen.getByRole("option", { name: /TypeScript 7 released/u }));

    expect(onPick).toHaveBeenCalledWith({
      entryDate: "2026-10-01",
      url: "https://example.com/ts",
      title: "TypeScript 7 released",
      category: "開発技術",
    });
  });
});
