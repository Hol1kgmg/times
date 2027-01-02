import { describe, expect, it } from "vitest";
import {
  addDraft,
  addRepost,
  applyAction,
  blockers,
  cancelMove,
  draftCount,
  canLink,
  canMakeChild,
  canUnlist,
  changedUrl,
  convertToReposts,
  describeBoard,
  draftTitle,
  editLink,
  emptyBoard,
  fromDigest,
  fromIds,
  linkBlock,
  linkToParent,
  listedHome,
  makeChild,
  moveToBoxEnd,
  parentAfterListing,
  pinReposts,
  rejectUpdate,
  remove,
  repostAddBlock,
  repostBlock,
  restoreHidden,
  revert,
  hasFetchingTitle,
  hasUnsettledSlash,
  setListed,
  settleLink,
  swapTitle,
  settleCategory,
  stripTracking,
  successorOf,
  toggleHot,
  toIds,
  toNewDigest,
  toPreview,
  unhide,
  unlinkParent,
  unmakeChild,
  UNSORTED,
  updateDraft,
} from "./board";
import { category, digest, repostCandidate } from "#/shared/api";
import type { Board, Draft, Link } from "./board";

const link = (id: string, title = `title ${id}`): Link => ({
  id,
  url: `https://example.com/${id}`,
  title,
  initialUrl: `https://example.com/${id}`,
  source: { title, translation: null },
  translated: false,
  hot: false,
});
const loaded = (title: string, translation: string | null = null) => ({
  source: { title, translation },
});
const draft = (id: string, extra: Partial<Draft> = {}): Draft => ({
  ...link(id),
  suggested: false,
  children: [],
  ...extra,
});
const board = (boxes: Partial<Board>): Board => ({ ...emptyBoard(), ...boxes });
const ok = (b: Board | string): Board => {
  if (typeof b === "string") {
    throw new TypeError(`rejected: ${b}`);
  }
  return b;
};
const added = ok(addDraft(emptyBoard(), "https://example.com/a", "a"));

describe("集める", () => {
  it("drops tracking parameters from an added URL", () => {
    expect(stripTracking("https://example.com/a?utm_source=x&fbclid=y#h")).toBe(
      "https://example.com/a#h",
    );
  });

  it("drops the share parameter that note adds", () => {
    expect(stripTracking("https://note.com/a/n/n1?sub_rt=share_b")).toBe("https://note.com/a/n/n1");
  });

  it("drops short share parameters only on the sites that use them for sharing", () => {
    expect(stripTracking("https://findy-code.io/a?fr=b")).toBe("https://findy-code.io/a");
    expect(stripTracking("https://example.com/a?s=20&fr=b")).toBe(
      "https://example.com/a?s=20&fr=b",
    );
  });

  it("drops share parameters on the www and mobile hosts of those sites too", () => {
    expect(stripTracking("https://www.findy-code.io/a?fr=b")).toBe("https://www.findy-code.io/a");
  });

  it("turns every form of an X URL into the same x.com URL without a query", () => {
    expect(stripTracking("https://x.com/a/status/1?Dk=b&s=20")).toBe("https://x.com/a/status/1");
    expect(stripTracking("https://mobile.twitter.com/a/status/1")).toBe("https://x.com/a/status/1");
  });

  it("turns every form of a YouTube video URL into the same watch URL", () => {
    const watch = "https://www.youtube.com/watch?v=oPTcGkteadc";

    expect(stripTracking("https://youtu.be/oPTcGkteadc?si=wV2KRO--xcydJVVt")).toBe(watch);
    expect(stripTracking("https://www.youtube.com/watch?v=oPTcGkteadc&t=1s#a")).toBe(watch);
  });

  it("leaves a YouTube URL without a video id as entered", () => {
    expect(stripTracking("https://www.youtube.com/playlist?list=PL1&index=2")).toBe(
      "https://www.youtube.com/playlist?list=PL1&index=2",
    );
  });

  it("keeps query parameters that point to the article", () => {
    expect(stripTracking("https://example.com/watch?v=abc&si=xyz")).toBe(
      "https://example.com/watch?v=abc",
    );
  });

  it("leaves a URL without tracking parameters exactly as entered", () => {
    expect(stripTracking("https://example.com/p?123&q=a%20b")).toBe(
      "https://example.com/p?123&q=a%20b",
    );
  });

  it("rejects a URL that only differs by the trailing slash of the path", () => {
    const b = ok(addDraft(emptyBoard(), "https://example.com/a?q=/b", "a"));

    expect(addDraft(b, "https://example.com/a/?q=/b", "x")).toBe("duplicate");
    expect(addDraft(b, "https://example.com/a?q=/b/", "x")).not.toBe("duplicate");
  });

  it("holds saving until the trailing slash is settled, then uses the URL without it", () => {
    const url = "https://example.com/a/#h";
    const b = ok(addDraft(emptyBoard(), url, "a"));
    const settled = settleLink(b, "a", url, { ...loaded("a"), slashless: true });

    expect(hasUnsettledSlash(b)).toBe(true);
    expect(hasUnsettledSlash(settled)).toBe(false);
    expect(settled[UNSORTED][0]).toMatchObject({
      url: "https://example.com/a#h",
      initialUrl: "https://example.com/a#h",
    });
  });

  it("rejects a URL already used by an article or a related article", () => {
    const b = board({ その他: [draft("a", { children: [link("b")] })] });

    expect(addDraft(b, "https://example.com/a", "x")).toBe("duplicate");
    expect(addDraft(b, "https://example.com/b", "x")).toBe("duplicate");
  });

  it("rejects the 101st article", () => {
    const b = board({ その他: Array.from({ length: 100 }, (_, i) => draft(String(i))) });

    expect(addDraft(b, "https://example.com/new", "x")).toBe("limit");
  });
});

