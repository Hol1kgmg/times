import { z } from "zod";
import type { Digest } from "#/shared/api";

export const PAGE_SIZE = 7;

// 読めない日付は指定なしとして開く (specs/016 FR-005)
export const timelineSearch = z.object({ date: z.iso.date().optional().catch(undefined) });

// page は新しい順で届き、画面はチャットログとして古い順に積む。complete は範囲を 1 回で渡し切ったとき
export const prependPage = (current: Digest[], page: { digests: Digest[]; complete: boolean }) => ({
  digests: [...page.digests.toReversed(), ...current],
  done: page.complete || page.digests.length < PAGE_SIZE,
});
