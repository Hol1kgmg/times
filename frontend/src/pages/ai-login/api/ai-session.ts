import { createServerFn } from "@tanstack/react-start";
import { newAiSession } from "#/shared/api/schemas";
import { runGetAiSession } from "#/shared/auth/index.server";
import { runLoginAsAi, runLogoutAi } from "./ai-session.server";

// トークンを URL に載せないよう POST にする (specs/030 FR-017)
export const loginAsAi = createServerFn({ method: "POST" })
  .validator(newAiSession)
  .handler(async ({ data }) => await runLoginAsAi(data.token));

export const getAiSession = createServerFn({ method: "GET" }).handler(
  async () => await runGetAiSession(),
);

export const logoutAi = createServerFn({ method: "POST" }).handler(async () => {
  await runLogoutAi();
});