describe("振り分ける", () => {
  it("keeps the hot flag and related articles when an article moves across boxes", () => {
    const a = draft("a", { hot: true, children: [link("c")] });
    const b = board({ [UNSORTED]: [a], その他: [draft("b")] });
    const next = fromIds(b, { ...toIds(b), [UNSORTED]: [], その他: ["b", "a"] });

    expect(next.その他[1]).toBe(a);
  });

  it("puts an article at the end of a box when dropped on the box itself", () => {
    const b = board({ [UNSORTED]: [draft("a")], その他: [draft("b"), draft("c")] });

    expect(moveToBoxEnd(b, "a", "その他").その他.map((d) => d.id)).toStrictEqual(["b", "c", "a"]);
  });
});

describe("ドラッグの取り消し", () => {
  it("puts the dragged article back but keeps what arrived during the drag", () => {
    const before = board({
      [UNSORTED]: [draft("new", { title: "", source: { title: "", translation: null } })],
      開発技術: [draft("a", { suggested: true }), draft("b")],
    });
    const dragged = moveToBoxEnd(before, "a", "AI");
    const arrived = settleCategory(
      settleLink(dragged, "new", "https://example.com/new", loaded("届いた")),
      "new",
      "その他",
    );
    const canceled = cancelMove(arrived, before, "a");

    expect(toIds(canceled)).toMatchObject({
      [UNSORTED]: [],
      開発技術: ["a", "b"],
      AI: [],
      その他: ["new"],
    });
    expect(canceled.開発技術[0]?.suggested).toBe(true);
    expect(canceled.その他[0]?.title).toBe("届いた");
  });

  it("keeps the dragged article where the AI sorted it during the drag", () => {
    const before = board({ [UNSORTED]: [draft("a"), draft("b")] });
    const settled = settleCategory(before, "a", "AI");

    expect(cancelMove(settled, before, "a")).toBe(settled);
  });
});

describe("手直し", () => {
  it("restores the fetched title and URL but keeps the hot flag, related articles and position", () => {
    const b = board({ その他: [draft("x"), draft("a", { hot: true, children: [link("c")] })] });
    const edited = ok(editLink(b, "a", { url: "https://example.com/z", title: "直した" }));
    const [, reverted] = revert(edited, "a").その他;

    expect(reverted).toMatchObject({ url: "https://example.com/a", title: "title a", hot: true });
    expect(reverted?.children).toHaveLength(1);
  });

  it("checks the link again after reverting only when the URL goes back", () => {
    const b = board({ その他: [draft("a")] });
    const moved = ok(editLink(b, "a", { url: "https://example.com/z", title: "title a" }));
    const retitled = ok(editLink(b, "a", { url: "https://example.com/a", title: "直した" }));

    expect(changedUrl(moved, revert(moved, "a"), "a")).toBe("https://example.com/a");
    expect(changedUrl(retitled, revert(retitled, "a"), "a")).toBeUndefined();
  });

  it("replaces the not-found mark with checking until the result for the new URL arrives", () => {
    const b = board({ その他: [draft("a", { missing: true })] });
    const url = "https://example.com/watch?v=2";
    const edited = ok(editLink(b, "a", { url, title: "title a" }));
    const late = settleLink(edited, "a", "https://example.com/a", { ...loaded(""), missing: true });

    expect(changedUrl(b, edited, "a")).toBe(url);
    expect(late.その他[0]).toMatchObject({ missing: undefined, checking: true });
    expect(settleLink(late, "a", url, { ...loaded(""), missing: true }).その他[0]).toMatchObject({
      missing: true,
      checking: undefined,
    });
  });

  it("keeps the not-found mark without checking again when only the fragment changes", () => {
    const b = board({ その他: [draft("a", { missing: true })] });
    const edited = ok(editLink(b, "a", { url: "https://example.com/a#x", title: "title a" }));

    expect(changedUrl(b, edited, "a")).toBeUndefined();
    expect(edited.その他[0]).toMatchObject({ url: "https://example.com/a#x", missing: true });
    expect(edited.その他[0]?.checking).toBeUndefined();
  });

  it("keeps a translated article from being translated again even after a manual edit", () => {
    const b = board({ その他: [draft("a")] });
    const translated = ok(
      editLink(b, "a", { url: "https://example.com/a", title: "訳", translated: true }),
    );
    const edited = ok(
      editLink(translated, "a", { url: "https://example.com/a", title: "直した訳" }),
    );

    expect(edited.その他[0]?.translated).toBe(true);
  });

  it("allows translating again after reverting", () => {
    const b = board({ その他: [draft("a")] });
    const translated = ok(
      editLink(b, "a", { url: "https://example.com/a", title: "訳", translated: true }),
    );

    expect(revert(translated, "a").その他[0]?.translated).toBe(false);
  });

  it("keeps the saved URL with its trailing slash when a saved article is reverted", () => {
    const url = "https://example.com/a/";
    const b = board({ AI: [draft("a", { url, initialUrl: url, category: "AI" })] });
    const moved = ok(editLink(b, "a", { url: "https://example.com/z", title: "title a" }));
    const settled = settleLink(revert(moved, "a"), "a", url, { ...loaded(""), slashless: true });

    expect(settled.AI[0]?.url).toBe(url);
  });

  it("lets a title be edited when saved articles already differ only by the trailing slash", () => {
    const b = board({ AI: [draft("a"), draft("b", { url: "https://example.com/a/" })] });

    expect(editLink(b, "a", { url: "https://example.com/a", title: "t" })).not.toBe("duplicate");
  });

  it("rejects editing a URL into one another candidate already uses", () => {
    const b = board({ その他: [draft("a"), draft("b")] });

    expect(editLink(b, "b", { url: "https://example.com/a", title: "t" })).toBe("duplicate");
  });

  it("rejects an edited URL that only differs from another candidate by tracking parameters", () => {
    const b = board({ その他: [draft("a"), draft("b")] });

    expect(editLink(b, "b", { url: "https://example.com/a?utm_source=x", title: "t" })).toBe(
      "duplicate",
    );
  });
});

