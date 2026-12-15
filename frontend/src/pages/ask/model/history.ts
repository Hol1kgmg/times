import { z } from "zod";
import type { Digest } from "#/shared/api";
import { articleId } from "#/shared/api";
import type { ArticleHit } from "#/shared/lib/find-articles";
import { listedArticles } from "#/shared/lib/find-articles";
import { question } from "./ask";
import { PICKS_MAX, REASON_MAX } from "./ask-prompt";

export const HISTORY_MAX = 30;

const HISTORY_KEY = "times.ask.history";
const DROP_OLDEST_KEY = "times.ask.dropOldest";

const storedPick = z.object({
  articleId,
  entryDate: z.iso.date(),
  reason: z.string().min(1).max(REASON_MAX),
});

const storedExchange = z.object({
  id: z.uuid(),
  askedAt: z.iso.datetime(),
  question,
  picks: z.array(storedPick).max(PICKS_MAX),
});

// 読めない ID は消したやりとりと同じく「履歴にない」として出すので、一覧には落とさない
export const askSearch = z.object({ session: z.string().optional().catch(undefined) });

export type StoredPick = z.infer<typeof storedPick>;
export type StoredExchange = z.infer<typeof storedExchange>;

// saved が false のやりとりは画面にだけあり、履歴には残っていない
export type Exchange = StoredExchange & { saved: boolean };

export type Persist = "loading" | "storage" | "memory";

// 上限を超えて残っていると、古いものを消さない設定では新しいやりとりを一切残せなくなる
export const parseHistory = (raw: unknown): StoredExchange[] => {
  if (!Array.isArray(raw)) {
    return [];
  }
  // ID が重なると、一覧の 1 行を消しただけで同じ ID の行がすべて消える
  const byId = new Map<string, StoredExchange>();
  for (const x of raw) {
    const parsed = storedExchange.safeParse(x);
    if (parsed.success) {
      byId.delete(parsed.data.id);
      byId.set(parsed.data.id, parsed.data);
    }
  }
  return [...byId.values()].slice(-HISTORY_MAX);
};

export const addExchange = (
  history: StoredExchange[],
  exchange: StoredExchange,
  dropOldest: boolean,
): { history: StoredExchange[]; saved: boolean } => {
  if (history.length < HISTORY_MAX) {
    return { history: [...history, exchange], saved: true };
  }
  return dropOldest
    ? { history: [...history.slice(history.length - HISTORY_MAX + 1), exchange], saved: true }
    : { history, saved: false };
};

// 別のタブが書いた分を上書きしないよう、書く前に読み直した履歴に、この画面にだけある行を足す
export const withStored = (stored: StoredExchange[], xs: Exchange[]): Exchange[] => [
  ...stored.map((x) => ({ ...x, saved: true })),
  ...xs.filter((x) => !x.saved),
];

export interface ResolvedPick extends StoredPick {
  article: ArticleHit | undefined;
}

export const resolvePicks = (picks: StoredPick[], digests: Digest[]): ResolvedPick[] => {
  const listed = new Map(listedArticles(digests).map((a) => [`${a.id}/${a.entryDate}`, a]));
  return picks.map((p) => ({ ...p, article: listed.get(`${p.articleId}/${p.entryDate}`) }));
};

const parseJson = (text: string | null): unknown => {
  try {
    return text === null ? undefined : JSON.parse(text);
  } catch {
    // 壊れた中身は読めない履歴と同じに扱う (specs/025 FR-007)
    return undefined;
  }
};

export const loadHistory = ():
  | { persisted: true; history: StoredExchange[]; dropOldest: boolean }
  | { persisted: false } => {
  try {
    return {
      persisted: true,
      history: parseHistory(parseJson(localStorage.getItem(HISTORY_KEY))),
      dropOldest: localStorage.getItem(DROP_OLDEST_KEY) === "true",
    };
  } catch {
    // 保存を止めたブラウザではページの中だけで持つ (specs/025 FR-017)
    return { persisted: false };
  }
};

export const saveHistory = (history: StoredExchange[]): boolean => {
  try {
    if (history.length === 0) {
      localStorage.removeItem(HISTORY_KEY);
    } else {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    }
    return true;
  } catch {
    // 保存を止めた・いっぱいのブラウザではページの中だけで持つ (specs/025 FR-017)
    return false;
  }
};

export const saveDropOldest = (on: boolean): boolean => {
  try {
    if (on) {
      localStorage.setItem(DROP_OLDEST_KEY, "true");
    } else {
      localStorage.removeItem(DROP_OLDEST_KEY);
    }
    return true;
  } catch {
    // 保存を止めたブラウザではページの中だけで持つ (specs/025 FR-017)
    return false;
  }
};
