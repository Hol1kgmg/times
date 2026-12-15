import { useSyncExternalStore } from "react";
import type { ArticlePlacement, Digest } from "#/shared/api";
import { durationBand, reportAskAnswerView, reportAskSearch } from "#/shared/api";
import type { PromptSession } from "#/shared/lib/prompt-api";
import { createPromptSession, promptAvailability } from "#/shared/lib/prompt-api";
import { toast } from "#/shared/ui/toast";
import type { AskState } from "./ask";
import { ask, stateOf } from "./ask";
import { SYSTEM } from "./ask-prompt";
import type { Exchange, Persist, StoredExchange } from "./history";
import { addExchange, loadHistory, saveDropOldest, saveHistory, withStored } from "./history";
import type { Settled } from "./settled-notice";
import { settledNotice } from "./settled-notice";

export interface AskStore {
  state: AskState;
  pending: { id: string; question: string } | undefined;
  exchanges: Exchange[];
  persist: Persist;
  dropOldest: boolean;
}

// サーバーには localStorage も内蔵の AI もないので、読む前・確かめる前として描く
const initial: AskStore = {
  state: { kind: "checking" },
  pending: undefined,
  exchanges: [],
  persist: "loading",
  dropOldest: false,
};

let current = initial;
const listeners = new Set<() => void>();