describe("登録", () => {
  it("sends categories in the fixed order, then box order, then related article order, without unsorted", () => {
    const b = board({
      その他: [draft("o")],
      セキュリティ: [draft("s1", { children: [link("c1"), link("c2")] }), draft("s2")],
    });
    const urls = toNewDigest(b, "2026-10-25").articles.map((i) => [
      i.category,
      "url" in i ? i.url : i.repostOf,
      i.children.map((c) => ("url" in c ? c.url : c.repostOf)),
    ]);

    expect(urls).toStrictEqual([
      [
        "セキュリティ",
        "https://example.com/s1",
        ["https://example.com/c1", "https://example.com/c2"],
      ],
      ["セキュリティ", "https://example.com/s2", []],
      ["その他", "https://example.com/o", []],
    ]);
  });

  it("blocks registration on unsorted articles and untitled related articles", () => {
    const b = board({
      [UNSORTED]: [draft("u")],
      その他: [draft("a", { children: [link("c", " ")] })],
    });

    expect(blockers(b)).toStrictEqual([
      { kind: "unsorted", count: 1 },
      { kind: "untitled", ids: ["c"] },
    ]);
  });
});

describe("関連記事", () => {
  it("cannot nest the first article, an article with related articles, or under a full parent", () => {
    const full = draft("p", { children: Array.from({ length: 20 }, (_, i) => link(`c${i}`)) });
    const b = board({
      その他: [draft("first"), draft("withChild", { children: [link("k")] })],
      開発技術: [full, draft("next")],
    });

    expect(canMakeChild(b, "first")).toBe(false);
    expect(canMakeChild(b, "withChild")).toBe(false);
    expect(canMakeChild(b, "next")).toBe(false);
  });

  it("keeps its own hot flag when nested under a hot parent and returns right after the parent when unnested", () => {
    const b = board({ その他: [draft("a"), draft("b", { hot: true }), draft("z")] });
    const nested = makeChild(toggleHot(b, "a"), "b");

    expect(nested.その他.map((d) => d.id)).toStrictEqual(["a", "z"]);
    expect(nested.その他[0]?.children[0]?.hot).toBe(true);

    const back = ok(unmakeChild(nested, "a", "b"));

    expect(back.その他.map((d) => [d.id, d.hot])).toStrictEqual([
      ["a", true],
      ["b", true],
      ["z", false],
    ]);
  });

  it("still tells that the page was not found after the article is nested", () => {
    const nested = makeChild(board({ その他: [draft("a"), draft("b", { missing: true })] }), "b");

    expect(nested.その他[0]?.children[0]?.missing).toBe(true);
  });
});

describe("消した行の代わりに操作を続ける先", () => {
  it("moves to the row that takes the removed place, the previous one at the end, and the parent after its last child", () => {
    const b = board({
      その他: [draft("a"), draft("b", { children: [link("c1"), link("c2"), link("c3")] })],
    });

    expect(successorOf(b, remove(b, "a"), "a")).toStrictEqual({ draft: "b" });
    expect(successorOf(b, remove(b, "b"), "b")).toStrictEqual({ draft: "a" });
    expect(successorOf(b, remove(b, "c2"), "c2")).toStrictEqual({ draft: "c3" });
    expect(successorOf(b, remove(b, "c3"), "c3")).toStrictEqual({ draft: "c2" });

    const only = board({ その他: [draft("p", { children: [link("c")] })] });

    expect(successorOf(only, remove(only, "c"), "c")).toStrictEqual({ draft: "p" });
  });

  it("moves to the box heading when its only article is removed", () => {
    const b = board({ その他: [draft("a")] });

    expect(successorOf(b, remove(b, "a"), "a")).toStrictEqual({ box: "その他" });
  });
});

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("保存済みの Digest を開く", () => {
  const child = (n: number, extra: object = {}) => ({
    id: uuid(n),
    category: "その他",
    hot: false,
    repost: false,
    originalStatus: "published",
    hidden: false,
    title: `title ${n}`,
    url: `https://example.com/${n}`,
    ...extra,
  });
  const article = (n: number, extra: object = {}) => ({
    id: uuid(n),
    category: "その他",
    hot: false,
    repost: false,
    hidden: false,
    listed: true,
    originalStatus: "published",
    title: `title ${n}`,
    url: `https://example.com/${n}`,
    children: [],
    ...extra,
  });
  const saved = digest.parse({
    id: uuid(0),
    entryDate: "2026-10-20",
    status: "published",
    articles: [
      article(1, { category: "開発技術", hot: true }),
      article(2, { category: "開発技術" }),
      article(3, {
        children: [child(31), child(32, { hot: true })],
      }),
    ],
  });

  it("reopens a saved digest with the same categories, order, hot flags and related articles", () => {
    const b = fromDigest(saved);

    expect(b[UNSORTED]).toHaveLength(0);
    expect(toNewDigest(b, saved.entryDate)).toStrictEqual({
      entryDate: saved.entryDate,
      articles: saved.articles.map((a) => ({
        category: a.category,
        hot: a.hot,
        hidden: false,
        title: a.concealed === true ? "" : a.title,
        url: a.concealed === true ? "" : a.url,
        children: a.children.map((c) => ({ title: c.title, url: c.url, hot: c.hot })),
      })),
    });
  });

  it("keeps a hidden child out of the preview without hiding its siblings", () => {
    const b = fromDigest(
      digest.parse({
        ...saved,
        articles: [article(3, { children: [child(31, { hidden: true }), child(32)] })],
      }),
    );

    expect(b.その他[0]?.children[0]?.hidden).toBe(true);
    expect(toPreview(b, saved.entryDate).articles[0]?.children.map((c) => c.url)).toStrictEqual([
      "https://example.com/32",
    ]);
  });

  it("reverts a saved article to its saved title and URL, keeping its hot flag", () => {
    const edited = toggleHot(
      ok(editLink(fromDigest(saved), uuid(2), { url: "https://example.com/x", title: "x" })),
      uuid(2),
    );

    expect(revert(edited, uuid(2)).開発技術[1]).toMatchObject({
      url: "https://example.com/2",
      title: "title 2",
      hot: true,
    });
  });

  it("keeps the children's own hot flags while their parent's hot flag is switched", () => {
    const b = toggleHot(board({ 開発技術: [draft("p", { children: [link("c")] })] }), "c");

    expect(toggleHot(b, "p").開発技術[0]?.children[0]?.hot).toBe(true);
  });

  it("moves a saved repost back to the article category once its children are removed", () => {
    const b = fromDigest(
      digest.parse({
        ...saved,
        articles: [
          article(1, {
            category: "開発技術",
            repost: true,
            originalCategory: "AI",
            children: [child(11)],
          }),
        ],
      }),
    );

    expect(pinReposts(remove(b, uuid(11))).AI.map((d) => d.id)).toStrictEqual([uuid(1)]);
  });

  it("opens a parent split across categories as rows that can be told apart", () => {
    const repost = { repost: true, originalCategory: "AI" };
    const b = fromDigest(
      digest.parse({
        ...saved,
        articles: [
          article(1, { ...repost, category: "デザイン", listed: false, children: [child(11)] }),
          article(1, { ...repost, category: "開発技術", children: [child(12)] }),
        ],
      }),
    );

    expect(b.デザイン[0]?.id).not.toBe(b.開発技術[0]?.id);
  });

  it("sends a repost as a reference to the article, keeping the hot flags of its children", () => {
    const b = board({
      開発技術: [
        draft("a", {
          repost: { category: "AI", firstPublishedOn: "2026-10-03", listed: false },
          children: [link("c")],
        }),
      ],
    });
    const hot = toggleHot(b, "c");

    expect(toNewDigest(hot, "2026-10-20").articles).toStrictEqual([
      {
        repostOf: "https://example.com/a",
        category: "開発技術",
        listed: false,
        children: [{ title: "title c", url: "https://example.com/c", hot: true }],
      },
    ]);
  });
});

