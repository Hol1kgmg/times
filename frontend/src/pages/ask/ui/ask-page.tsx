import { getRouteApi, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  addTransitionType,
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  ViewTransition,
} from "react";
import type { Digest } from "#/shared/api";
import { listedArticles } from "#/shared/lib/find-articles";
import type { PromptSession } from "#/shared/lib/prompt-api";
import { createPromptSession, promptAvailability } from "#/shared/lib/prompt-api";
import type { AskState } from "../model/ask";
import { ask, stateOf } from "../model/ask";
import { SYSTEM } from "../model/ask-prompt";
import type { Exchange, Persist, StoredExchange } from "../model/history";
import {
  addExchange,
  loadHistory,
  resolvePicks,
  saveDropOldest,
  saveHistory,
  withStored,
} from "../model/history";
import { AskHome } from "./ask-home";
import styles from "./ask-page.module.css";
import { Composer } from "./composer";
import type { DetailStatus } from "./session-detail";
import { SessionDetail, SessionMissing } from "./session-detail";
import type { PendingSession } from "./session-list";
import { ClearDialog, HistoryBanner, SessionList } from "./session-list";

const route = getRouteApi("/_shell/ask");

const storedOf = (exchanges: Exchange[]): StoredExchange[] =>
  exchanges.filter((x) => x.saved).map(({ saved: _, ...x }) => x);

const GUIDE =
  "探している記事の情報 (テーマ・キーワード・覚えている内容など) を書いてくれたら、#timeline の記事から近いものを探してきます。ローカル AI で動いているため、ここでの会話はサーバーで保存されず、学習されません。";

// 準備が済んだら、準備の結果として使い方の案内を出す。送った問いの失敗は問いの下に出す
const setupText = (state: AskState, hasArticles: boolean): string => {
  if (!hasArticles) {
    return "読み込んだ記事がないので、まだ相談できません";
  }
  if (state.kind === "downloading") {
    return state.progress === undefined
      ? "AI のモデルをダウンロードしてます"
      : `AI を準備してます (${Math.round(state.progress * 100)}%)`;
  }
  if (state.kind === "error") {
    return state.during === "download" ? "うまく準備できませんでした" : GUIDE;
  }
  return {
    checking: "ブラウザに内蔵の AI が使えるか確かめてます…",
    unavailable:
      "この環境ではブラウザに内蔵の AI が使えません。外部の AI に頼むなら、#timeline を開けば記事を探してもらえます",
    downloadable: "AI のモデルをダウンロードすると相談できます",
    ready: GUIDE,
    thinking: GUIDE,
  }[state.kind];
};

// ほかのタブがダウンロード中 (progress がまだない) でも、進み具合を見るには押して create するしかない
const needsDownload = (state: AskState) =>
  state.kind === "downloadable" || (state.kind === "downloading" && state.progress === undefined);

// 記事がないと準備させないので、準備の失敗は記事があるときにしか起きない
const setupAction = (state: AskState, hasArticles: boolean): string | undefined => {
  if (state.kind === "error" && state.during === "download") {
    return "もう一度試す";
  }
  return hasArticles && needsDownload(state) ? "AI を準備する" : undefined;
};

const answering = (state: AskState) =>
  state.kind === "thinking" || (state.kind === "error" && state.during === "ask");

const canSendIn = (state: AskState) =>
  state.kind === "ready" || (state.kind === "error" && state.during === "ask");

const detailStatus = (
  opened: Exchange | undefined,
  state: AskState,
  digests: Digest[],
): DetailStatus => {
  if (opened !== undefined) {
    return {
      kind: "answered",
      answer: resolvePicks(opened.picks, digests),
      askedAt: opened.askedAt,
      saved: opened.saved,
    };
  }
  return state.kind === "thinking"
    ? { kind: "thinking", preparing: state.preparing }
    : { kind: "failed" };
};

// 「新しく探す」で戻ったら、そのまま書き始められるようにする
const focusInput = (el: HTMLTextAreaElement | null) => {
  el?.focus();
};

interface Detail {
  id: string;
  question: string;
  status: DetailStatus;
}

