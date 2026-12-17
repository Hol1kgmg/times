// Storybook は TanStack Start を外して動かすので、サーバー関数とそれが読む *.server を載せられない
import { fn } from "storybook/test";

export { durationBand } from "#/shared/api/metrics";
export * from "#/shared/api/schemas";

export const getDigestIndex = fn().mockResolvedValue(null);
export const listRepostCandidates = fn().mockResolvedValue({ articles: [] });
export const loadAnyLinkPreview = fn().mockResolvedValue(null);
export const translateTitle = fn().mockResolvedValue(null);
export const listPublishedDigests = fn().mockResolvedValue([]);
export const loadLinkPreview = fn().mockResolvedValue(null);
export const reportArticleOpen = fn().mockReturnValue(fn());
export const reportAskAi = fn().mockReturnValue(fn());
export const reportAskSearch = fn();
export const reportAskAnswerView = fn();
export const reportTimelineSearch = fn();
export const TIMELINE_PAGE_SIZE = 7;
