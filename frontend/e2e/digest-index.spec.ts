import { expect, test } from "@playwright/test";
import { z } from "zod";
import { boardOf, fillDate, loggedInState } from "./admin";

// 索引はまだ画面に出さないので backend を直接読む。既定は dev server と同じ (backend-env.server.ts)
const backend = process.env.BACKEND_URL ?? "http://localhost:8080";

// 同じ DB を使い回し、1 日 1 Digest なので実行ごとに別の日付を使う。webmcp.spec.ts (1500 年から) とぶつからないよう 1400 年から数え、1 回の実行で 2 日使うので 1500 年に届かない幅で回す
const dayFrom = (n: number) =>
  new Date(Date.UTC(1400, 0, 1) + n * 86_400_000).toISOString().slice(0, 10);

const index = z.object({
  digests: z.object({ entryDate: z.string(), articleCount: z.number() }).array(),
  since: z.string().optional(),
});
const recent = z.object({ since: z.string().optional() });

test("親と子を公開した日と下書きの日を登録すると、未ログインの索引には公開した日だけが親と子を合わせた記事数で載り、範囲の始まりはタイムラインと同じ", async ({
  browser,
  request,
}) => {
  const context = await browser.newContext({ storageState: await loggedInState(browser) });
  const page = await context.newPage();
  const run = Date.now();
  const base = (Math.floor(run / 1000) % 18_000) * 2;
  const published = dayFrom(base);
  const draft = dayFrom(base + 1);
  const { dragFirstUnsortedTo, menuOf, collect: collectUrl } = boardOf(page);
  const collect = async (title: string) => {
    await collectUrl(`https://e2e.example/index/${run}/${encodeURIComponent(title)}`, title);
  };
  const parent = `親の記事 ${run}`;
  const child = `子の記事 ${run}`;

  await page.goto("/admin/digests/new");
  await page.waitForLoadState("networkidle");
  await fillDate(page, published);
  await collect(parent);
  await collect(child);
  await dragFirstUnsortedTo("セキュリティ");
  await dragFirstUnsortedTo("セキュリティ");
  await menuOf(child, "上の記事の関連記事にする");
  await page.getByRole("button", { name: "登録方法を選ぶ" }).click();
  await page.getByRole("menuitemradio", { name: "公開して登録" }).click();
  await page.getByRole("button", { name: "公開して登録" }).click();
  await page.waitForURL((url) => url.pathname === "/");

  await page.goto("/admin/digests/new");
  await page.waitForLoadState("networkidle");
  await fillDate(page, draft);
  await collect(`下書きの記事 ${run}`);
  await dragFirstUnsortedTo("セキュリティ");
  await page.getByRole("button", { name: "下書きで登録" }).click();
  await page.waitForURL((url) => url.pathname === "/admin/digests");
  await context.close();

  const indexRes = await request.get(`${backend}/digests/index`);
  const got = index.parse(await indexRes.json());
  expect(got.digests.find((d) => d.entryDate === published)?.articleCount).toBe(2);
  expect(got.digests.map((d) => d.entryDate)).not.toContain(draft);
  // 並列のほかの spec が間に新しい日を公開すると since がずれるので、そろうまで読み直す
  await expect
    .poll(async () => {
      const [i, r] = await Promise.all([
        request.get(`${backend}/digests/index`),
        request.get(`${backend}/digests/recent`),
      ]);
      return index.parse(await i.json()).since === recent.parse(await r.json()).since;
    })
    .toBe(true);
});