const set = (patch: Partial<AskStore>) => {
  current = { ...current, ...patch };
  for (const listener of listeners) {
    listener();
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const get = () => current;
const getServer = () => initial;

export const useAskStore = () => useSyncExternalStore(subscribe, get, getServer);

// サイドバーはダウンロードの進み具合ごとに描き直さないよう、動いているかだけを購読する
export const useAskRunning = () =>
  useSyncExternalStore(
    subscribe,
    () => current.state.kind === "thinking",
    () => false,
  );

const storedOf = (exchanges: Exchange[]): StoredExchange[] =>
  exchanges.filter((x) => x.saved).map(({ saved: _, ...x }) => x);

let base: PromptSession | undefined;
// 準備中に止めて送り直しても、作りかけを待たずに 2 つ目を作ると先の方が片付けられずに残る
let creating: Promise<PromptSession> | undefined;
let stopping = new AbortController();
let viewing = 0;
// 書き込みに失敗しても、前に残せた分は消さずに持ち続ける
let stored: StoredExchange[] = [];

// 計測で「そのタブで答えた」と「履歴から読み直した」を分けるので、履歴には残さない
const answeredHere = new Set<string>();
const viewed = new Set<string>();
const clicked = new Set<string>();
let startedAt = 0;
// bfcache から戻ると離れたと数えた問いがそのまま続くので、1 つの問いの終わりは 1 回だけ数える
let reported = false;

const elapsed = () => durationBand(performance.now() - startedAt);

const reportOnce = (outcome: Parameters<typeof reportAskSearch>[0]) => {
  if (!reported) {
    reported = true;
    reportAskSearch(outcome);
  }
};

const confirmLeave = (event: BeforeUnloadEvent) => {
  event.preventDefault();
};

// beforeunload は取り消されうるので、離れたと決まる pagehide で数える
const reportLeft = () => {
  window.removeEventListener("pagehide", reportLeft);
  reportOnce({ outcome: "left", durationBand: elapsed() });
};

const unwatchLeave = () => {
  window.removeEventListener("beforeunload", confirmLeave);
  window.removeEventListener("pagehide", reportLeft);
};

// 到達率 (ask のクリック ÷ 答えの表示) が 1 を超えないよう、そのタブで答えたやりとりの 2 回目からは ask_history にする
export const askPlacement = (id: string): ArticlePlacement => {
  const first = answeredHere.has(id) && !clicked.has(id);
  clicked.add(id);
  return first ? "ask" : "ask_history";
};

export const viewAnswer = (id: string) => {
  if (answeredHere.has(id) && !viewed.has(id)) {
    viewed.add(id);
    reportAskAnswerView();
  }
};

const release = () => {
  base?.destroy();
  base = undefined;
};

const commit = (update: (xs: Exchange[]) => Exchange[]) => {
  const loaded = current.persist === "storage" ? loadHistory() : undefined;
  const next = update(
    loaded?.persisted === true ? withStored(loaded.history, current.exchanges) : current.exchanges,
  );
  set({ exchanges: next });
  const ids = new Set(next.map((x) => x.id));
  // ページの中だけで持つ間も、消したやりとりは残した分から消さないと読み直しで戻る
  const target =
    current.persist === "storage" ? storedOf(next) : stored.filter((x) => ids.has(x.id));
  if (saveHistory(target)) {
    stored = target;
  } else if (current.persist === "storage") {
    set({ persist: "memory" });
  }
};

const prepare = async (onProgress?: (loaded: number) => void) => {
  if (base !== undefined) {
    return base;
  }
  // 失敗した作りかけを残すと、もう一度試しても同じ失敗を返し続ける
  creating ??= createPromptSession({ system: SYSTEM, onProgress })
    .then((created) => {
      base = created;
      return created;
    })
    .finally(() => {
      creating = undefined;
    });
  return await creating;
};

export const download = async () => {
  set({ state: { kind: "downloading", progress: 0 } });
  try {
    await prepare((progress) => {
      set({ state: { kind: "downloading", progress } });
    });
    set({ state: { kind: "ready" } });
  } catch (error) {
    console.error(error);
    set({ state: { kind: "error", during: "download" } });
  }
  if (viewing === 0 && current.state.kind !== "thinking") {
    release();
  }
};

const settle = (controller: AbortController, result: Settled, recommendedCount = 0) => {
  // 止めた後に送り直した問いが動いているなら、後始末はそちらに任せる
  if (controller !== stopping) {
    return;
  }
  unwatchLeave();
  const away = viewing === 0;
  if (result === "answered") {
    reportOnce({ outcome: "answered", durationBand: elapsed(), recommendedCount, away });
  } else if (result === "failed") {
    reportOnce({ outcome: "failed", durationBand: elapsed(), away });
  }
  const notice = settledNotice(result, viewing > 0);
  if (notice !== undefined) {
    toast[notice.kind](notice.text);
  }
  if (viewing === 0) {
    release();
  }
};

export const send = async (question: string, id: string, digests: Digest[]) => {
  set({ pending: { id, question }, state: { kind: "thinking", preparing: base === undefined } });
  const controller = new AbortController();
  stopping = controller;
  const { signal } = controller;
  startedAt = performance.now();
  reported = false;
  window.addEventListener("beforeunload", confirmLeave);
  window.addEventListener("pagehide", reportLeft);
  try {
    const prompt = await prepare();
    // 準備中に止めた後も作り終えるのは待つので、止めた後の状態を上書きしない
    signal.throwIfAborted();
    set({ state: { kind: "thinking", preparing: false } });
    const answer = await ask(prompt, question, digests, signal);
    // 止めた直後に答えが届くと、止めた後に送った問いの状態を上書きする
    signal.throwIfAborted();
    const entry: StoredExchange = {
      id,
      askedAt: new Date().toISOString(),
      question,
      picks: answer.map(({ article, reason }) => ({
        articleId: article.id,
        entryDate: article.entryDate,
        reason,
      })),
    };
    // 答えは await の後に届くので、その間に消した分を落とさないよう今の並びに足す
    commit((xs) => {
      const { history, saved } = addExchange(storedOf(xs), entry, current.dropOldest);
      const kept = new Set(history.map((x) => x.id));
      return [...xs.filter((x) => !x.saved || kept.has(x.id)), { ...entry, saved }];
    });
    answeredHere.add(id);
    set({ state: { kind: "ready" } });
    settle(controller, "answered", entry.picks.length);
  } catch (error) {
    // 止めるボタンで止めた処理の失敗は、止めたかった結果と同じ
    if (signal.aborted) {
      settle(controller, "stopped");
      return;
    }
    console.error(error);
    set({ state: { kind: "error", during: "ask" } });
    settle(controller, "failed");
  }
};

export const stop = async () => {
  // settle は止めてすぐ送り直すと早く抜けるので、止めたことはここで数える
  if (current.state.kind === "thinking") {
    reportOnce({ outcome: "stopped", durationBand: elapsed() });
  }
  stopping.abort();
  unwatchLeave();
  if (creating === undefined) {
    set({ state: { kind: "ready" } });
    return;
  }
  // 作りかけが失敗するかもしれないので、作り終えるまで送れる形にしない
  set({ state: { kind: "checking" } });
  let next: AskState = { kind: "ready" };
  try {
    await creating;
  } catch (error) {
    console.error(error);
    next = { kind: "error", during: "download" };
  }
  if (current.state.kind === "checking") {
    set({ state: next });
  }
};

export const remove = (id: string) => {
  if (current.pending?.id === id) {
    set({ pending: undefined });
  }
  commit((xs) => xs.filter((x) => x.id !== id));
};

export const clear = () => {
  commit(() => []);
};

export const changeDropOldest = (on: boolean) => {
  set({ dropOldest: on });
  // ページの中だけで持つ間も書いておかないと、保存が戻った次の訪問で古い設定が効く
  if (!saveDropOldest(on) && current.persist === "storage") {
    set({ persist: "memory" });
  }
};

const check = async () => {
  set({ state: { kind: "checking" } });
  try {
    const availability = await promptAvailability();
    // 確かめている間に準備や送信を始めたら、そちらの状態を上書きしない
    if (current.state.kind === "checking") {
      set({ state: stateOf(availability) });
    }
  } catch (error) {
    // 日本語に対応しない版では、使えないと返さずに NotSupportedError を投げる
    if (!(error instanceof DOMException && error.name === "NotSupportedError")) {
      console.error(error);
    }
    if (current.state.kind === "checking") {
      set({ state: { kind: "unavailable" } });
    }
  }
};

export const open = () => {
  viewing += 1;
  // ページの中だけで持つと決めた後に読み直すと、残せなかった間の消した分が戻る
  if (current.persist !== "memory") {
    const loaded = loadHistory();
    if (loaded.persisted) {
      stored = loaded.history;
    }
    set(
      loaded.persisted
        ? {
            exchanges: withStored(loaded.history, current.exchanges),
            persist: "storage",
            dropOldest: loaded.dropOldest,
          }
        : { persist: "memory" },
    );
  }
  const { state } = current;
  // 動いている問い・失敗した問い・準備の途中は、確かめ直すと状態が消える
  if (
    state.kind === "thinking" ||
    (state.kind === "error" && state.during === "ask") ||
    creating !== undefined
  ) {
    return;
  }
  void check();
};

export const close = () => {
  viewing -= 1;
  if (viewing === 0 && current.state.kind !== "thinking" && creating === undefined) {
    release();
  }
};
