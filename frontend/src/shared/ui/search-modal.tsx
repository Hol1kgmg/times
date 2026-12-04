import { useId } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { Button } from "react-aria-components";
import { Chevron } from "./chevron";
import { ModalDialog } from "./modal";
import styles from "./search-modal.module.css";

// 送信しない欄に付けると、空白だけの入力が赤枠になる
const submitted = {
  maxLength: 100,
  pattern: String.raw`.*\S.*`,
  required: true,
  title: "空白だけでは探せないです",
};

const onInputChange =
  (onInput: (q: string) => void) =>
  ({ currentTarget }: ChangeEvent<HTMLInputElement>) => {
    onInput(currentTarget.value);
  };

type Mode =
  | { onSubmit: (q: string) => void; searching: boolean; onInput?: never }
  | { onInput: (q: string) => void; onSubmit?: never; searching?: never };

export const SearchModal = ({
  heading,
  label,
  message,
  onClose,
  children,
  ...mode
}: Mode & {
  heading: string;
  label: string;
  message: string;
  onClose: () => void;
  children: (close: () => void) => ReactNode;
}) => {
  const headingId = useId();
  return (
    <ModalDialog className={styles.modal} labelledBy={headingId} onClose={onClose}>
      {({ close }) => (
        <div className={styles.body}>
          <h2 className={styles.srOnly} id={headingId}>
            {heading}
          </h2>
          <form
            className={styles.form}
            onSubmit={(e) => {
              e.preventDefault();
              const q = new FormData(e.currentTarget).get("q");
              if (mode.onSubmit !== undefined && typeof q === "string") {
                mode.onSubmit(q);
              }
            }}
          >
            {/* 下に置くと候補の数で位置が動き、多いとスクロールの先に隠れる */}
            <Button aria-label="閉じる" className={styles.back} onPress={close}>
              <Chevron className={styles.backIcon} size={20} />
            </Button>
            <input
              aria-label={label}
              // ModalDialog は先頭の要素 (閉じる) にフォーカスするので、開いてすぐ打てるよう検索欄に置く
              autoFocus
              className={styles.input}
              name="q"
              type="search"
              {...(mode.onInput === undefined
                ? submitted
                : { onChange: onInputChange(mode.onInput) })}
            />
            {mode.onSubmit !== undefined && (
              <Button className={styles.button} isDisabled={mode.searching} type="submit">
                {mode.searching ? "検索中" : "検索"}
              </Button>
            )}
          </form>
          {/* 出し入れで候補の位置が動かないよう、常に置いて場所を取っておく */}
          <output className={styles.message}>{message}</output>
          {children(close)}
        </div>
      )}
    </ModalDialog>
  );
};
