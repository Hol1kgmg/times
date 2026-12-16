import { Button } from "react-aria-components";
import type { ArticleHit } from "#/shared/lib/find-articles";
import { LineIcon } from "#/shared/ui/icons/line-icon";
import type { ResolvedPick } from "../model/history";
import { AnswerView, formatAskedAt, Message, trashIcon } from "./chat";
import { Composer } from "./composer";
import styles from "./session-detail.module.css";

// tabler の arrow-left (MIT)
const backIcon = "M5 12l14 0M5 12l6 6M5 12l6 -6";

// 画面を移ったら読み上げとキーボードの位置を中身へ移す。押した一覧の行は消えてフォーカスが body に落ちるため
const focusOnMount = (el: HTMLElement | null) => {
  el?.focus({ preventScroll: true });
};

const noop = () => {
  /* 押せない入力欄なので、書くことも送ることもない */
};

export type DetailStatus =
  | { kind: "answered"; answer: ResolvedPick[]; askedAt: string; saved: boolean }
  | { kind: "thinking"; preparing: boolean }
  | { kind: "stopped" }
  | { kind: "failed" };

const Header = ({
  askedAt,
  onBack,
  onRemove,
}: {
  askedAt?: string;
  onBack: () => void;
  onRemove?: () => void;
}) => (
  <div className={styles.header}>
    <Button className={styles.back} onPress={onBack}>
      <LineIcon d={backIcon} size={16} />
      一覧へ
    </Button>
    {askedAt !== undefined && (
      <time className={styles.askedAt} dateTime={askedAt}>
        {formatAskedAt(askedAt)}
      </time>
    )}
    {onRemove !== undefined && (
      <Button aria-label="このやりとりを消す" className={styles.remove} onPress={onRemove}>
        <LineIcon d={trashIcon} size={16} />
      </Button>
    )}
  </div>
);

const BotReply = ({
  status,
  onRetry,
  onOpen,
}: {
  status: DetailStatus;
  onRetry: () => void;
  onOpen: (article: ArticleHit) => void;
}) => {
  if (status.kind === "answered") {
    return <AnswerView answer={status.answer} onOpen={onOpen} />;
  }
  if (status.kind === "failed") {
    return (
      <>
        {/* 失敗は送った後に現れるので、出たときに読み上げる alert にする */}
        <p className={styles.text} role="alert">
          うまく答えられませんでした
        </p>
        <Button className={styles.action} onPress={onRetry}>
          もう一度試す
        </Button>
      </>
    );
  }
  if (status.kind === "stopped") {
    return <p className={styles.text}>止めました</p>;
  }
  return (
    <p className={styles.thinking}>
      {status.preparing ? "ask AI を準備してます…" : "ask AI が調べてます…"}
    </p>
  );
};

export const SessionDetail = ({
  question,
  status,
  onBack,
  onNew,
  onRemove,
  onStop,
  onRetry,
  onOpen,
}: {
  question: string;
  status: DetailStatus;
  onBack: () => void;
  onNew: () => void;
  onRemove: () => void;
  onStop: () => void;
  onRetry: () => void;
  onOpen: (article: ArticleHit) => void;
}) => (
  <div className={styles.page}>
    <Header
      askedAt={status.kind === "answered" ? status.askedAt : undefined}
      onBack={onBack}
      onRemove={status.kind === "answered" ? onRemove : undefined}
    />
    <div className={styles.log}>
      <Message from="you">
        <p ref={focusOnMount} className={styles.question} tabIndex={-1}>
          {question}
        </p>
        {status.kind === "answered" && !status.saved && (
          <p className={styles.unsaved}>履歴がいっぱいなので残してません</p>
        )}
      </Message>
      <Message from="bot">
        <BotReply status={status} onOpen={onOpen} onRetry={onRetry} />
      </Message>
    </div>
    {/* 答えは 1 回きりで続きを頼めないことを、チャットなら書ける場所が閉じている形で見せる */}
    <div className={styles.reply}>
      <Composer
        button={
          status.kind === "thinking" ? { kind: "stop", onStop } : { kind: "send", disabled: true }
        }
        disabled
        placeholder="ask AI には返信できません"
        text=""
        onSubmit={noop}
        onTextChange={noop}
      />
      <div className={styles.footer}>
        <p className={styles.caution}>
          ask AI は間違えることがあります。記事を開いて確かめてください
        </p>
        <Button className={styles.new} onPress={onNew}>
          新しく探す
        </Button>
      </div>
    </div>
  </div>
);

// 消したやりとりや、ほかのブラウザで開いた URL は、このブラウザの履歴にない
export const SessionMissing = ({ onBack }: { onBack: () => void }) => (
  <div className={styles.page}>
    <Header onBack={onBack} />
    <p ref={focusOnMount} className={styles.missing} tabIndex={-1}>
      このやりとりは、このブラウザの履歴に残ってません。
    </p>
  </div>
);