describe("断られた行を再掲載にする", () => {
  const original = {
    url: "https://example.com/a",
    title: "元のタイトル",
    category: "AI",
    firstPublishedOn: "2026-10-03",
  } as const;

  it("turns a rejected article into a repost of the original, moving it back unless it has children", () => {
    const b = board({
      開発技術: [draft("a", { hot: true }), draft("b", { children: [link("c")] })],
    });
    const converted = convertToReposts(b, [
      original,
      { ...original, url: "https://example.com/b" },
    ]);

    expect(converted.開発技術.map((d) => [d.id, d.title, d.repost?.category])).toStrictEqual([
      ["b", "元のタイトル", "AI"],
    ]);
    expect(converted.AI).toMatchObject([
      { id: "a", title: "元のタイトル", hot: false, repost: { firstPublishedOn: "2026-10-03" } },
    ]);
    // 続報を載せるだけで親が 2 か所に出ないよう、子のある親は掲載しない
    expect(converted.開発技術[0]?.repost?.listed).toBe(false);
    expect(converted.AI[0]?.repost?.listed).toBe(true);
  });

  it("does not send the original once the only child of the converted row is removed", () => {
    const b = board({ 開発技術: [draft("a", { children: [link("c")] }), draft("z")] });
    const left = pinReposts(remove(convertToReposts(b, [original]), "c"));

    expect(left.開発技術.map((d) => d.id)).toStrictEqual(["a", "z"]);
    expect(toNewDigest(left, "2026-10-20").articles).toMatchObject([
      { url: "https://example.com/z" },
    ]);
  });
});

describe("過去の記事から再掲載を足す", () => {
  const candidate = repostCandidate.parse({
    id: "00000000-0000-4000-8000-000000000001",
    url: "https://example.com/old",
    title: "過去の記事",
    category: "AI",
    firstPublishedOn: "2026-10-19",
  });

  it("can repost only an article first published before the entry date", () => {
    expect(repostBlock(emptyBoard(), candidate, "2026-10-19")).toBe("not-before");
    expect(repostBlock(emptyBoard(), candidate, "2026-10-20")).toBeNull();
  });

  it("cannot repost an article already on the board as a child", () => {
    const b = board({
      開発技術: [draft("p", { children: [{ ...link("c"), url: candidate.url }] })],
    });

    expect(repostBlock(b, candidate, "2026-10-20")).toBe("on-board");
  });

  it("cannot pick a repost once the board holds the maximum number of articles", () => {
    const b = board({ その他: Array.from({ length: 100 }, (_, i) => draft(String(i))) });

    expect(repostAddBlock(b, candidate, "2026-10-20")).toBe("limit");
  });

  it("sends a picked article as a repost in its original category", () => {
    expect(
      toNewDigest(addRepost(emptyBoard(), candidate, "r"), "2026-10-20").articles,
    ).toStrictEqual([{ repostOf: candidate.url, category: "AI", listed: true, children: [] }]);
  });

  it("leaves the board as it is when the article got on the board while the picker was open", () => {
    const b = board({ 開発技術: [{ ...draft("p"), url: candidate.url }] });

    expect(addRepost(b, candidate, "r")).toBe(b);
  });
});

const cards = (b: Board) =>
  category.options.flatMap((c) =>
    b[c].map((d) => [c, d.url.at(-1), d.repost?.listed, d.children.map((x) => x.id).join(",")]),
  );

