export const articlePlacements = [
  "top",
  "timeline",
  "timeline_search",
  "ask",
  "ask_history",
] as const;
export type ArticlePlacement = (typeof articlePlacements)[number];

// /ask の記事行には AI に解説のアイコンがない
export const askAiPlacements = ["top", "timeline", "timeline_search"] as const;
export type AskAiPlacement = (typeof askAiPlacements)[number];

export const durationBands = ["lt5s", "5to15s", "15to30s", "30to60s", "60s_plus"] as const;
export type DurationBand = (typeof durationBands)[number];

const bandEdges: [number, DurationBand][] = [
  [5000, "lt5s"],
  [15_000, "5to15s"],
  [30_000, "15to30s"],
  [60_000, "30to60s"],
];

export const durationBand = (ms: number): DurationBand =>
  bandEdges.find(([edge]) => ms < edge)?.[1] ?? "60s_plus";
