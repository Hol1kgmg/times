import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { boardOf, fillDate, loggedInState } from "./admin";

test("期間の記事を判定すると結果と CSV に出るだけでカテゴリは変わらず、反映すると AI の判定と違う記事だけカテゴリが変わる", async ({
  browser,
}) => {
  const context = await browser.newContext({ storageState: await loggedInState(browser) });
  const page = await context.newPage();
  // 同じ DB を使い回すので、実行ごとに日付を変える。ほかの spec が使っていない 1000 年台の帯
  const run = Date.now();
  const date = new Date(Date.UTC(1000, 0, 2) + (Math.floor(run / 1000) % 36_000) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  // 判定は e2e/cloudflare-workers.ts の偽の AI が、タイトルの印で決める
  const judged = `[AI の判定: AI] 反映する記事 ${run}`;
  const failed = `判定できない記事 ${run}`;
  const url = `https://e2e.example/${run}/judged`;
  const { dragFirstUnsortedTo, collect } = boardOf(page);

  await page.goto("/admin/digests/new");
  await page.waitForLoadState("networkidle");
  await fillDate(page, date);
  await collect(url, judged);
  await collect(`https://e2e.example/${run}/failed`, failed);
  await dragFirstUnsortedTo("開発技術");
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

  await expect(page.getByText("2 件を判定しました")).toBeVisible();

  await page.getByRole("tab", { name: "記事ごと" }).click();

  const rowOf = (title: string) => page.getByRole("row").filter({ hasText: title });

  await expect(rowOf(judged)).toContainText("しきい値以上");
  await expect(rowOf(failed)).toContainText("判定できず");

  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV を保存" }).click();
  const saved = await saving;
  const csv = await readFile(await saved.path(), "utf-8");

  expect(csv.split("\r\n")).toHaveLength(4);
  expect(csv).toContain(`"${url}","${judged}","開発技術","AI"`);

  // 判定した画面は開いたままにし、公開画面は別のタブで見る
  const reader = await context.newPage();
  const digest = reader
    .getByRole("region")
    .filter({ has: reader.locator(`time[datetime="${date}"]`) })
    .last();
  await reader.goto(`/timeline?date=${date}`);

  await expect(digest.getByRole("heading", { level: 3 })).toHaveText(["開発技術"]);

  await page.getByRole("button", { name: "1 件を反映" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "反映する" }).click();

  await expect(rowOf(judged)).toContainText("反映済み");

  await reader.reload();
  const postOf = (name: string) =>
    digest.getByRole("article").filter({ has: reader.getByRole("heading", { level: 3, name }) });

  await expect(digest.getByRole("heading", { level: 3 })).toHaveCount(2);
  await expect(postOf("AI").getByRole("link", { name: judged })).toBeVisible();
  await expect(postOf("開発技術").getByRole("link", { name: failed })).toBeVisible();

  await context.close();
});