const rows = (b: Board) =>
  b.AI.map((d) => [d.id, d.suggested, d.children.map((c) => c.id).join(",")]);

const cardOfP = (id: string, listed: boolean, child: string): Draft => ({
  ...draft("p", { repost: { category: "セキュリティ", listed }, children: [link(child)] }),
  id,
});

const backHome = (b: Board, id: string) => pinReposts(moveToBoxEnd(b, id, "セキュリティ"), b);

describe("再掲載の子", () => {
  const repostChild = (id: string): Link => ({ ...link(id), category: "AI", repostChild: true });
  const group = board({
    開発技術: [
      draft("p", {
        repost: { category: "セキュリティ", listed: false },
        children: [repostChild("c"), { ...link("n"), category: "デザイン" }],
      }),
    ],
  });

  it("sends a repost child as a reference and keeps it under its parent", () => {
    expect(toNewDigest(group, "2026-10-20").articles[0]?.children).toStrictEqual([
      { repostOf: "https://example.com/c", hot: false },
      { title: "title n", url: "https://example.com/n", hot: false },
    ]);
    expect(unmakeChild(group, "p", "c")).toBe(group);
  });

  const split = pinReposts(group);
  const listed = pinReposts(setListed(split, "p", true));

  it("splits a repost child off to its own category, leaving the new child where it is", () => {
    expect(cards(split)).toStrictEqual([
      ["開発技術", "p", false, "n"],
      ["AI", "p", false, "c"],
    ]);
  });

  it("lists the parent in its own category, even with no child there", () => {
    expect(cards(listed)).toStrictEqual([
      ["セキュリティ", "p", true, ""],
      ["開発技術", "p", false, "n"],
      ["AI", "p", false, "c"],
    ]);
    expect(parentAfterListing(listed, split, "p", true)).toBe(listed.セキュリティ[0]?.id);
  });

  it("moves a listed parent along with its new children as an unlisted one, unless a child stays in its category", () => {
    const home = pinReposts(moveToBoxEnd(listed, "p", "セキュリティ"));

    expect(cards(home)).toStrictEqual([
      ["セキュリティ", "p", true, "n"],
      ["AI", "p", false, "c"],
    ]);
    expect(cards(pinReposts(moveToBoxEnd(home, "p", "開発技術")))).toStrictEqual(cards(split));

    const withStay = board({
      開発技術: [
        draft("p", {
          repost: { category: "AI", listed: true },
          children: [repostChild("c"), link("n")],
        }),
      ],
    });

    expect(cards(pinReposts(withStay))).toStrictEqual([
      ["開発技術", "p", false, "n"],
      ["AI", "p", true, "c"],
    ]);
  });

  it("joins the cards of the same parent moved back to its own category, listed only if one still is", () => {
    const home = board({ セキュリティ: [cardOfP("p", true, "a")] });
    const away = pinReposts(moveToBoxEnd(home, "p", "開発技術"), home);

    expect(cards(backHome(away, "p"))).toStrictEqual([["セキュリティ", "p", false, "a"]]);

    const apart = (isListed: boolean) =>
      board({
        セキュリティ: [cardOfP("p", isListed, "a")],
        開発技術: [cardOfP("p-2", false, "n")],
      });

    expect(cards(backHome(apart(false), "p-2"))).toStrictEqual([
      ["セキュリティ", "p", false, "a,n"],
    ]);
    expect(cards(backHome(apart(true), "p-2"))).toStrictEqual([["セキュリティ", "p", true, "a,n"]]);
  });

  it("does not hand the listing to another category when the listed card is removed or unlisted", () => {
    const id = listed.セキュリティ[0]?.id ?? "";
    const unlisted = pinReposts(setListed(listed, id, false));

    expect(canUnlist(listed, id)).toBe(true);
    expect(cards(unlisted)).toStrictEqual(cards(split));
    expect(cards(pinReposts(remove(listed, id)))).toStrictEqual(cards(split));
    expect(parentAfterListing(unlisted, listed, id, false)).toBe("p");
  });

  it("keeps the moved parent and the mark of the AI's choice when it joins another card of the same parent", () => {
    const b = board({
      開発技術: [
        draft("p", { repost: { category: "セキュリティ", listed: false }, children: [link("n")] }),
      ],
      AI: [
        {
          ...draft("p", {
            repost: { category: "セキュリティ", listed: false },
            children: [repostChild("c")],
          }),
          id: "p-2",
        },
        draft("z"),
      ],
    });
    const still = { board: b, dragging: false };

    expect(
      rows(applyAction(still, (x) => updateDraft(x, "p", { category: "AI" })).board),
    ).toStrictEqual([
      ["z", false, ""],
      ["p", true, "c,n"],
    ]);

    const over = applyAction(still, { dragging: moveToBoxEnd(b, "p", "AI") });

    expect(rows(applyAction(over, over.board).board)).toStrictEqual([
      ["z", false, ""],
      ["p", false, "c,n"],
    ]);
  });

  it("puts the dragged parent back even when a title arrives while it is over another card of the same parent", () => {
    const over = applyAction(
      { board: split, dragging: false },
      { dragging: moveToBoxEnd(split, "p", "AI") },
    );
    const arrived = applyAction(over, (b) =>
      settleLink(b, "x", "https://example.com/x", loaded("届いた")),
    );
    const ended = applyAction(arrived, cancelMove(arrived.board, split, "p"));

    expect(cards(ended.board)).toStrictEqual(cards(split));
  });

  it("blocks saving when listing the parent in its own category exceeds the maximum", () => {
    const full = { ...split, その他: Array.from({ length: 98 }, (_, i) => draft(String(i))) };

    expect(blockers(full)).toStrictEqual([]);
    expect(blockers(pinReposts(setListed(full, "p", true)))).toStrictEqual([
      { kind: "limit", count: 101 },
    ]);
  });

  it("keeps the whole card in the category of its repost children when it has no new child", () => {
    const b = pinReposts(remove(group, "n"));

    expect(cards(b)).toStrictEqual([["AI", "p", false, "c"]]);
    expect(rejectUpdate(b, { id: "p", category: "その他" })).toBe("repost");
  });

  it("moves focus to the remaining card of the parent when a card loses its children", () => {
    const after = pinReposts(remove(split, "n"));

    expect(cards(after)).toStrictEqual([["AI", "p", false, "c"]]);
    expect(successorOf(split, after, "n")).toStrictEqual({ draft: after.AI[0]?.id });
  });

  it("previews a parent without visible children only where it is listed", () => {
    const b = {
      ...listed,
      AI: listed.AI.map((d) => ({
        ...d,
        children: d.children.map((c) => ({ ...c, unpublished: true as const })),
      })),
    };

    expect(toPreview(b, "2026-10-20").articles.map((a) => a.category)).toStrictEqual([
      "セキュリティ",
      "開発技術",
    ]);
  });

  it("does not make a repost the child of another article", () => {
    const b = board({
      開発技術: [draft("a"), draft("r", { repost: { category: "開発技術", listed: true } })],
    });

    expect(canMakeChild(b, "r")).toBe(false);
  });
});

