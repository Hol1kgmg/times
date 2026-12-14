import { getRouteApi, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { addTransitionType, startTransition, useEffect, useState, ViewTransition } from "react";
import type { Digest } from "#/shared/api";
import { reportArticleOpen } from "#/shared/api";
import { listedArticles } from "#/shared/lib/find-articles";
import type { AskState } from "../model/ask";
import {
  askPlacement,
  changeDropOldest,
  clear,
  close,
  download,
  open,
  remove,
  send,
  stop,
  useAskStore,
  viewAnswer,
} from "../model/ask-store";
import type { Exchange } from "../model/history";
import { resolvePicks } from "../model/history";
import { AskHome } from "./ask-home";
import styles from "./ask-page.module.css";
import { Composer } from "./composer";
import type { DetailStatus } from "./session-detail";
import { SessionDetail, SessionMissing } from "./session-detail";
import type { PendingSession } from "./session-list";
import { ClearDialog, HistoryBanner, SessionList } from "./session-list";

const route = getRouteApi("/_shell/ask");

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
      "この環境ではブラウザに内蔵の AI が使えません。外部の AI からは #timeline のツール (search_articles) で記事を探せます",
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

export const AskView = ({ digests, session, onSession }: AskViewProps) => {
  const hasArticles = listedArticles(digests).length > 0;
  const { state, exchanges, pending, persist, dropOldest } = useAskStore();
  const [text, setText] = useState("");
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

  useEffect(() => {
    open();
    return close;
  }, []);

  // 履歴に並ぶのは答えだけなので、開いたやりとりが履歴にあれば答えを描いている
  const answerShown = exchanges.some((x) => x.id === session) ? session : undefined;
  useEffect(() => {
    // oxlint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- 答えは送った後にストアから届くので、押した処理では拾えない
    if (answerShown !== undefined) {
      viewAnswer(answerShown);
    }
  }, [answerShown]);

  // 答えを待つ間から同じ ID の URL にいて、答えが出たらそのまま履歴のやりとりとして描く
  const startSend = (question: string, id: string = crypto.randomUUID()) => {
    if (session !== id) {
      onSession(id);
    }
    void send(question, id, digests);
  };

  // 一覧の入力欄は新しい問いのためのものなので、止めた問いを戻さない
  const stopHere = () => {
    void stop();
    // 止めた問いは残らないので、戻るで「残ってない」を開かせない
    if (session !== undefined) {
      onSession(undefined, true);
    }
  };

  const removeHere = (id: string) => {
    remove(id);
    if (session === id) {
      onSession(undefined);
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
        onOpen={(article) => {
          reportArticleOpen({ ...article, placement: askPlacement(session) });
        }}
        onRemove={() => {
          setLeftDetail(detail);
          removeHere(session);
        }}
        onRetry={() => {
          startSend(detail.question, session);
        }}
        onStop={() => {
          setLeftDetail({ ...detail, status: { kind: "stopped" } });
          stopHere();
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
                startSend(text);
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
              onDropOldest={changeDropOldest}
            />
            {/* 履歴を読む前に「まだ履歴はありません」と出さない */}
            {persist !== "loading" && (
              <SessionList
                focusId={startNew ? undefined : returnTo}
                pending={pendingRow(pending, state, exchanges)}
                sessions={exchanges}
                onOpen={onSession}
                onRemove={removeHere}
              />
            )}
          </>
        }
        status={setupText(state, hasArticles)}
      />
      {confirming && (
        <ClearDialog
          onClear={clear}
          onClose={() => {
            setConfirming(false);
          }}
        />
      )}
    </>,
  );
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
