import { Result } from "@praha/byethrow";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { readAdminToken } from "#/shared/auth/index.server";
import { backendFetch } from "./backend.server";
import { loadRecentDigests, pageOf } from "./recent-digests";
import { SessionExpiredError } from "./session-expired-error";
import { digestPage } from "./schemas";

// 全期間を見られる人 (今は管理者だけ) は範囲をかけず、公開・非公開の切り替えがすぐ出るようキャッシュも通さない (specs/016 FR-011)
// ponytail: 全期間の判定はトークンの有無。登録・有料ユーザーに広げるときは、その人たちの分をキャッシュを通す経路に分ける (#135)
export const listPublishedDigests = createServerFn({ method: "GET" })
  .validator(
    z.object({
      before: z.iso.date().optional(),
      limit: z.number().int().min(1).max(31).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const token = readAdminToken();
    if (token === undefined) {
      return pageOf(await loadRecentDigests(), data);
    }
    const params = new URLSearchParams();
    if (data.before !== undefined) {
      params.set("before", data.before);
    }
    if (data.limit !== undefined) {
      params.set("limit", String(data.limit));
    }
    const result = await backendFetch(`/digests/published?${params}`, undefined, { token });
    // 期限切れの Cookie が残っていても、未ログインと同じく公開の範囲を読める
    if (Result.isFailure(result) && result.error instanceof SessionExpiredError) {
      return pageOf(await loadRecentDigests(), data);
    }
    return digestPage.parse(await Result.unwrap(result).json());
  });
