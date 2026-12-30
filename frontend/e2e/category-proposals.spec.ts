import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { z } from "zod";
import { boardOf, fillDate, loggedInState } from "./admin";

// WebMCP は実験段階で、Chromium ではフラグを付けたときだけ動く (adr/frontend/0014)
test.use({ launchOptions: { args: ["--enable-features=WebMCP"] } });

const DAY_MS = 86_400_000;
const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const toolResult = z.object({
  isError: z.literal(false).optional(),
  content: z.tuple([z.object({ text: z.string() })]),
});

const call = async (page: Page, name: string, input: object): Promise<unknown> => {
  const { content } = toolResult.parse(await page.webmcp.callTool(name, input));
  return JSON.parse(content[0].text);
};

const hasTool = async (page: Page, name: string) => {
  const tools = await page.webmcp.tools();
  return tools.some((t) => t.name === name);
};

// 行き先はログインの後に登録し直されるので、出るまで待ってから呼ぶ
const moveTo = async (page: Page, path: string) => {
  await expect
    .poll(async () => {
      const tools = await page.webmcp.tools();
      return JSON.stringify(tools.find((t) => t.name === "navigate"));
    })
    .toContain(path);

  await page.webmcp.callTool("navigate", { to: path });
  await page.waitForURL((url) => url.pathname === path);
};

// 今のカテゴリは AI の判定が引きずられるので返さない。strictObject なので、混ざれば落ちる
const review = z.object({
  criteria: z.record(z.string(), z.string()),
  items: z.strictObject({ id: z.string(), title: z.string(), url: z.string() }).array(),
});

const lookup = z.object({
  criteria: z.record(z.string(), z.string()),
  items: z
    .object({ articleId: z.string(), title: z.string(), state: z.string(), to: z.string() })
    .array(),
  missing: z.string().array(),
});

