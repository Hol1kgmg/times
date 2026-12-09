import { getRouteApi } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button, Link } from "react-aria-components";
import type { Digest } from "#/shared/api";
import { loadLinkPreview } from "#/shared/api";
import { formatEntryDate } from "#/shared/lib/entry-date";
import { listedArticles } from "#/shared/lib/find-articles";
import type { PromptSession } from "#/shared/lib/prompt-api";
import { createPromptSession, promptAvailability } from "#/shared/lib/prompt-api";
import { Favicon } from "#/shared/ui/favicon";
import { BotMessageSquare } from "#/shared/ui/icons/bot-message-square";
import { LineIcon } from "#/shared/ui/icons/line-icon";
import { Post } from "#/shared/ui/post";
import { useLinkPreview } from "#/shared/ui/use-link-preview";
import type { AskState, Recommendation } from "../model/ask";
import { ask, QUESTION_MAX, stateOf } from "../model/ask";
import { SYSTEM } from "../model/ask-prompt";
import styles from "./ask-page.module.css";

const route = getRouteApi("/_shell/ask");

// tabler の arrow-up と player-stop (MIT)
const sendIcon = "M12 5l0 14M18 11l-6 -6M6 11l6 -6";
const stopIcon = "M5 7a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2z";

interface Exchange {
  id: string;
  question: string;
  answer: Recommendation[];
}

const GUIDE =
  "探している記事の情報 (テーマ・キーワード・覚えている内容など) を書いてくれたら、#timeline の記事から近いものを探してきます。ローカル AI で動いているため、ここでの会話はサーバーで保存されず、学習されません。";

