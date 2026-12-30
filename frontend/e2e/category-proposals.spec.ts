import { expect, test } from "@playwright/test";
import { z } from "zod";
import { boardOf, fillDate, loggedInState } from "./admin";
// 候補は AI を使わずに用意するので、AI の代わりに backend へ直接保存する
import { backendUrl as backend } from "./backend";

const DAY_MS = 86_400_000;
const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const session = z.object({ token: z.string() });
const review = z.object({ items: z.object({ id: z.string(), title: z.string() }).array() });

test("AI が保存した候補を反映すると Digest のカテゴリが変わり、見送ると変わらず、開き直すと反映した候補は Done、見送った候補は Skip に出る", async ({
  browser,
  request,
}) => {
  const context = await browser.newContext({ storageState: await loggedInState(browser) });
  const page = await context.newPage();
  // 同じ DB を使い回すので、実行ごとに URL と日付を変える。日付はほかの spec が使っていない 1100 年台の帯
  const run = Date.now();
  const day = Date.UTC(1100, 0, 2) + (Math.floor(run / 1000) % 36_000) * DAY_MS;
  const date = isoDate(day);
  const applied = `反映する記事 ${run}`;
  const dismissed = `見送る記事 ${run}`;
  const { dragFirstUnsortedTo, collect } = boardOf(page);

  await page.goto("/admin/digests/new");
  await page.waitForLoadState("networkidle");
  await fillDate(page, date);
  await collect(`https://e2e.example/${run}/applied`, applied);
  await collect(`https://e2e.example/${run}/dismissed`, dismissed);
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

  const login = await request.post(`${backend}/auth/ai-sessions`, { data: { token } });
  const headers = { authorization: `Bearer ${session.parse(await login.json()).token}` };
  const found = await request.get(`${backend}/articles/category-review`, {
    headers,
    params: { after: isoDate(day - DAY_MS), before: isoDate(day + DAY_MS) },
  });
  const { items } = review.parse(await found.json());

  expect(items.map((i) => i.title).toSorted()).toStrictEqual([applied, dismissed].toSorted());

  const saved = await request.post(`${backend}/category-proposals`, {
    headers,
    data: {
      items: items.map((i) => ({ articleId: i.id, category: "AI", reason: "AI の話が中心のため" })),
    },
  });

  expect(await saved.json()).toStrictEqual({ skipped: [] });

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "カテゴリの見直し" }).click();
  await page.waitForURL((url) => url.pathname === "/admin/articles/categories");
  const rowOf = (title: string) => page.getByRole("listitem").filter({ hasText: title });
  await page.getByRole("button", { name: `「${applied}」を反映` }).click();

  await expect(rowOf(applied).getByText("Done", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: `「${dismissed}」を見送り` }).click();

  await expect(rowOf(dismissed).getByText("Skip", { exact: true })).toBeVisible();

  // 未ログインのタイムラインは最新 1 か月分だけなので、過去の日付を読める管理者で見る
  await page.goto(`/timeline?date=${date}`);
  const digest = page
    .getByRole("region")
    .filter({ has: page.locator(`time[datetime="${date}"]`) })
    .last();

  await expect(digest.getByRole("heading", { level: 3 })).toHaveText(["開発技術", "AI"]);
  await expect(digest.getByRole("link", { name: /記事 \d+/u })).toHaveText([dismissed, applied]);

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
