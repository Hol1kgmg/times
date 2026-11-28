import { z } from "zod";
import type { Digest } from "#/shared/api";

export const PAGE_SIZE = 7;

// 読めない日付は指定なしとして開く (specs/016 FR-005)
export const timelineSearch = z.object({ date: z.iso.date().optional().catch(undefined) });

// page は新しい順で届き、画面はチャットログとして古い順に積む
export const prependPage = (current: Digest[], page: Digest[]) => ({
  digests: [...page.toReversed(), ...current],
  done: page.length < PAGE_SIZE,
});