describe("掲載済みの記事に紐付ける", () => {
  const published = repostCandidate.parse({
    id: "00000000-0000-4000-8000-000000000001",
    url: "https://example.com/old",
    title: "過去の記事",
    category: "AI",
    firstPublishedOn: "2026-10-03",
  });
  const linked = linkToParent(board({ 開発技術: [draft("a"), draft("c")] }), "c", published, "p");

  it("puts the child under a parent that is sent only to hold it, not as that day's listing", () => {
    expect(linked.開発技術.map((d) => [d.id, d.children.map((c) => c.id)])).toStrictEqual([
      ["a", []],
      ["p", ["c"]],
    ]);
    expect(toNewDigest(linked, "2026-10-20").articles[1]).toStrictEqual({
      repostOf: published.url,
      category: "開発技術",
      listed: false,
      children: [{ title: "title c", url: "https://example.com/c", hot: false }],
    });
  });

  it("keeps a parent left without children on the board but does not send it", () => {
    const ghost = remove(linked, "c");

    expect(ghost.開発技術.map((d) => d.id)).toStrictEqual(["a", "p"]);
    expect(pinReposts(ghost)).toStrictEqual(ghost);
    expect(toNewDigest(ghost, "2026-10-20").articles).toHaveLength(1);
    expect(toPreview(ghost, "2026-10-20").articles).toHaveLength(1);
    expect(blockers(board({ 開発技術: [ghost.開発技術[1] ?? draft("x")] }))).toStrictEqual([
      { kind: "empty" },
    ]);
  });

  it("neither counts toward the limit nor blocks saving as unsorted a parent that is not sent", () => {
    const ghost = remove(linked, "c").開発技術[1] ?? draft("x");
    const b = board({ 未分類: [ghost], 開発技術: [draft("a")] });

    expect(draftCount(b)).toBe(1);
    expect(blockers(b)).toStrictEqual([]);
  });

  it("links another article under the parent already on the board", () => {
    const relinked = linkToParent(remove(linked, "c"), "a", published, "q");

    expect(relinked.開発技術.map((d) => [d.id, d.children.map((c) => c.id)])).toStrictEqual([
      ["p", ["a"]],
    ]);
  });

  it("keeps the category of the linked article when the parent is on the board in another box", () => {
    const b = linkToParent({ ...linked, デザイン: [draft("u")] }, "u", published, "q");

    expect(pinReposts(b)).toStrictEqual(b);
    expect(b.デザイン.map((d) => [d.id, d.url, d.children.map((c) => c.id)])).toStrictEqual([
      ["q", published.url, ["u"]],
    ]);
    expect(b.開発技術[1]?.children.map((c) => c.id)).toStrictEqual(["c"]);
  });

  it("leaves the listing in its category when an article of another category is linked", () => {
    const b = board({
      AI: [{ ...draft("p"), url: published.url, repost: { category: "AI", listed: true } }],
      開発技術: [draft("a")],
    });

    expect(cards(pinReposts(linkToParent(b, "a", published, "q")))).toStrictEqual([
      ["開発技術", "d", false, "a"],
      ["AI", "d", true, ""],
    ]);
  });

  it("cannot pick an article that has a parent, nor link an article that has children", () => {
    const child = { ...published, parent: { url: "https://example.com/x", title: "x" } };

    expect(linkBlock(emptyBoard(), child, "2026-10-20")).toBe("has-parent");
    expect(linkBlock(linked, published, "2026-10-20")).toBeNull();
    expect(canLink(board({ 開発技術: [draft("a", { children: [link("c")] })] }), "a")).toBe(false);
  });

  it("turns the children back into parents in place when the parent is unlinked", () => {
    expect(ok(unlinkParent(linked, "p")).開発技術.map((d) => d.id)).toStrictEqual(["a", "c"]);
  });

  it("moves a childless parent back to its original category once it is listed again", () => {
    const ghost = remove(linked, "c");

    expect(listedHome(ghost.開発技術[1] ?? draft("x"), "開発技術")).toBe("AI");
    expect(pinReposts(setListed(ghost, "p", true)).AI.map((d) => d.id)).toStrictEqual(["p"]);
  });

  it("reopens a parent called up for its children as a linked parent", () => {
    const b = fromDigest(
      digest.parse({
        id: uuid(0),
        entryDate: "2026-10-20",
        status: "published",
        articles: [
          {
            id: uuid(1),
            category: "開発技術",
            hot: false,
            repost: true,
            hidden: false,
            listed: false,
            originalStatus: "published",
            originalCategory: "AI",
            title: "親",
            url: "https://example.com/1",
            children: [],
          },
        ],
      }),
    );

    expect(b.開発技術[0]?.repost?.listed).toBe(false);
  });
});

