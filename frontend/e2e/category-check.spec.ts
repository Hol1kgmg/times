import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { boardOf, fillDate, loggedInState } from "./admin";

test("登録した記事が、その日だけの期間の判定の結果と CSV に出て、カテゴリは変わらない", async ({
  browser,
}) => {
  const context = await browser.newContext({ storageState: await loggedInState(browser) });
  const page = await context.newPage();
  // 同じ DB を使い回すので、実行ごとに日付を変える。ほかの spec が使っていない 1000 年台の帯
  const run = Date.now();
  const date = new Date(Date.UTC(1000, 0, 2) + (Math.floor(run / 1000) % 36_000) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const title = `判定する記事 ${run}`;
  const url = `https://e2e.example/${run}/check`;
  const { dragFirstUnsortedTo, collect } = boardOf(page);

  await page.goto("/admin/digests/new");
  await page.waitForLoadState("networkidle");
  await fillDate(page, date);
  await collect(url, title);
  await dragFirstUnsortedTo("開発技術");
  await page.getByRole("button", { name: "登録方法を選ぶ" }).click();
  await page.getByRole("menuitemradio", { name: "公開して登録" }).click();
  await page.getByRole("button", { name: "公開して登録" }).click();
  await page.waitForURL((u) => u.pathname === "/");

  await page.getByRole("link", { name: "AI の判定とのズレ" }).click();
  await page.waitForURL((u) => u.pathname === "/admin/articles/category-check");
  await page.getByLabel("この日から").fill(date);
  await page.getByLabel("この日まで").fill(date);
  await page.getByRole("button", { name: "判定する" }).click();

  await expect(page.getByText("1 件を判定しました")).toBeVisible();

  await page.getByRole("tab", { name: "記事ごと" }).click();

  // e2e の環境には AI がないので、判定はすべて失敗する (adr/frontend/0011)
  await expect(page.getByRole("row").filter({ hasText: title })).toContainText("判定できず");

  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV を保存" }).click();
  const saved = await saving;
  const csv = await readFile(await saved.path(), "utf-8");

  expect(csv.split("\r\n")).toHaveLength(3);
  expect(csv).toContain(`"${url}","${title}","開発技術"`);

  await page.goto(`/timeline?date=${date}`);
  const digest = page
    .getByRole("region")
    .filter({ has: page.locator(`time[datetime="${date}"]`) })
    .last();

  await expect(digest.getByRole("heading", { level: 3 })).toHaveText(["開発技術"]);
  await expect(digest.getByRole("link", { name: title })).toBeVisible();

  await context.close();
});