test("編集のロールの AI が、管理者のコピーした ID で候補を確かめて直すと画面の候補が変わり、反映すると Digest のカテゴリが変わり、見送ると変わらず、AI が取り下げた候補は出ず、開き直すと反映した候補は Done、見送った候補は Skip に出る", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: await loggedInState(browser),
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  // 同じ DB を使い回すので、実行ごとに URL と日付を変える。日付はほかの spec が使っていない 1100 年台の帯
  const run = Date.now();
  const day = Date.UTC(1100, 0, 2) + (Math.floor(run / 1000) % 36_000) * DAY_MS;
  const date = isoDate(day);
  const applied = `反映する記事 ${run}`;
  const dismissed = `見送る記事 ${run}`;
  const withdrawn = `取り下げる記事 ${run}`;
  const { dragFirstUnsortedTo, collect } = boardOf(page);

  await page.goto("/admin/digests/new");
  await page.waitForLoadState("networkidle");
  await fillDate(page, date);
  await collect(`https://e2e.example/${run}/applied`, applied);
  await collect(`https://e2e.example/${run}/dismissed`, dismissed);
  await collect(`https://e2e.example/${run}/withdrawn`, withdrawn);
  await dragFirstUnsortedTo("開発技術");
  await dragFirstUnsortedTo("開発技術");
  await dragFirstUnsortedTo("開発技術");
  await page.getByRole("button", { name: "登録方法を選ぶ" }).click();
  await page.getByRole("menuitemradio", { name: "公開して登録" }).click();
  await page.getByRole("button", { name: "公開して登録" }).click();
  await page.waitForURL((url) => url.pathname === "/");

  await page.goto("/admin/ai-agents");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "登録" }).click();
  const create = page.getByRole("dialog", { name: "AI を登録" });
  await create.getByRole("textbox", { name: "名前" }).fill(`編集 ${run}`);
  await create.getByRole("combobox", { name: "ロール" }).selectOption("editor");
  await create.getByRole("button", { name: "発行" }).click();
  const token = await page
    .getByRole("dialog", { name: "ログイン用トークン" })
    .getByRole("code")
    .textContent();

  const aiContext = await browser.newContext();
  const ai = await aiContext.newPage();
  await ai.goto("/ai/login");

  await expect.poll(async () => await hasTool(ai, "login_with_token")).toBe(true);

  await call(ai, "login_with_token", { token });
  await moveTo(ai, "/ai/articles");

  await expect.poll(async () => await hasTool(ai, "list_articles_to_review")).toBe(true);

  const { items } = review.parse(
    await call(ai, "list_articles_to_review", {
      after: isoDate(day - DAY_MS),
      before: isoDate(day + DAY_MS),
    }),
  );

  expect(items.map((i) => i.title).toSorted()).toStrictEqual(
    [applied, dismissed, withdrawn].toSorted(),
  );

  await moveTo(ai, "/ai/category-proposals");

  await expect.poll(async () => await hasTool(ai, "save_category_proposals")).toBe(true);

  const saved = await call(ai, "save_category_proposals", {
    items: items.map((i) => ({ articleId: i.id, category: "AI", reason: "AI の話が中心のため" })),
  });

  expect(saved).toStrictEqual({ skipped: [] });

  const articleId = items.find((i) => i.title === withdrawn)?.id;
  const kept = await call(ai, "save_category_proposals", {
    items: [{ articleId, category: "開発技術", reason: "開発の話が中心のため" }],
  });

  expect(kept).toStrictEqual({ skipped: [{ articleId, reason: "same-category" }] });

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const link = page.getByRole("link", { name: "カテゴリの見直し" });
  await link.click();
  await page.waitForURL((url) => url.pathname === "/admin/articles/categories");
  const rowOf = (title: string) => page.getByRole("listitem").filter({ hasText: title });

  await expect(rowOf(applied)).toBeVisible();
  await expect(rowOf(withdrawn)).toHaveCount(0);

  await page.getByRole("button", { name: `「${applied}」の ID をコピー` }).click();

  await expect(rowOf(applied).getByText("コピーしました")).toBeVisible();

  const copied = await page.evaluate(async () => await navigator.clipboard.readText());
  await moveTo(ai, "/ai/articles");

  await expect.poll(async () => await hasTool(ai, "get_category_proposals")).toBe(true);

  const found = lookup.parse(
    await call(ai, "get_category_proposals", { ids: [copied, articleId] }),
  );

  expect(found).toMatchObject({
    items: [{ articleId: copied, title: applied, state: "ready", to: "AI" }],
    missing: [articleId],
  });

  await moveTo(ai, "/ai/category-proposals");

  await expect.poll(async () => await hasTool(ai, "save_category_proposals")).toBe(true);

  const fixed = "セキュリティの話が中心のため";

  await expect(
    call(ai, "save_category_proposals", {
      items: [{ articleId: copied, category: "セキュリティ", reason: fixed }],
    }),
  ).resolves.toStrictEqual({ skipped: [] });

  await aiContext.close();
  await page.reload();
  await page.waitForLoadState("networkidle");

  await expect(rowOf(applied).getByText(fixed)).toBeVisible();

  await page.getByRole("button", { name: `「${applied}」を反映` }).click();

  await expect(rowOf(applied).getByText("Done", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: `「${dismissed}」を見送り` }).click();

  await expect(rowOf(dismissed).getByText("Skip", { exact: true })).toBeVisible();

  // 絞り込みでは決めた行が残り、同じページへのリンクで開き直すと移る (specs/036 FR-023)
  await page.getByRole("button", { name: /^変更後のカテゴリで絞り込む/u }).click();
  await page.getByRole("menuitemcheckbox", { name: /^セキュリティ/u }).click();
  await page.waitForURL((url) => url.searchParams.get("to") === "セキュリティ");
  await page.keyboard.press("Escape");

  await expect(rowOf(applied).getByText("Done", { exact: true })).toBeVisible();

  await link.click();

  await expect(rowOf(applied)).toHaveCount(0);
  await expect(rowOf(dismissed)).toHaveCount(0);

  // 未ログインのタイムラインは最新 1 か月分だけなので、過去の日付を読める管理者で見る
  await page.goto(`/timeline?date=${date}`);
  const digest = page
    .getByRole("region")
    .filter({ has: page.locator(`time[datetime="${date}"]`) })
    .last();

  await expect(digest.getByRole("heading", { level: 3 })).toHaveText(["セキュリティ", "開発技術"]);
  await expect(digest.getByRole("link", { name: /記事 \d+/u })).toHaveText([
    applied,
    dismissed,
    withdrawn,
  ]);

  await page.goto("/admin/articles/categories");
  await page.waitForLoadState("networkidle");

  await expect(rowOf(applied)).toHaveCount(0);
  await expect(rowOf(dismissed)).toHaveCount(0);

  const states = page.getByRole("toolbar", { name: "表示する状態" });
  await states.getByRole("button", { name: /^Done/u }).click();
  await states.getByRole("button", { name: /^Skip/u }).click();

  await expect(rowOf(applied).getByText("Done", { exact: true })).toBeVisible();
  await expect(rowOf(dismissed).getByText("Skip", { exact: true })).toBeVisible();

  await context.close();
});