describe("外せない親を隠す", () => {
  const hideable = { url: "https://example.com/p", title: "親", category: "開発技術" } as const;

  it("brings a removed parent back as a hidden row and sends it hidden until shown again", () => {
    const b = restoreHidden(board({ 開発技術: [draft("a")] }), [hideable], emptyBoard());

    expect(b.開発技術.map((d) => [d.url, d.hidden])).toStrictEqual([
      ["https://example.com/a", undefined],
      ["https://example.com/p", true],
    ]);
    expect(toNewDigest(b, "2026-10-20").articles[1]).toMatchObject({ hidden: true });

    const shown = unhide(b, b.開発技術[1]?.id ?? "");

    expect(toNewDigest(shown, "2026-10-20").articles[1]).toMatchObject({ hidden: false });
  });

  it("brings a removed parent back to its place and keeps its hot mark", () => {
    const before = board({ 開発技術: [draft("p", { hot: true }), draft("a")] });
    const b = restoreHidden(board({ 開発技術: [draft("a")] }), [hideable], before);

    expect(b.開発技術.map((d) => [d.url, d.hot, d.hidden])).toStrictEqual([
      ["https://example.com/p", true, true],
      ["https://example.com/a", false, undefined],
    ]);
  });

  it("previews a hidden row like the public page, keeping only the place of its children", () => {
    const b = board({
      開発技術: [draft("h", { hidden: true }), draft("p", { hidden: true, children: [link("c")] })],
    });

    expect(toPreview(b, "2026-10-20").articles).toStrictEqual([
      {
        concealed: true,
        category: "開発技術",
        children: [{ title: "title c", url: "https://example.com/c", hot: false }],
      },
    ]);
  });
});

describe("取得したタイトルの初期値", () => {
  const preview = { title: "動画", altTitle: null, description: "チャンネル", image: null };

  it("YouTube はチャンネル名を前に付ける", () => {
    expect(draftTitle("https://youtu.be/P7sK966R3eI", preview)).toBe("YouTube チャンネル - 動画");
  });

  it("チャンネル名が取れないときと YouTube 以外は取得したタイトルのまま", () => {
    expect(draftTitle("https://youtu.be/P7sK966R3eI", { ...preview, description: null })).toBe(
      "動画",
    );
    expect(draftTitle("https://x.example/a", preview)).toBe("動画");
  });
});

describe("カテゴリの推定", () => {
  it("moves an unsorted draft to the end of the suggested category and marks it", () => {
    const b = settleCategory(board({ [UNSORTED]: [draft("a")], AI: [draft("x")] }), "a", "AI");

    expect(b[UNSORTED]).toHaveLength(0);
    expect(b.AI.map((d) => [d.id, d.suggested])).toStrictEqual([
      ["x", false],
      ["a", true],
    ]);
  });

  it("keeps a draft the admin already moved out of unsorted", () => {
    const b = board({ その他: [draft("a")] });

    expect(settleCategory(b, "a", "AI")).toBe(b);
  });

  it("leaves the draft unsorted when no category is suggested", () => {
    const b = board({ [UNSORTED]: [draft("a")] });

    expect(settleCategory(b, "a", null)).toBe(b);
  });

  it("clears the suggestion mark when the admin moves the draft to another box", () => {
    const b = board({ AI: [draft("a", { suggested: true })] });

    expect(moveToBoxEnd(b, "a", "開発技術").開発技術[0]?.suggested).toBe(false);
    expect(fromIds(b, { ...toIds(b), AI: [], 開発技術: ["a"] }).開発技術[0]?.suggested).toBe(false);
  });

  it("keeps the suggestion mark when reordering within the same box", () => {
    const b = board({ AI: [draft("a", { suggested: true }), draft("b")] });

    expect(fromIds(b, { ...toIds(b), AI: ["b", "a"] }).AI[1]?.suggested).toBe(true);
  });
});

describe("エージェントの更新", () => {
  it("moves the draft to the agent's category with the AI mark even after clef sorted it elsewhere", () => {
    const b = updateDraft(board({ 開発技術: [draft("a", { suggested: true })] }), "a", {
      category: "AI",
      hot: true,
    });

    expect(b.開発技術).toHaveLength(0);
    expect(b.AI.map((d) => [d.id, d.suggested, d.hot])).toStrictEqual([["a", true, true]]);
  });

  it("lists every box in order with draft ids, the hot mark and children", () => {
    const b = board({ AI: [draft("a", { hot: true, children: [link("c")] })] });
    const text = describeBoard(b);

    expect(text).toContain(
      "AI (1 件)\n- a: title a / https://example.com/a [hot]\n  - 子記事 c: title c / https://example.com/c",
    );
    expect(text.indexOf(UNSORTED)).toBeLessThan(text.indexOf("AI (1 件)"));
  });

  it("rejects moving or marking a child article while letting its title be fixed", () => {
    const b = board({ AI: [draft("a", { children: [link("c")] })] });

    expect(rejectUpdate(b, { id: "c", category: "その他" })).toBe("child");
    expect(rejectUpdate(b, { id: "c", title: "直す" })).toBeNull();
    expect(rejectUpdate(b, { id: "x", title: "直す" })).toBe("missing");
  });

  it("rejects changing a repost except the category of one with children", () => {
    const repost = { category: "AI", firstPublishedOn: "2026-10-03", listed: true } as const;
    const b = board({
      AI: [draft("a", { repost }), draft("b", { repost, children: [link("c")] })],
    });

    expect(rejectUpdate(b, { id: "a", title: "直す" })).toBe("repost");
    expect(rejectUpdate(b, { id: "a", category: "その他" })).toBe("repost");
    expect(rejectUpdate(b, { id: "b", category: "その他" })).toBeNull();
  });

  it("keeps a title entered while the fetch was in flight", () => {
    const empty = ok(addDraft(emptyBoard(), "https://example.com/a", "a"));
    const b = settleLink(
      updateDraft(empty, "a", { title: "手入力" }),
      "a",
      "https://example.com/a",
      loaded("取得"),
    );

    expect(b[UNSORTED][0]?.title).toBe("手入力");
  });
});