// 準備が済んだら、準備の結果として使い方の案内を出す。送った問いの失敗は問いの下に出す
const setupText = (state: AskState, hasArticles: boolean): string => {
  if (!hasArticles) {
    return "読み込んだ記事がないので、まだ相談できないです";
  }
  if (state.kind === "downloading") {
    return state.progress === undefined
      ? "AI のモデルをダウンロードしてます"
      : `AI を準備してます (${Math.round(state.progress * 100)}%)`;
  }
  if (state.kind === "error") {
    return state.during === "download" ? "うまく準備できなかったです" : GUIDE;
  }
  return {
    checking: "ブラウザに内蔵の AI が使えるか確かめてます…",
    unavailable:
      "この環境ではブラウザに内蔵の AI が使えないです。外部の AI からは #timeline のツール (search_articles) で記事を探せます",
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

const ArticleRow = ({ article, reason }: Recommendation) => {
  const { show, dismissed, card } = useLinkPreview({
    url: article.url,
    title: article.title,
    className: styles.preview,
    load: loadLinkPreview,
  });
  return (
    <li className={styles.article}>
      <span className={styles.date}>{formatEntryDate(article.entryDate)}</span>
      <span className={styles.titleLine}>
        <Favicon className={styles.favicon} url={article.url} />
        <Link
          className={styles.title}
          data-dismissed={dismissed ? "" : undefined}
          href={article.url}
          rel="noopener noreferrer"
          target="_blank"
          onFocus={show}
          onHoverStart={show}
        >
          {article.title}
        </Link>
        {card}
      </span>
      <p className={styles.reason}>{reason}</p>
    </li>
  );
};

const AnswerView = ({ answer }: { answer: Recommendation[] }) =>
  answer.length === 0 ? (
    <p className={styles.text}>調査が完了しました。近い記事は見つからなかったです。</p>
  ) : (
    <div className={styles.answer}>
      <p className={styles.text}>調査が完了しました。候補の記事は {answer.length} 件です。</p>
      <ul className={styles.articles}>
        {answer.map(({ article, reason }) => (
          <ArticleRow
            key={`${article.id}/${article.entryDate}`}
            article={article}
            reason={reason}
          />
        ))}
      </ul>
    </div>
  );

const scrollIntoView = (el: HTMLElement | null) => {
  el?.scrollIntoView({ block: "end" });
};

const Message = ({ from, children }: { from: "bot" | "you"; children: ReactNode }) =>
  from === "bot" ? (
    <Post avatar={<BotMessageSquare role="none" size={20} />} heading="h2" name="AI">
      {children}
    </Post>
  ) : (
    <Post avatar="あ" heading="h2" muted name="あなた">
      {children}
    </Post>
  );

const threadSummary = (answer: Recommendation[]) =>
  `AI の調査: ${answer.length === 0 ? "近い記事なし" : `候補 ${answer.length} 件`} · スレッドを見る`;

// 開いたペインへ読み上げとキーボードの位置を移す。key で作り直すので、開くたびに 1 回だけ呼ばれる
const focusOnMount = (el: HTMLElement | null) => {
  el?.focus({ preventScroll: true });
};

const Thread = ({ exchange, onClose }: { exchange: Exchange; onClose: () => void }) => {
  const headingId = useId();
  return (
    <aside aria-labelledby={headingId} className={styles.thread}>
      <div className={styles.threadHeader}>
        <h2 ref={focusOnMount} className={styles.threadTitle} id={headingId} tabIndex={-1}>
          スレッド
        </h2>
        <Button className={styles.close} onPress={onClose}>
          閉じる
        </Button>
      </div>
      <Message from="you">
        <p className={styles.question}>{exchange.question}</p>
      </Message>
      <Message from="bot">
        <AnswerView answer={exchange.answer} />
      </Message>
      <p className={styles.noReply}>
        スレッドには返信できないです。新しく探すときはチャットの入力欄から送ってください。
      </p>
    </aside>
  );
};

export const AskView = ({ digests }: { digests: Digest[] }) => {
  const hasArticles = listedArticles(digests).length > 0;
  const [state, setState] = useState<AskState>({ kind: "checking" });
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [text, setText] = useState("");
  const [pending, setPending] = useState("");
  const [openId, setOpenId] = useState<string>();
  // 打っている途中で開くと入力欄からフォーカスが外れるので、空のときだけ答えのスレッドを開く
  const typing = useRef(false);
  const base = useRef<PromptSession>(undefined);
  const leaving = useRef(new AbortController());
  const stopping = useRef(new AbortController());
  const input = useRef<HTMLTextAreaElement>(null);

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

  const asking = state.kind === "thinking" || (state.kind === "error" && state.during === "ask");

  const prepare = async (onProgress?: (loaded: number) => void) => {
    if (base.current === undefined) {
      const { signal } = leaving.current;
      const session = await createPromptSession({ system: SYSTEM, signal, onProgress });
      // 離れた後に作り終えたセッションは、片付けが済んでいて誰も消さない
      if (signal.aborted) {
        session.destroy();
        throw signal.reason;
      }
      base.current = session;
    }
    return base.current;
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

  const send = async (question: string) => {
    setPending(question);
    setState({ kind: "thinking", preparing: base.current === undefined });
    stopping.current = new AbortController();
    const signal = AbortSignal.any([leaving.current.signal, stopping.current.signal]);
    await run(
      async () => {
        const session = await prepare();
        setState({ kind: "thinking", preparing: false });
        const answer = await ask(session, question, digests, signal);
        // 止めた直後に答えが届くと、止めた後に送った問いの状態を上書きする
        if (signal.aborted) {
          return;
        }
        const id = crypto.randomUUID();
        setExchanges((xs) => [...xs, { id, question, answer }]);
        if (!typing.current) {
          setOpenId(id);
        }
        setState({ kind: "ready" });
      },
      "ask",
      signal,
    );
  };

  const stop = () => {
    stopping.current.abort();
    // 考えている間に打ち始めた文は消さない
    setText((t) => (t === "" ? pending : t));
    typing.current = true;
    setState({ kind: "ready" });
  };

  const setup = setupText(state, hasArticles);
  const setupLabel = setupAction(state, hasArticles);
  const canSend =
    hasArticles && (state.kind === "ready" || (state.kind === "error" && state.during === "ask"));
  const opened = exchanges.find((x) => x.id === openId);
  const closed = !hasArticles || state.kind === "unavailable";

  return (
    <div className={styles.page}>
      <div className={styles.chat}>
        <h1 className={styles.heading}>探している記事を AI と探す</h1>
        <div className={styles.log}>
          <Message from="bot">
            <output className={styles.status}>{setup}</output>
            {setupLabel !== undefined && (
              <Button
                className={styles.action}
                onPress={() => {
                  void download();
                }}
              >
                {setupLabel}
              </Button>
            )}
          </Message>
          {exchanges.map(({ id, question, answer }) => (
            <Message key={id} from="you">
              <p className={styles.question}>{question}</p>
              <Button
                className={styles.threadLink}
                onPress={() => {
                  setOpenId(id);
                }}
              >
                {threadSummary(answer)}
              </Button>
            </Message>
          ))}
          {asking && (
            <Message from="you">
              <p className={styles.question}>{pending}</p>
              {state.kind === "thinking" && (
                <p className={styles.thinking}>
                  {state.preparing ? "AI を準備してます…" : "AI が調べてます…"}
                </p>
              )}
            </Message>
          )}
          {state.kind === "error" && state.during === "ask" && (
            <Message from="bot">
              {/* 失敗の投稿は送った後に現れるので、出たときに読み上げる alert にする */}
              <p className={styles.text} role="alert">
                うまく答えられなかったです
              </p>
              <Button
                className={styles.action}
                onPress={() => {
                  void send(pending);
                }}
              >
                もう一度試す
              </Button>
            </Message>
          )}
        </div>
        <div className={styles.composer}>
          <form
            className={styles.form}
            onSubmit={(e) => {
              e.preventDefault();
              // 送った後に空になる欄を required で赤くしないよう、空の文はここで止める
              if (canSend && text.trim() !== "") {
                setText("");
                typing.current = false;
                input.current?.blur();
                void send(text);
              }
            }}
          >
            {/* field-sizing に対応しないブラウザでは rows の高さのまま */}
            <textarea
              ref={input}
              aria-label="探している記事の情報"
              className={styles.input}
              disabled={closed}
              maxLength={QUESTION_MAX}
              placeholder="探している記事の情報を書く"
              rows={1}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                typing.current = e.target.value !== "";
              }}
              onKeyDown={(e) => {
                // 変換を確定する Enter で送らない
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            {state.kind === "thinking" ? (
              // 準備中に止めると作りかけのセッションと次の送信の準備が重なるので、調べ始めてから止めさせる
              // key がないと送るボタンの Button が使い回され、マウスで押しても onPress が呼ばれない
              <Button
                key="stop"
                aria-label="止める"
                className={styles.send}
                isDisabled={state.preparing}
                onPress={stop}
              >
                <LineIcon d={stopIcon} size={16} />
              </Button>
            ) : (
              <Button
                key="send"
                aria-label="送る"
                className={styles.send}
                isDisabled={!canSend}
                type="submit"
              >
                <LineIcon d={sendIcon} size={16} />
              </Button>
            )}
          </form>
        </div>
        {/* 投稿が増減するたびに key で作り直して末尾まで送る。入力欄より上に置くと最新の投稿が入力欄の下に隠れる */}
        <div key={`${exchanges.length}-${state.kind}`} ref={scrollIntoView} />
      </div>
      {opened !== undefined && (
        <Thread
          key={opened.id}
          exchange={opened}
          onClose={() => {
            setOpenId(undefined);
          }}
        />
      )}
    </div>
  );
};

export const AskPage = () => <AskView digests={route.useLoaderData().digests} />;
