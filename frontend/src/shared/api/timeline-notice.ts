import type { Digest } from "./schemas";

export type TimelineNotice = "missing" | "outOfRange";

// since は見られる範囲の始まり。範囲の外は Digest の有無を問わず outOfRange にし、範囲外に公開があるかを漏らさない
export const timelineNotice = (
  digests: Digest[],
  date: string | undefined,
  since?: string,
): TimelineNotice | undefined => {
  if (date === undefined) {
    return undefined;
  }
  if (since !== undefined && date < since) {
    return "outOfRange";
  }
  return digests.some((d) => d.entryDate === date) ? undefined : "missing";
};