describe("タイトルの取得の状態", () => {
  it("fetches from the moment of adding until the title arrives", () => {
    expect(hasFetchingTitle(added)).toBe(true);
    expect(hasFetchingTitle(settleLink(added, "a", "https://example.com/a", loaded("取得")))).toBe(
      false,
    );
  });

  it("does not fill the title with the result for a URL that has since changed", () => {
    expect(settleLink(added, "a", "https://example.com/old", loaded("古い"))).toStrictEqual(added);
  });

  it("shows the translation even when an untranslated result for the same URL arrives first", () => {
    const url = "https://example.com/a";
    const alternate = { title: "alt", translation: "候補の訳" };
    const raw = settleLink(added, "a", url, loaded("title a"));

    expect(
      settleLink(raw, "a", url, { ...loaded("title a", "訳"), alternate })[UNSORTED][0],
    ).toMatchObject({ title: "訳", translated: true, alternate });
  });

  it("reverts to the fetched title after a title was entered during the fetch", () => {
    const url = "https://example.com/a";
    const typed = ok(editLink(added, "a", { url, title: "手入力" }));
    const settled = settleLink(typed, "a", url, loaded("取得"));

    expect(settled[UNSORTED][0]?.title).toBe("手入力");
    expect(revert(settled, "a")[UNSORTED][0]?.title).toBe("取得");
  });

  it("does not bring the title of an edited URL back to the original URL", () => {
    const url = "https://example.com/b";
    const moved = settleLink(
      ok(editLink(added, "a", { url, title: "" })),
      "a",
      url,
      loaded("title b"),
    );

    expect(moved[UNSORTED][0]?.title).toBe("title b");
    expect(revert(moved, "a")[UNSORTED][0]).toMatchObject({
      url: "https://example.com/a",
      title: "",
      checking: true,
    });
  });
});

describe("タイトルの自動翻訳", () => {
  it("shows the translated title and keeps the fetched title for reverting", () => {
    const b = settleLink(added, "a", "https://example.com/a", loaded("title a", "訳"));

    expect(b[UNSORTED][0]).toMatchObject({
      title: "訳",
      translated: true,
      source: { title: "title a" },
    });
  });

  it("can be translated again once an edited URL's untranslated title is filled in", () => {
    const url = "https://example.com/b";
    const b = settleLink(added, "a", "https://example.com/a", loaded("title a", "訳"));
    const moved = ok(editLink(b, "a", { url, title: "" }));

    expect(settleLink(moved, "a", url, loaded("title b"))[UNSORTED][0]).toMatchObject({
      title: "title b",
      translated: false,
    });
  });
});

describe("タイトルの候補の切り替え", () => {
  const withAlternate = settleLink(added, "a", "https://example.com/a", {
    source: { title: "title", translation: "訳" },
    alternate: { title: "alt", translation: "候補の訳" },
  });

  it("swaps the shown title with the alternative, keeping originals for reverting", () => {
    expect(swapTitle(withAlternate, "a")[UNSORTED][0]).toMatchObject({
      title: "候補の訳",
      source: { title: "alt", translation: "候補の訳" },
      translated: true,
      alternate: { title: "title", translation: "訳" },
      swapped: true,
    });
  });

  it("returns to the first title when swapped twice", () => {
    expect(swapTitle(swapTitle(withAlternate, "a"), "a")).toStrictEqual(withAlternate);
  });

  it("drops the alternative once the title or URL is edited by hand", () => {
    const retitled = ok(
      editLink(withAlternate, "a", { url: "https://example.com/a", title: "直した" }),
    );
    const moved = ok(editLink(withAlternate, "a", { url: "https://example.com/b", title: "訳" }));

    expect(retitled[UNSORTED][0]?.alternate).toBeUndefined();
    expect(moved[UNSORTED][0]?.alternate).toBeUndefined();
  });

  it("keeps the alternative when an edit changes neither title nor URL", () => {
    const same = ok(editLink(withAlternate, "a", { url: "https://example.com/a", title: "訳" }));

    expect(same[UNSORTED][0]?.alternate).toBeDefined();
  });

  it("drops the alternative when the agent rewrites the title", () => {
    expect(
      updateDraft(withAlternate, "a", { title: "AI" })[UNSORTED][0]?.alternate,
    ).toBeUndefined();
  });

  it("keeps the alternative on revert", () => {
    expect(revert(withAlternate, "a")[UNSORTED][0]?.alternate).toBeDefined();
  });

  it("still shows each title's translation when swapping after a revert", () => {
    const reverted = revert(swapTitle(withAlternate, "a"), "a");
    const back = swapTitle(swapTitle(reverted, "a"), "a");

    expect(back[UNSORTED][0]).toMatchObject({ title: "候補の訳", translated: true });
  });

  it("does not send the alternative when saving", () => {
    const sorted = settleCategory(swapTitle(withAlternate, "a"), "a", "その他");

    expect(toNewDigest(sorted, "2026-12-19").articles[0]).toStrictEqual({
      category: "その他",
      hot: false,
      hidden: false,
      title: "候補の訳",
      url: "https://example.com/a",
      children: [],
    });
  });
});
