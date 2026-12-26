import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { ChannelPath } from "#/shared/config/channels";
import { z } from "zod";
import { boardOf, fillDate, loggedInState } from "./admin";

// WebMCP は実験段階で、Chromium ではフラグを付けたときだけ動く (adr/frontend/0014)
test.use({ launchOptions: { args: ["--enable-features=WebMCP"] } });

// ツールはハイドレーションの後に登録される
const hasTool = async (page: Page, name: string) => {
  const tools = await page.webmcp.tools();
  return tools.some((t) => t.name === name);
};

const toolText = z.object({ content: z.tuple([z.object({ text: z.string() })]) });

test("トップの WebMCP の navigate を呼ぶと、指定した画面に移る", async ({ browser }) => {
  const context = await browser.newContext({ storageState: await loggedInState(browser) });
  const page = await context.newPage();
  await page.goto("/");

  await expect.poll(async () => await hasTool(page, "navigate")).toBe(true);

  await page.webmcp.callTool("navigate", {
    to: "/admin/digests/new",
  } satisfies { to: ChannelPath });
  await page.waitForURL((url) => url.pathname === "/admin/digests/new");
  await context.close();
});

test("未ログインでトップを開くと、WebMCP には最新の Digest を読むツールと画面を移るツールだけが渡り、最新の Digest を読むと日付が返る", async ({
  page,
}) => {
  await page.goto("/");

  await expect.poll(async () => await hasTool(page, "navigate")).toBe(true);

  const tools = await page.webmcp.tools();

  expect(tools.map((t) => t.name).toSorted()).toEqual(["get_latest_digest", "navigate"]);

  const result = toolText.parse(await page.webmcp.callTool("get_latest_digest", {}));

  expect(result.content[0].text).toMatch(/^\d{4}-\d{2}-\d{2}\n|^まだ記事がありません$/u);
});

test("登録画面の WebMCP の add_articles で URL を入れ、update_articles でタイトル・カテゴリ・ホットを直すと、人は保存を押すだけで登録できる", async ({
  browser,
}) => {
  const context = await browser.newContext({ storageState: await loggedInState(browser) });
  const page = await context.newPage();
  // 同じ DB を使い回すので、実行ごとに URL と日付を変えて重複 (400) を避ける。日付はほかの spec と帯を分け、article-search.spec.ts の 1600 年より前に収める
  const run = Date.now();
  const date = new Date(Date.UTC(1500, 0, 1) + (Math.floor(run / 1000) % 36_000) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  await page.goto("/admin/digests/new");

  await expect.poll(async () => await hasTool(page, "add_articles")).toBe(true);

  await fillDate(page, date);
  const added = toolText.parse(
    await page.webmcp.callTool("add_articles", {
      urls: [`https://e2e.example/${run}/a`, `https://e2e.example/${run}/b`],
    }),
  );
  const ids = [...added.content[0].text.matchAll(/^- (?<id>[\da-f-]{36}):/gmu)].map(
    (m) => m.groups?.id,
  );

  expect(ids).toHaveLength(2);

  const [a, b] = ids;
  await page.webmcp.callTool("update_articles", {
    articles: [
      { id: a, title: `AI の記事 ${run}`, category: "AI系", hot: true },
      { id: b, title: `その他の記事 ${run}`, category: "その他" },
    ],
  });
  const { unsorted, boxOf } = boardOf(page);

  await expect(unsorted.getByText("ここにドラッグ")).toBeVisible();

  const ai = boxOf("AI系").getByRole("listitem");

  await expect(ai.getByText("AI が振り分けました")).toBeVisible();
  await expect(ai.getByRole("img", { name: "ホット" })).toBeVisible();

  await page.getByRole("button", { name: "下書きで登録" }).click();
  await page.waitForURL((url) => url.pathname === "/admin/digests");
  await context.close();
});

test("タイムラインの WebMCP の search_articles で語を並べて呼ぶと、どれかの語をタイトルに含む読み込み済みの記事が返り、同じ記事を read_digests で読めて、show_article でその行にフォーカスが移る", async ({
  browser,
}) => {
  const context = await browser.newContext({ storageState: await loggedInState(browser) });
  const page = await context.newPage();
  // 未ログインのタイムラインは最新 1 か月分だけ読むので、過去の日付を読める管理者で開く。日付は空いている 1800 年台の帯を使う
  const run = Date.now();
  const date = new Date(Date.UTC(1800, 0, 1) + (Math.floor(run / 1000) % 36_000) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  await page.goto("/admin/digests/new");

  await expect.poll(async () => await hasTool(page, "add_articles")).toBe(true);

  await fillDate(page, date);
  const added = toolText.parse(
    await page.webmcp.callTool("add_articles", { urls: [`https://e2e.example/${run}/search`] }),
  );
  const [id] = [...added.content[0].text.matchAll(/^- (?<id>[\da-f-]{36}):/gmu)].map(
    (m) => m.groups?.id,
  );
  await page.webmcp.callTool("update_articles", {
    articles: [{ id, title: `探される記事 ${run}`, category: "その他" }],
  });
  await page.getByRole("button", { name: "登録方法を選ぶ" }).click();
  await page.getByRole("menuitemradio", { name: "公開して登録" }).click();
  await page.getByRole("button", { name: "公開して登録" }).click();
  await page.waitForURL((url) => url.pathname === "/");

  await page.goto(`/timeline?date=${date}`);

  await expect.poll(async () => await hasTool(page, "search_articles")).toBe(true);

  const found = toolText.parse(
    await page.webmcp.callTool("search_articles", { keywords: ["どこにもない語", String(run)] }),
  );

  const searched = z
    .object({ articles: z.tuple([z.object({ id: z.string() }).loose()]) })
    .loose()
    .parse(JSON.parse(found.content[0].text));

  expect(searched).toStrictEqual({
    articles: [
      {
        // 下書きの ID は保存のときに backend が振り直す
        id: expect.stringMatching(/^[\da-f-]{36}$/u),
        title: `探される記事 ${run}`,
        url: `https://e2e.example/${run}/search`,
        entryDate: date,
        category: "その他",
        hot: false,
      },
    ],
    truncated: false,
  });

  const [{ id: foundId }] = searched.articles;

  const read = toolText.parse(await page.webmcp.callTool("read_digests", { from: date, to: date }));

  expect(JSON.parse(read.content[0].text)).toMatchObject({
    digests: [{ entryDate: date, articles: [{ id: foundId, repost: false, children: [] }] }],
    next: null,
  });

  await page.webmcp.callTool("show_article", { id: foundId, entryDate: date });

  await expect(page.getByRole("link", { name: `探される記事 ${run}` })).toBeFocused();

  await context.close();
});
