import { useId } from "react";
import { Button, CheckboxButton, CheckboxField } from "react-aria-components";
import { checkIcon } from "#/shared/ui/icons/check";
import { LineIcon } from "#/shared/ui/icons/line-icon";
import { ModalDialog } from "#/shared/ui/modal";
import type { Exchange, Persist } from "../model/history";
import { HISTORY_MAX } from "../model/history";
import { formatAskedAt, trashIcon } from "./chat";
import styles from "./session-list.module.css";

const focusOnMount = (el: HTMLElement | null) => {
  el?.focus();
};

// tabler の check (MIT)
export const HistoryBanner = ({
  persist,
  count,
  empty,
  dropOldest,
  onDropOldest,
  onClear,
}: {
  persist: Persist;
  count: number;
  empty: boolean;
  dropOldest: boolean;
  onDropOldest: (on: boolean) => void;
  onClear: () => void;
}) => (
  <div className={styles.banner}>
    <p className={styles.bannerText}>
      {persist === "memory"
        ? "この環境では履歴を残せないので、ページを離れると消えます"
        : "やりとりはこのブラウザだけに残してます"}
    </p>
    <div className={styles.bannerActions}>
      <span className={styles.count}>
        {/* 読む前に 0 と出すと、残っている履歴がないと読み違えるため */}
        履歴 <span className={styles.countNumber}>{persist === "loading" ? "–" : count}</span>/
        {HISTORY_MAX}
      </span>
      <CheckboxField
        isDisabled={persist === "loading"}
        isSelected={dropOldest}
        onChange={onDropOldest}
      >
        <CheckboxButton className={styles.checkbox}>
          <span aria-hidden className={styles.box}>
            {dropOldest && <LineIcon d={checkIcon} size={12} />}
          </span>
          上限に達したら古いものから消す
        </CheckboxButton>
      </CheckboxField>
      <Button
        className={styles.clear}
        isDisabled={empty || persist === "loading"}
        onPress={onClear}
      >
        全部消す
      </Button>
    </div>
  </div>
);

export const ClearDialog = ({ onClear, onClose }: { onClear: () => void; onClose: () => void }) => {
  const headingId = useId();
  return (
    <ModalDialog className={styles.dialog} labelledBy={headingId} onClose={onClose}>
      {({ close }) => (
        <>
          <p className={styles.dialogText} id={headingId}>
            履歴を全部消しますか？
          </p>
          <div className={styles.dialogActions}>
            {/* ModalDialog は DOM 順で最初の要素にフォーカスするので、消さない方を先に置く */}
            <Button className={styles.dialogButton} onPress={close}>
              やめる
            </Button>
            <Button
              className={styles.dialogButton}
              onPress={() => {
                onClear();
                close();
              }}
            >
              消す
            </Button>
          </div>
        </>
      )}
    </ModalDialog>
  );
};

const summary = ({ picks, saved }: Exchange) =>
  [picks.length === 0 ? "近い記事なし" : `候補 ${picks.length} 件`, saved ? [] : "残してません"]
    .flat()
    .join(" · ");

const RemoveButton = ({ onPress }: { onPress: () => void }) => (
  <Button aria-label="このやりとりを消す" className={styles.remove} onPress={onPress}>
    <LineIcon d={trashIcon} size={16} />
  </Button>
);

export interface PendingSession {
  id: string;
  question: string;
  note: string;
  running: boolean;
}

// 新しいものを上に出し、いま聞いたものからすぐ開けるようにする
export const SessionList = ({
  sessions,
  pending,
  focusId,
  onOpen,
  onRemove,
}: {
  sessions: Exchange[];
  // 答えを待つ間に一覧へ戻っても、やりとりの画面へ戻る入口をなくさない
  pending?: PendingSession;
  focusId?: string;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
}) =>
  sessions.length === 0 && pending === undefined ? (
    <p className={styles.empty}>まだ履歴はありません。探した記事はここに並びます。</p>
  ) : (
    <ul className={styles.list}>
      {pending !== undefined && (
        <li key={pending.id} className={styles.row}>
          <Button
            ref={pending.id === focusId ? focusOnMount : undefined}
            className={styles.open}
            onPress={() => {
              onOpen(pending.id);
            }}
          >
            {pending.question}
          </Button>
          <span className={styles.meta}>{pending.note}</span>
          {/* 止めるのはやりとりの画面だけにし、一覧では消すボタンの場所で動いていることだけ見せる */}
          {pending.running ? (
            <span aria-hidden className={styles.running}>
              <span className={styles.spinner} />
            </span>
          ) : (
            <RemoveButton
              onPress={() => {
                onRemove(pending.id);
              }}
            />
          )}
        </li>
      )}
      {sessions.toReversed().map((session) => (
        <li key={session.id} className={styles.row}>
          {/* やりとりの画面から戻ったら、見ていた行から続けて選べるようにする */}
          <Button
            ref={session.id === focusId ? focusOnMount : undefined}
            className={styles.open}
            onPress={() => {
              onOpen(session.id);
            }}
          >
            {session.question}
          </Button>
          <span className={styles.meta}>
            <time dateTime={session.askedAt}>{formatAskedAt(session.askedAt)}</time>
            {" · "}
            {summary(session)}
          </span>
          <RemoveButton
            onPress={() => {
              onRemove(session.id);
            }}
          />
        </li>
      ))}
    </ul>
  );
