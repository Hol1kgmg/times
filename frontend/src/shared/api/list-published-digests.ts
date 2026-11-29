import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { readAdminToken } from "#/shared/auth/index.server";
import { backendFetch, unwrapBackend } from "./backend.server";
import { loadRecentDigests } from "./recent-digests";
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
      // 範囲はキャッシュ済みの 31 日分だけなので、ページに切らず 1 回で渡して続きを読ませない
      return { ...(await loadRecentDigests()), complete: true };
    }
    const params = new URLSearchParams();
    if (data.before !== undefined) {
      params.set("before", data.before);
    }
    if (data.limit !== undefined) {
      params.set("limit", String(data.limit));
    }
    // 期限切れは公開の範囲に切り替えず、ほかの管理者の画面と同じくログインし直しの案内にする
    const res = unwrapBackend(
      await backendFetch(`/digests/published?${params}`, undefined, { token }),
    );
    return { ...digestPage.parse(await res.json()), complete: false };
  });