const shownDetail = (
  session: string,
  exchanges: Exchange[],
  pending: { id: string; question: string } | undefined,
  state: AskState,
  digests: Digest[],
): Detail | undefined => {
  const opened = exchanges.find((x) => x.id === session);
  if (opened === undefined && !(pending?.id === session && answering(state))) {
    return undefined;
  }
  return {
    id: session,
    question: opened?.question ?? pending?.question ?? "",
    status: detailStatus(opened, state, digests),
  };
};

const pendingRow = (
  pending: { id: string; question: string } | undefined,
  state: AskState,
  exchanges: Exchange[],
): PendingSession | undefined => {
  if (pending === undefined || !answering(state) || exchanges.some((x) => x.id === pending.id)) {
    return undefined;
  }
  if (state.kind !== "thinking") {
    return { ...pending, note: "うまく答えられませんでした", running: false };
  }
  return {
    ...pending,
    note: state.preparing ? "ask AI を準備してます…" : "ask AI が調べてます…",
    running: true,
  };
};

const persistOf = (stored: ReturnType<typeof loadHistory> | undefined): Persist => {
  if (stored === undefined) {
    return "loading";
  }
  return stored.persisted ? "storage" : "memory";
};

const slide = { "ask-next": styles.slideNext, "ask-prev": styles.slidePrev, default: "none" };

// 一覧とやりとりで別の境界にすると update ではなく exit / enter になり、slide が付かない
const view = (content: ReactNode) => (
  <ViewTransition default="none" update={slide}>
    <div>{content}</div>
  </ViewTransition>
);

interface AskViewProps {
  digests: Digest[];
  session: string | undefined;
  onSession: (session: string | undefined, replace?: boolean) => void;
}

