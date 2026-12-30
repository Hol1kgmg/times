import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { z } from "zod";
import { loggedInState } from "./admin";

// WebMCP は実験段階で、Chromium ではフラグを付けたときだけ動く (adr/frontend/0014)
test.use({ launchOptions: { args: ["--enable-features=WebMCP"] } });

const toolResult = z.object({
  isError: z.boolean().optional(),
  content: z.tuple([z.object({ text: z.string() })]),
});

const call = async (page: Page, name: string, input: Record<string, string> = {}) => {
  const { isError = false, content } = toolResult.parse(await page.webmcp.callTool(name, input));
  return { isError, text: content[0].text };
};

// 1 回しか出ないトークンを読み、モーダルを閉じる
const takeToken = async (admin: Page) => {
  const dialog = admin.getByRole("dialog", { name: "ログイン用トークン" });
  const token = await dialog.getByRole("code").textContent();
  await dialog.getByRole("button", { name: "閉じる" }).click();

  await expect(dialog).toHaveCount(0);

  return z.string().min(1).parse(token);
};

test("管理者が発行したトークンで AI は 1 回だけログインでき、再発行・無効化・削除で前のログインが切れる", async ({
  browser,
}) => {
  const adminContext = await browser.newContext({ storageState: await loggedInState(browser) });
  const admin = await adminContext.newPage();
  const aiContext = await browser.newContext();
  const ai = await aiContext.newPage();
  // 名前は重ねられないので、同じ DB での実行し直しに備えて変える
  const name = `本番の調査 ${Date.now()}`;

  await admin.goto("/admin/ai-agents");
  await admin.waitForLoadState("networkidle");
  await admin.getByRole("button", { name: "登録" }).click();
  const create = admin.getByRole("dialog", { name: "AI を登録" });
  await create.getByRole("textbox", { name: "名前" }).fill(name);
  await create.getByRole("combobox", { name: "ロール" }).selectOption("analyst");
  await create.getByRole("button", { name: "発行" }).click();
  const first = await takeToken(admin);
  const row = admin.getByRole("row").filter({ hasText: name });

  await expect(row.getByText("未ログイン")).toBeVisible();

  await ai.goto("/ai/login");

  await expect
    .poll(async () => {
      const tools = await ai.webmcp.tools();
      return tools.map((t) => t.name).toSorted();
    })
    .toEqual(["get_ai_session", "login_with_token", "logout", "navigate"]);

  const login = await call(ai, "login_with_token", { token: first });

  expect(login.isError).toBeFalsy();
  expect(JSON.parse(login.text)).toMatchObject({ name, role: "analyst" });

  const cookies = await aiContext.cookies();
  const cookie = cookies.find((c) => c.name === "times_ai");

  expect(cookie?.httpOnly).toBeTruthy();
  expect(login.text).not.toContain(cookie?.value);

  await admin.reload();

  await expect(row.getByRole("cell", { name: "ログイン中", exact: true })).toBeVisible();

  const reused = await call(ai, "login_with_token", { token: first });

  expect(reused.isError).toBeTruthy();

  const still = await call(ai, "get_ai_session");

  expect(still.text).toContain(name);

  const hidden = await ai.goto("/admin/digests");

  expect(hidden?.status()).toBe(404);

  await ai.goto("/ai/login");
  await ai.waitForLoadState("networkidle");

  await row.getByRole("button", { name: `${name} のトークンを再発行` }).click();
  await admin
    .getByRole("dialog", { name: `「${name}」のトークンを再発行` })
    .getByRole("button", { name: "再発行" })
    .click();
  const second = await takeToken(admin);

  await expect(row).toHaveCount(1);
  await expect(row.getByText("未ログイン")).toBeVisible();

  const stale = await call(ai, "navigate", { to: "/ai/articles" });

  expect(stale.isError).toBeTruthy();

  await call(ai, "navigate", { to: "/ai/login" });

  await expect
    .poll(async () => {
      const tools = await ai.webmcp.tools();
      return tools.some((t) => t.name === "get_ai_session");
    })
    .toBe(true);

  const cut = await call(ai, "get_ai_session");

  expect(cut.text).toBe("ログインしていません");

  const relogin = await call(ai, "login_with_token", { token: second });

  expect(relogin.isError).toBeFalsy();

  await row.getByRole("button", { name: `${name} を停止する` }).click();
  await admin
    .getByRole("dialog", { name: `「${name}」を停止する` })
    .getByRole("button", { name: "停止する" })
    .click();

  await expect(row.getByText("無効", { exact: true })).toBeVisible();

  const revoked = await call(ai, "get_ai_session");

  expect(revoked.text).toBe("ログインしていません");

  await row.getByRole("button", { name: `${name} のトークンを再発行` }).click();
  await admin
    .getByRole("dialog", { name: `「${name}」のトークンを再発行` })
    .getByRole("button", { name: "再発行" })
    .click();
  const third = await takeToken(admin);
  const again = await call(ai, "login_with_token", { token: third });

  expect(again.isError).toBeFalsy();

  await row.getByRole("button", { name: `${name} を削除する` }).click();
  await admin
    .getByRole("dialog", { name: `「${name}」を削除する` })
    .getByRole("button", { name: "削除する" })
    .click();

  await expect(row).toHaveCount(0);

  const deleted = await call(ai, "get_ai_session");

  expect(deleted.text).toBe("ログインしていません");

  await adminContext.close();
  await aiContext.close();
});
