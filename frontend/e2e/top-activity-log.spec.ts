import { expect, test } from "@playwright/test";
import { boardOf, fillDate, loggedInState } from "./admin";

// 同じ DB を使い回し、1 日 1 Digest なので実行ごとに別の日付を使う。digest-index.spec.ts (1400 年から) とぶつからないよう 1300 年から、1400 年に届かない幅で回す
const dayFrom = (n: number) =>
  new Date(Date.UTC(1300, 0, 1) + n * 86_400_000).toISOString().slice(0, 10);

test("公開した日は、トップの活動ログでその日のマスに記事数付きで出る", async ({ browser }) => {
  const context = await browser.newContext({ storageState: await loggedInState(browser) });
  const page = await context.newPage();
  const run = Date.now();
  const date = dayFrom(Math.floor(run / 1000) % 36_000);
  const { collect, dragFirstUnsortedTo } = boardOf(page);

  await page.goto("/admin/digests/new");
  await page.waitForLoadState("networkidle");
  await fillDate(page, date);
  await collect(`https://e2e.example/activity/${run}`, `活動ログの記事 ${run}`);
  await dragFirstUnsortedTo("セキュリティ");
  await page.getByRole("button", { name: "登録方法を選ぶ" }).click();
  await page.getByRole("menuitemradio", { name: "公開して登録" }).click();
  await page.getByRole("button", { name: "公開して登録" }).click();
  await page.waitForURL((url) => url.pathname === "/");

  // 活動ログは今日をブラウザの時計で決めるので、公開した日を今日にして右端の列に入れる
  await page.clock.setFixedTime(new Date(`${date}T12:00:00+09:00`));
  await page.goto("/");

  await expect(page.locator(`[data-key="${date}"]`)).toHaveAttribute("aria-label", /^\S+ 1 件/u);

  await context.close();
});