const AskChat = ({
  digests,
  session,
  onSession,
  stored,
}: AskViewProps & { stored: ReturnType<typeof loadHistory> | undefined }) => {
  const hasArticles = listedArticles(digests).length > 0;
  const [state, setState] = useState<AskState>({ kind: "checking" });
  const [exchanges, setExchanges] = useState<Exchange[]>(() =>
    stored?.persisted === true ? stored.history.map((x) => ({ ...x, saved: true })) : [],
  );
  const [text, setText] = useState("");
  const [pending, setPending] = useState<{ id: string; question: string }>();
  const [persist, setPersist] = useState(() => persistOf(stored));
  const [dropOldest, setDropOldest] = useState(stored?.persisted === true && stored.dropOldest);
  const [confirming, setConfirming] = useState(false);
  const [shown, setShown] = useState(session);
  const [returnTo, setReturnTo] = useState<string>();
  const [startNew, setStartNew] = useState(false);
  // 止めたり消したりしてから URL が変わるまでの間に「残ってない」を挟まない
  const [leftDetail, setLeftDetail] = useState<Detail>();
  // ブラウザの戻るでも一覧へ戻るので、onSession ではなく session の変化で見ていたやりとりを覚える
  if (shown !== session) {
    setShown(session);
    setReturnTo(shown);
    setLeftDetail(undefined);
    if (session !== undefined) {
      setStartNew(false);
    }
  }
  // 答えは await の後に届くので、その間に消した分を落とさないよう最新の並びを持っておく
  const latest = useRef(exchanges);
  const settings = useRef({ persist, dropOldest });
  const base = useRef<PromptSession>(undefined);
  // 準備中に止めて送り直しても、作りかけを待たずに 2 つ目を作ると先の方が片付けられずに残る
  const creating = useRef<Promise<PromptSession>>(undefined);
  const leaving = useRef(new AbortController());
  const stopping = useRef(new AbortController());

  useEffect(() => {
    const controller = new AbortController();
    leaving.current = controller;
    const check = async () => {
      try {
        const availability = await promptAvailability();
        if (!controller.signal.aborted) {
          setState(stateOf(availability));
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        // 日本語に対応しない版では、使えないと返さずに NotSupportedError を投げる
        if (!(error instanceof DOMException && error.name === "NotSupportedError")) {
          console.error(error);
        }
        setState({ kind: "unavailable" });
      }
    };
    void check();
    return () => {
      controller.abort();
      base.current?.destroy();
      base.current = undefined;
    };
  }, []);

  const toMemory = () => {
    // 残った古い履歴を消さないと、この後に消したやりとりが読み直しで戻る
    saveHistory([]);
    settings.current.persist = "memory";
    setPersist("memory");
  };

  const commit = (update: (xs: Exchange[]) => Exchange[]) => {
    const loaded = settings.current.persist === "storage" ? loadHistory() : undefined;
    const next = update(
      loaded?.persisted === true ? withStored(loaded.history, latest.current) : latest.current,
    );
    latest.current = next;
    setExchanges(next);
    if (settings.current.persist === "storage" && !saveHistory(storedOf(next))) {
      toMemory();
    }
  };

  const create = async (onProgress?: (loaded: number) => void) => {
    const { signal } = leaving.current;
    const created = await createPromptSession({ system: SYSTEM, signal, onProgress });
    // 離れた後に作り終えたセッションは、片付けが済んでいて誰も消さない
    if (signal.aborted) {
      created.destroy();
      throw signal.reason;
    }
    base.current = created;
    return created;
  };

  const prepare = async (onProgress?: (loaded: number) => void) => {
    if (base.current !== undefined) {
      return base.current;
    }
    // 失敗した作りかけを残すと、もう一度試しても同じ失敗を返し続ける
    creating.current ??= create(onProgress).finally(() => {
      creating.current = undefined;
    });
    return await creating.current;
  };

  const run = async (
    task: () => Promise<void>,
    during: "download" | "ask",
    signal: AbortSignal,
  ) => {
    try {
      await task();
    } catch (error) {
      // ページを離れたり止めるボタンで止めた処理の失敗は、止めたかった結果と同じ
      if (signal.aborted) {
        return;
      }
      console.error(error);
      setState({ kind: "error", during });
    }
  };

  const download = async () => {
    setState({ kind: "downloading", progress: 0 });
    await run(
      async () => {
        await prepare((progress) => {
          setState({ kind: "downloading", progress });
        });
        setState({ kind: "ready" });
      },
      "download",
      leaving.current.signal,
    );
  };

  // 答えを待つ間から同じ ID の URL にいて、答えが出たらそのまま履歴のやりとりとして描く
  const send = async (question: string, id: string = crypto.randomUUID()) => {
    setPending({ id, question });
    if (session !== id) {
      onSession(id);
    }
    setState({ kind: "thinking", preparing: base.current === undefined });
    stopping.current = new AbortController();
    const signal = AbortSignal.any([leaving.current.signal, stopping.current.signal]);
    await run(
      async () => {
        const prompt = await prepare();
        // 準備中に止めた後も作り終えるのは待つので、止めた後の状態を上書きしない
        signal.throwIfAborted();
        setState({ kind: "thinking", preparing: false });
        const answer = await ask(prompt, question, digests, signal);
        // 止めた直後に答えが届くと、止めた後に送った問いの状態を上書きする
        if (signal.aborted) {
          return;
        }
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
        commit((xs) => {
          const { history, saved } = addExchange(storedOf(xs), entry, settings.current.dropOldest);
          const kept = new Set(history.map((x) => x.id));
          return [...xs.filter((x) => !x.saved || kept.has(x.id)), { ...entry, saved }];
        });
        setState({ kind: "ready" });
      },
      "ask",
      signal,
    );
  };

  // 一覧の入力欄は新しい問いのためのものなので、止めた問いを戻さない
  const stop = () => {
    stopping.current.abort();
    setState({ kind: "ready" });
    // 止めた問いは残らないので、戻るで「残ってない」を開かせない
    if (session !== undefined) {
      onSession(undefined, true);
    }
  };

  const remove = (id: string) => {
    commit((xs) => xs.filter((x) => x.id !== id));
    // 消したやりとりは残らないので、戻るで「残ってない」を開かせない
    if (session === id) {
      onSession(undefined, true);
    }
  };

  const back = () => {
    onSession(undefined);
  };

  if (session !== undefined) {
    const detail = shownDetail(session, exchanges, pending, state, digests) ?? leftDetail;
    if (detail?.id !== session) {
      // 履歴を読む前に「残ってない」と出さない
      return view(persist === "loading" ? null : <SessionMissing onBack={back} />);
    }
    return view(
      <SessionDetail
        question={detail.question}
        status={detail.status}
        onBack={back}
        onNew={() => {
          setStartNew(true);
          onSession(undefined);
        }}
        onRemove={() => {
          setLeftDetail(detail);
          remove(session);
        }}
        onRetry={() => {
          void send(detail.question, session);
        }}
        onStop={() => {
          setLeftDetail({ ...detail, status: { kind: "stopped" } });
          stop();
        }}
      />,
    );
  }

  const setupLabel = setupAction(state, hasArticles);
  const canSend = hasArticles && canSendIn(state);

  return view(
    <>
      <AskHome
        action={
          setupLabel === undefined
            ? undefined
            : {
                label: setupLabel,
                onPress: () => {
                  void download();
                },
              }
        }
        composer={
          <Composer
            // 一覧の入力欄は新しい問いのためのもので、動いている問いは開いた先で止める
            button={{ kind: "send", disabled: !canSend }}
            disabled={!hasArticles || state.kind === "unavailable" || state.kind === "thinking"}
            inputRef={startNew ? focusInput : undefined}
            placeholder={state.kind === "thinking" ? "別の ask AI が動いてます" : undefined}
            text={text}
            onSubmit={() => {
              // 送った後に空になる欄を required で赤くしないよう、空の文はここで止める
              if (canSend && text.trim() !== "") {
                setText("");
                void send(text);
              }
            }}
            onTextChange={setText}
          />
        }
        history={
          <>
            <HistoryBanner
              count={exchanges.filter((x) => x.saved).length}
              dropOldest={dropOldest}
              empty={exchanges.length === 0}
              persist={persist}
              onClear={() => {
                setConfirming(true);
              }}
              onDropOldest={(on) => {
                settings.current.dropOldest = on;
                setDropOldest(on);
                if (settings.current.persist === "storage" && !saveDropOldest(on)) {
                  toMemory();
                }
              }}
            />
            {/* 履歴を読む前に「まだ履歴はありません」と出さない */}
            {persist !== "loading" && (
              <SessionList
                focusId={startNew ? undefined : returnTo}
                pending={pendingRow(pending, state, exchanges)}
                sessions={exchanges}
                onOpen={onSession}
                onRemove={remove}
              />
            )}
          </>
        }
        status={setupText(state, hasArticles)}
      />
      {confirming && (
        <ClearDialog
          onClear={() => {
            commit(() => []);
          }}
          onClose={() => {
            setConfirming(false);
          }}
        />
      )}
    </>,
  );
};

const noop = () => {
  /* 読み込んだ後に変わることはない */
};
const subscribeNever = () => noop;
const hydratedOnClient = () => true;
const notHydratedOnServer = () => false;

// SSR には localStorage がないので、hydration の後に作り直して初期値として読む
export const AskView = (props: AskViewProps) => {
  const hydrated = useSyncExternalStore(subscribeNever, hydratedOnClient, notHydratedOnServer);
  const stored = useMemo(() => (hydrated ? loadHistory() : undefined), [hydrated]);
  return <AskChat key={hydrated ? "client" : "server"} {...props} stored={stored} />;
};

export const AskPage = () => {
  const navigate = route.useNavigate();
  const { session: inUrl } = route.useSearch();
  const idle = useRouterState({ select: (s) => s.status === "idle" });
  const [shown, setShown] = useState(inUrl);
  // ルーターの状態は同期の描画で届き、遷移後の status の更新より前に始めた transition も同期に落ちる
  useEffect(() => {
    if (idle) {
      startTransition(() => {
        addTransitionType(inUrl === undefined ? "ask-prev" : "ask-next");
        setShown(inUrl);
      });
    }
  }, [inUrl, idle]);
  return (
    <AskView
      digests={route.useLoaderData().digests}
      session={shown}
      onSession={(session, replace) => {
        void navigate({ search: session === undefined ? {} : { session }, replace });
      }}
    />
  );
};
