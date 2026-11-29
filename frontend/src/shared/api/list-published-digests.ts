import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { AdminToken } from "#/shared/auth/admin-token";
import { SESSION_EXPIRED } from "#/shared/auth/errors";
import { readAdminToken } from "#/shared/auth/index.server";
import { backendFetch, unwrapBackend } from "./backend.server";
import { loadRecentDigests } from "./recent-digests";
import { digestPage } from "./schemas";
import { timelineNotice } from "./timeline-notice";

export const TIMELINE_PAGE_SIZE = 7;

interface PageQuery {
  before?: string;
  after?: string;
  limit?: number;
}

const fetchPublished = async (token: AdminToken, query: PageQuery) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      params.set(key, String(value));
    }
  }
  // 期限切れは公開の範囲に切り替えず、ほかの管理者の画面と同じくログインし直しの案内にする
  const res = unwrapBackend(
    await backendFetch(`/digests/published?${params}`, undefined, { token }),
  );
  return digestPage.parse(await res.json()).digests;
};

const nextDay = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

// 未ログインに見せる範囲は全員が同じキャッシュから読み、管理者にも公開と同じ画面を見せる。保存時に消すので自分の変更はすぐ出る (specs/016 FR-011)
// ponytail: 範囲の外を見られるかは管理者の照合の結果。登録・有料ユーザーに広げるときは、その人たちの判定を足す (#135)
export const loadTimeline = createServerFn({ method: "GET" })
  .validator(z.object({ date: z.iso.date().optional(), admin: z.boolean() }))
  .handler(async ({ data: { date, admin } }) => {
    // 照合で消した Cookie も同じリクエストの getCookie には残るので、照合が通ったときだけ読む。admin は狭める向きにしか効かない
    const token = admin ? readAdminToken() : undefined;
    const { digests, since } = await loadRecentDigests();
    const notice = timelineNotice(digests, date, since);
    // 範囲より古い Digest があるかは管理者にしか分からないので、未ログインは続きを読ませない
    const recent = { digests, olderDone: token === undefined, newerDone: true };
    if (token === undefined || date === undefined || notice !== "outOfRange") {
      return { ...recent, notice };
    }
    // 最新から指定の日まで読むと古い日ほど重いので、その日の前後だけ読み、続きはスクロールで足す (specs/016 FR-005)
    const [older, newer] = await Promise.all([
      fetchPublished(token, { before: nextDay(date), limit: TIMELINE_PAGE_SIZE }),
      fetchPublished(token, { after: date, limit: TIMELINE_PAGE_SIZE }),
    ]);
    if (timelineNotice(older, date) !== undefined) {
      return { ...recent, notice: "missing" as const };
    }
    return {
      digests: [...newer, ...older],
      olderDone: older.length < TIMELINE_PAGE_SIZE,
      newerDone: newer.length < TIMELINE_PAGE_SIZE,
      notice: undefined,
    };
  });

export const listPublishedDigests = createServerFn({ method: "GET" })
  .validator(
    z.object({
      before: z.iso.date().optional(),
      after: z.iso.date().optional(),
      limit: z.number().int().min(1).max(31).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const token = readAdminToken();
    // 続きを読めるのは全期間を見られる人だけ。公開の範囲を返すと表示中の投稿に同じ投稿が重なる
    if (token === undefined) {
      throw notFound({ data: { reason: SESSION_EXPIRED } });
    }
    return await fetchPublished(token, data);
  });
