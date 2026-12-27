import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { z } from "zod";
import { fillDate, loggedInState } from "./admin";

// WebMCP は実験段階で、Chromium ではフラグを付けたときだけ動く (adr/frontend/0014)
test.use({ launchOptions: { args: ["--enable-features=WebMCP"] } });

const toolResult = z.object({
  isError: z.boolean().optional(),
  content: z.tuple([z.object({ text: z.string() })]),
});

const call = async (page: Page, name: string, input: object) => {
  const { isError = false, content } = toolResult.parse(await page.webmcp.callTool(name, input));
  return { isError, text: content[0].text };
};

const hasTool = async (page: Page, name: string) => {
  const tools = await page.webmcp.tools();
  return tools.some((t) => t.name === name);
};

const DAY_MS = 86_400_000;
const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

test("解析のロールの AI は、管理者が下書きで登録した記事を期間で読め、Digest のない期間は空で返る", async ({
  browser,
}) => {
  const adminContext = await browser.newContext({ storageState: await loggedInState(browser) });
  const admin = await adminContext.newPage();
  // 同じ DB を使い回すので、実行ごとに URL と日付を変える。日付はほかの spec が使っていない 1200 年台の帯
  const run = Date.now();
  const day = Date.UTC(1200, 0, 2) + (Math.floor(run / 1000) % 36_000) * DAY_MS;
  const date = isoDate(day);
  const url = `https://e2e.example/${run}/draft`;

  await admin.goto("/admin/digests/new");

  await expect.poll(async () => await hasTool(admin, "add_articles")).toBe(true);

  await fillDate(admin, date);
  const added = await call(admin, "add_articles", { urls: [url] });
  const [id] = [...added.text.matchAll(/^- (?<id>[\da-f-]{36}):/gmu)].map((m) => m.groups?.id);
  await call(admin, "update_articles", {
    articles: [{ id, title: `下書きの記事 ${run}`, category: "その他" }],
  });
  await admin.getByRole("button", { name: "下書きで登録" }).click();
  await admin.waitForURL((u) => u.pathname === "/admin/digests");

  await admin.goto("/admin/ai-agents");
  await admin.waitForLoadState("networkidle");
  await admin.getByRole("button", { name: "登録" }).click();
  const create = admin.getByRole("dialog", { name: "AI を登録" });
  await create.getByRole("textbox", { name: "名前" }).fill(`解析 ${run}`);
  await create.getByRole("combobox", { name: "ロール" }).selectOption("analyst");
  await create.getByRole("button", { name: "発行" }).click();
  const token = z
    .string()
    .min(1)
    .parse(
      await admin
        .getByRole("dialog", { name: "ログイン用トークン" })
        .getByRole("code")
        .textContent(),
    );

  const aiContext = await browser.newContext();
  const ai = await aiContext.newPage();
  await ai.goto("/ai/login");

  await expect.poll(async () => await hasTool(ai, "login_with_token")).toBe(true);

  const login = await call(ai, "login_with_token", { token });

  expect(login.isError).toBeFalsy();

  await ai.goto("/ai/articles");

  await expect.poll(async () => await hasTool(ai, "find_registered_articles")).toBe(true);

  const found = await call(ai, "find_registered_articles", {
    after: isoDate(day - DAY_MS),
    before: isoDate(day + DAY_MS),
  });

  expect(found.isError).toBeFalsy();
  expect(JSON.parse(found.text)).toMatchObject({
    articles: [{ url, entryDate: date, status: "draft" }],
    truncated: false,
  });

  const empty = await call(ai, "find_registered_articles", {
    after: date,
    before: isoDate(day + DAY_MS),
  });

  expect(empty.isError).toBeFalsy();
  expect(JSON.parse(empty.text)).toStrictEqual({ articles: [], truncated: false });

  await adminContext.close();
  await aiContext.close();
});
